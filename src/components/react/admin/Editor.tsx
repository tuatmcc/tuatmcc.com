import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, DragEvent } from "react";
import { serializePost } from "@libs/cms/frontmatter";
import type { PostData } from "@libs/cms/frontmatter";
import { commitFiles, rawUrl } from "@libs/cms/github";
import { renderPreview } from "./preview";

type Props = Readonly<{
  token: string;
  /** The article's folder name, or null for a new article. */
  slug: string | null;
  initial: PostData;
  taken: ReadonlySet<string>;
  onSaved: (slug: string, commitUrl: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}>;

type Image = Readonly<{ bytes: Uint8Array; url: string }>;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const EXTENSIONS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

const splitList = (text: string): string[] =>
  text.split(/[,、\s]+/u).filter((item) => item !== "");

export default function Editor({
  token,
  slug,
  initial,
  taken,
  onSaved,
  onDirtyChange,
}: Props) {
  const [title, setTitle] = useState(initial.meta.title);
  const [date, setDate] = useState(initial.meta.date);
  const [id, setId] = useState("");
  const [authors, setAuthors] = useState(initial.meta.authors.join(", "));
  const [tags, setTags] = useState(initial.meta.tags.join(", "));
  const [description, setDescription] = useState(initial.meta.description);
  const [draft, setDraft] = useState(initial.meta.draft);
  const [body, setBody] = useState(initial.body);
  const [images, setImages] = useState<ReadonlyMap<string, Image>>(new Map());
  const [pane, setPane] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);

  const meta = {
    title,
    date,
    authors: splitList(authors),
    tags: splitList(tags),
    description,
    draft,
    extra: initial.meta.extra,
  };
  const targetSlug = slug ?? `${date}-${id}`;
  const text = serializePost({ meta, body });
  const dirty = useMemo(
    () =>
      images.size > 0 ||
      text !== serializePost(initial) ||
      (slug === null && title !== ""),
    [images, text, initial, slug, title],
  );
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const html = useMemo(
    () =>
      renderPreview(body, (src) => {
        const local = images.get(src);
        if (local !== undefined) return local.url;
        return slug === null ? src : rawUrl(slug, src);
      }),
    [body, images, slug],
  );

  useEffect(
    () => () => {
      for (const image of images.values()) URL.revokeObjectURL(image.url);
    },
    [images],
  );

  const insert = (before: string, after = "", placeholder = "") => {
    const el = area.current;
    if (el === null) return;
    const { selectionStart: from, selectionEnd: to } = el;
    const chosen = body.slice(from, to) || placeholder;
    setBody(
      `${body.slice(0, from)}${before}${chosen}${after}${body.slice(to)}`,
    );
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        from + before.length,
        from + before.length + chosen.length,
      );
    });
  };

  const addImage = async (file: File) => {
    const extension = EXTENSIONS[file.type];
    if (extension === undefined) {
      setError("画像は png・jpg・webp・gif・svg のいずれかにしてください。");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("画像は 8MB 以下にしてください。");
      return;
    }
    const name = `img-${String(Date.now())}.${extension}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    setImages((current) =>
      new Map(current).set(name, { bytes, url: URL.createObjectURL(file) }),
    );
    setError("");
    insert(`![](${name})`);
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const file = [...event.clipboardData.files].find((f) =>
      f.type.startsWith("image/"),
    );
    if (file === undefined) return;
    event.preventDefault();
    void addImage(file);
  };
  const onDrop = (event: DragEvent<HTMLTextAreaElement>) => {
    const file = [...event.dataTransfer.files].find((f) =>
      f.type.startsWith("image/"),
    );
    if (file === undefined) return;
    event.preventDefault();
    void addImage(file);
  };
  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? [];
    if (file !== undefined) void addImage(file);
    event.target.value = "";
  };

  const problem = (): string => {
    if (title.trim() === "") return "タイトルを入れてください。";
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) return "公開日を選んでください。";
    if (slug === null) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/u.test(id)) {
        return "記事ID は、半角の英小文字・数字・ハイフンだけにしてください。";
      }
      if (taken.has(targetSlug))
        return "同じ公開日と記事ID の記事がすでにあります。";
    }
    if (body.trim() === "") return "本文を入れてください。";
    return "";
  };

  const save = async () => {
    const reason = problem();
    if (reason !== "") {
      setError(reason);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const used = [...images].filter(([name]) => body.includes(name));
      const url = await commitFiles(
        token,
        `post: ${targetSlug} を${slug === null ? "追加" : "更新"}`,
        [
          { path: `posts/${targetSlug}/index.md`, contents: text },
          ...used.map(([name, image]) => ({
            path: `posts/${targetSlug}/${name}`,
            contents: image.bytes,
          })),
        ],
      );
      onSaved(targetSlug, url);
    } catch (error_) {
      setError(
        error_ instanceof Error ? error_.message : "保存できませんでした。",
      );
    } finally {
      setSaving(false);
    }
  };

  const saveLatest = useRef(save);
  useEffect(() => {
    saveLatest.current = save;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "s") {
        event.preventDefault();
        void saveLatest.current();
      }
    };
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
    };
  }, []);

  const tool = "btn btn-sm btn-ghost";
  return (
    <form
      className="flex h-full min-h-0 flex-col overflow-auto lg:overflow-visible"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="border-base-content/15 grid gap-3 border-b p-4">
        <label className="grid gap-1">
          <span className="sr-only">タイトル</span>
          <input
            className="input input-ghost h-auto w-full px-0 py-1 text-2xl font-bold focus:outline-none"
            placeholder="タイトル"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
          />
        </label>
        <div className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-1">
            <span className="text-base-content/70">公開日</span>
            <input
              type="date"
              className="input input-bordered w-full"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
              }}
            />
          </label>
          {slug === null ? (
            <label className="grid gap-1">
              <span className="text-base-content/70">
                記事ID（URLになります）
              </span>
              <input
                className="input input-bordered w-full"
                placeholder="my-first-post"
                value={id}
                onChange={(event) => {
                  setId(event.target.value);
                }}
              />
            </label>
          ) : null}
          <label className="grid gap-1">
            <span className="text-base-content/70">
              著者（GitHub のユーザー名）
            </span>
            <input
              className="input input-bordered w-full"
              placeholder="ru322, Xia7an"
              value={authors}
              onChange={(event) => {
                setAuthors(event.target.value);
              }}
            />
          </label>
          <label className="grid gap-1">
            <span className="text-base-content/70">
              タグ（news・blog など）
            </span>
            <input
              className="input input-bordered w-full"
              placeholder="blog"
              value={tags}
              onChange={(event) => {
                setTags(event.target.value);
              }}
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex min-w-60 flex-1 items-center gap-2">
            <span className="text-base-content/70 shrink-0">説明文</span>
            <input
              className="input input-bordered w-full"
              placeholder="一覧に出る短い説明（なくても構いません）"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
              }}
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={draft}
              onChange={(event) => {
                setDraft(event.target.checked);
              }}
            />
            下書き（公開しない）
          </label>
        </div>
      </div>

      <div className="border-base-content/15 flex flex-wrap items-center gap-1 border-b px-3 py-1.5">
        <button
          type="button"
          className={tool}
          onClick={() => {
            insert("**", "**", "太字");
          }}
        >
          <b>B</b>
        </button>
        <button
          type="button"
          className={tool}
          onClick={() => {
            insert("[", "](https://)", "リンク");
          }}
        >
          リンク
        </button>
        <button
          type="button"
          className={tool}
          onClick={() => {
            insert("\n```\n", "\n```\n", "コード");
          }}
        >
          コード
        </button>
        <button
          type="button"
          className={tool}
          onClick={() => filePicker.current?.click()}
        >
          画像
        </button>
        <input
          ref={filePicker}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onPick}
        />
        <span className="text-base-content/60 ml-2 hidden text-xs sm:inline">
          画像は貼り付けやドラッグでも入れられます
        </span>
        <div className="ml-auto flex gap-1 lg:hidden" role="tablist">
          {(["write", "preview"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={pane === name}
              className={`btn btn-sm ${pane === name ? "btn-primary" : "btn-ghost"}`}
              onClick={() => {
                setPane(name);
              }}
            >
              {name === "write" ? "書く" : "プレビュー"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-[70dvh] flex-1 lg:min-h-0 lg:grid-cols-2">
        <textarea
          ref={area}
          aria-label="本文（Markdown）"
          className={`bg-base-100 min-h-0 resize-none p-4 font-mono text-sm leading-7 outline-none ${pane === "write" ? "" : "hidden lg:block"}`}
          placeholder="ここに本文を Markdown で書きます"
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
          }}
          onPaste={onPaste}
          onDrop={onDrop}
        />
        <div
          className={`border-base-content/15 min-h-0 overflow-auto border-l p-4 ${pane === "preview" ? "" : "hidden lg:block"}`}
        >
          {/* sanitized by DOMPurify in renderPreview */}
          <article
            className="prose dark:prose-invert max-w-none"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </div>

      <div className="border-base-content/15 bg-base-100 sticky bottom-0 flex flex-wrap items-center gap-3 border-t px-4 py-3">
        <p role="alert" className="text-error min-w-0 flex-1 text-sm">
          {error}
        </p>
        <span className="text-base-content/60 text-xs">
          {draft ? "下書きとして保存します" : "保存するとすぐ公開されます"}
        </span>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={saving || !dirty}
        >
          {saving ? "保存中…" : "保存する"}
        </button>
      </div>
    </form>
  );
}
