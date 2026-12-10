import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SubmitEvent as FormSubmitEvent } from "react";
import { emptyMeta, parsePost } from "@libs/cms/frontmatter";
import type { PostData } from "@libs/cms/frontmatter";
import type { Dir, PostSummary } from "@libs/cms/github";
import {
  fetchItemText,
  fetchSummary,
  fetchViewer,
  GitHubError,
  listSlugs,
  REPO,
} from "@libs/cms/github";
import { emptyItem, parseItem } from "@libs/cms/items";
import type { ItemData } from "@libs/cms/items";
import { fetchQiitaArticle, qiitaIdFromUrl } from "@libs/cms/qiita";
import { clearToken, loadToken, saveToken, signInWithGitHub } from "./auth";
import Editor from "./Editor";
import ItemEditor from "./ItemEditor";

type Viewer = Readonly<{ login: string; canWrite: boolean }>;
type Current = Readonly<{
  /** Changes whenever a different article is opened, so the editor starts fresh. */
  key: string;
  slug: string | null;
  /** The article being edited (posts), or null. */
  post: PostData | null;
  /** The product or booklet being edited, or null. */
  item: ItemData | null;
}>;

const KINDS: readonly Readonly<{ dir: Dir; tab: string; noun: string }>[] = [
  { dir: "posts", tab: "記事", noun: "記事" },
  { dir: "products", tab: "作品", noun: "作品" },
  { dir: "booklets", tab: "部誌", noun: "部誌" },
];

const today = () =>
  new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const message = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function Login({ onToken }: Readonly<{ onToken: (token: string) => void }>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pat, setPat] = useState("");

  const github = async () => {
    setBusy(true);
    setError("");
    try {
      onToken(await signInWithGitHub());
    } catch (error_) {
      setError(message(error_, "ログインできませんでした。"));
    } finally {
      setBusy(false);
    }
  };
  const withToken = (event: FormSubmitEvent) => {
    event.preventDefault();
    if (pat.trim() !== "") onToken(pat.trim());
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-6">
      <div>
        <h1 className="font-orbitron text-primary text-3xl">MCC</h1>
        <p className="mt-2 text-lg font-bold">記事の管理</p>
        <p className="text-base-content/70 mt-2 text-sm leading-relaxed">
          GitHub で {REPO.owner}{" "}
          の記事リポジトリに書き込める人は、ここから記事を書いたり直したりできます。
        </p>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy}
        onClick={() => void github()}
      >
        {busy ? "ログイン中…" : "GitHub でログイン"}
      </button>
      <p role="alert" className="text-error min-h-5 text-sm">
        {error}
      </p>
      <details className="text-sm">
        <summary className="text-base-content/70 cursor-pointer">
          アクセストークンでログイン
        </summary>
        <form className="mt-3 grid gap-2" onSubmit={withToken}>
          <input
            type="password"
            autoComplete="off"
            className="input input-bordered w-full"
            placeholder="github_pat_…（hp-md-content の Contents の Read and write）"
            value={pat}
            onChange={(event) => {
              setPat(event.target.value);
            }}
          />
          <button type="submit" className="btn btn-sm">
            このトークンで入る
          </button>
        </form>
      </details>
    </main>
  );
}

export default function App() {
  const [token, setToken] = useState<string | null>(loadToken);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [kind, setKind] = useState<Dir>("posts");
  // the tab that is showing now, for answers that arrive after it was switched
  const kindRef = useRef<Dir>("posts");
  const [slugs, setSlugs] = useState<readonly string[]>([]);
  const [summaries, setSummaries] = useState<ReadonlyMap<string, PostSummary>>(
    new Map(),
  );
  const [current, setCurrent] = useState<Current | null>(null);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [notice, setNotice] = useState<Readonly<{
    text: string;
    url: string;
  }> | null>(null);
  const [problem, setProblem] = useState("");
  const [importing, setImporting] = useState(false);
  const [importUrl, setImportUrl] = useState("");

  const signOut = useCallback(() => {
    clearToken();
    setToken(null);
    setViewer(null);
    setCurrent(null);
    setDirty(false);
  }, []);

  const onFailure = useCallback(
    (error: unknown) => {
      if (error instanceof GitHubError && error.status === 401) signOut();
      setProblem(message(error, "うまくいきませんでした。"));
    },
    [signOut],
  );

  useEffect(() => {
    if (token === null) return () => {};
    let live = true;
    void (async () => {
      try {
        const [who, list] = await Promise.all([
          fetchViewer(token),
          listSlugs(token, kind),
        ]);
        if (!live) return;
        setViewer(who);
        setSlugs(list);
        await Promise.all(
          list.map(async (slug) => {
            const summary = await fetchSummary(kind, slug);
            if (live) {
              setSummaries((previous) => new Map(previous).set(slug, summary));
            }
          }),
        );
      } catch (error) {
        if (live) onFailure(error);
      }
    })();
    return () => {
      live = false;
    };
  }, [token, kind, onFailure]);

  useEffect(() => {
    if (!dirty) return () => {};
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => {
      removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  const leave = () =>
    !dirty || confirm("保存していない変更があります。破棄して移りますか？");

  const open = async (slug: string) => {
    if (token === null || !leave()) return;
    setProblem("");
    setNotice(null);
    try {
      const text = await fetchItemText(token, kind, slug);
      if (kindRef.current !== kind) return;
      setCurrent(
        kind === "posts"
          ? { key: slug, slug, post: parsePost(text), item: null }
          : { key: slug, slug, post: null, item: parseItem(text, kind) },
      );
      setListOpen(false);
    } catch (error) {
      onFailure(error);
    }
  };

  const startNew = (initial?: PostData) => {
    if (!leave()) return;
    setProblem("");
    setNotice(null);
    const key = `new-${String(Date.now())}`;
    if (kind === "posts") {
      setCurrent({
        key,
        slug: null,
        item: null,
        post: initial ?? {
          meta: {
            ...emptyMeta(),
            date: today(),
            authors: viewer ? [viewer.login] : [],
            tags: ["blog"],
          },
          body: "",
        },
      });
    } else {
      const fresh = emptyItem(kind);
      const hasAuthors = "authors" in fresh.values.lists;
      setCurrent({
        key,
        slug: null,
        post: null,
        item: {
          ...fresh,
          values: {
            ...fresh.values,
            text: { ...fresh.values.text, date: today() },
            lists:
              hasAuthors && viewer
                ? { ...fresh.values.lists, authors: [viewer.login] }
                : fresh.values.lists,
          },
        },
      });
    }
    setListOpen(false);
  };

  const switchKind = (next: Dir) => {
    if (next === kind || !leave()) return;
    setKind(next);
    setSlugs([]);
    setSummaries(new Map());
    setCurrent(null);
    setDirty(false);
    kindRef.current = next;
    setQuery("");
    setProblem("");
    setNotice(null);
  };

  const importQiita = async (event: FormSubmitEvent) => {
    event.preventDefault();
    const id = qiitaIdFromUrl(importUrl);
    if (id === undefined) {
      setProblem(
        "Qiita の記事の URL（…/items/英数字20文字）を入れてください。",
      );
      return;
    }
    setImporting(true);
    try {
      const article = await fetchQiitaArticle(id);
      startNew({
        meta: {
          ...emptyMeta(),
          title: article.title,
          date: today(),
          authors: viewer ? [viewer.login] : [],
          tags: ["blog"],
        },
        body: article.body,
      });
      setImportUrl("");
    } catch (error) {
      setProblem(message(error, "取り込めませんでした。"));
    } finally {
      setImporting(false);
    }
  };

  const onSaved = async (slug: string, url: string) => {
    if (token === null) return;
    setNotice({
      text: "保存しました。サイトに反映されるまで、数分かかります。",
      url,
    });
    setProblem("");
    try {
      const [text, list] = await Promise.all([
        fetchItemText(token, kind, slug),
        listSlugs(token, kind),
      ]);
      if (kindRef.current !== kind) return;
      setSlugs(list);
      // a new key, so the editor starts again from what is now on GitHub
      const key = `${slug}@${String(Date.now())}`;
      if (kind === "posts") {
        const post = parsePost(text);
        setSummaries((previous) =>
          new Map(previous).set(slug, {
            title: post.meta.title,
            date: post.meta.date,
            tags: post.meta.tags,
            draft: post.meta.draft,
          }),
        );
        setCurrent({ key, slug, post, item: null });
      } else {
        const item = parseItem(text, kind);
        setSummaries((previous) =>
          new Map(previous).set(slug, {
            title: item.values.text.title ?? "",
            date: item.values.text.date ?? "",
            tags: item.values.lists.tags ?? [],
            draft: item.values.flags.draft ?? false,
          }),
        );
        setCurrent({ key, slug, post: null, item });
      }
    } catch (error) {
      onFailure(error);
    }
  };

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matching = slugs.filter(
      (slug) =>
        needle === "" ||
        `${slug} ${summaries.get(slug)?.title ?? ""}`
          .toLowerCase()
          .includes(needle),
    );
    // articles are already newest first by name; the others carry their date inside
    return kind === "posts"
      ? matching
      : matching.toSorted((a, b) =>
          (summaries.get(b)?.date ?? "").localeCompare(
            summaries.get(a)?.date ?? "",
          ),
        );
  }, [slugs, summaries, query, kind]);
  const noun = KINDS.find(({ dir }) => dir === kind)?.noun ?? "記事";
  const taken = useMemo(() => new Set(slugs), [slugs]);
  const knownTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { tags } of summaries.values()) {
      for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts].toSorted((a, b) => b[1] - a[1]).map(([tag]) => tag);
  }, [summaries]);

  if (token === null) {
    return (
      <Login
        onToken={(next) => {
          saveToken(next);
          setToken(next);
        }}
      />
    );
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-base-content/15 flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <button
          type="button"
          className="btn btn-sm btn-ghost md:hidden"
          aria-expanded={listOpen}
          onClick={() => {
            setListOpen(!listOpen);
          }}
        >
          一覧
        </button>
        <h1 className="font-orbitron text-primary mr-2 text-lg">MCC</h1>
        <div className="join" role="tablist" aria-label="管理するもの">
          {KINDS.map(({ dir, tab }) => (
            <button
              key={dir}
              type="button"
              role="tab"
              aria-selected={kind === dir}
              className={`btn btn-sm join-item ${kind === dir ? "btn-primary" : ""}`}
              onClick={() => {
                switchKind(dir);
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <form
          className={`ml-auto items-center gap-1 ${kind === "posts" ? "flex" : "hidden"}`}
          onSubmit={(event) => void importQiita(event)}
        >
          <input
            type="url"
            aria-label="Qiita の記事の URL"
            className="input input-sm input-bordered hidden w-56 lg:block"
            placeholder="Qiita の記事の URL を貼る"
            value={importUrl}
            onChange={(event) => {
              setImportUrl(event.target.value);
            }}
          />
          <button
            type="submit"
            className="btn btn-sm"
            disabled={importing || importUrl.trim() === ""}
          >
            {importing ? "取り込み中…" : "Qiita から取り込む"}
          </button>
        </form>
        <button
          type="button"
          className={`btn btn-sm btn-primary ${kind === "posts" ? "" : "ml-auto"}`}
          onClick={() => {
            startNew();
          }}
        >
          新しい{noun}
        </button>
        <span className="text-base-content/70 hidden text-sm sm:inline">
          {viewer?.login}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={signOut}
        >
          ログアウト
        </button>
      </header>

      {viewer !== null && !viewer.canWrite ? (
        <p role="alert" className="bg-warning/20 px-4 py-2 text-sm">
          このアカウントは {REPO.name}{" "}
          に書き込めないため、保存できません。組織のメンバーに権限をもらってください。
        </p>
      ) : null}
      {problem === "" ? null : (
        <p role="alert" className="bg-error/15 text-error px-4 py-2 text-sm">
          {problem}
        </p>
      )}
      {notice === null ? null : (
        <output className="bg-success/20 block px-4 py-2 text-sm">
          {notice.text}{" "}
          <a
            className="link"
            href={notice.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            変更を GitHub で見る
          </a>
        </output>
      )}

      <div className="relative flex min-h-0 flex-1">
        <aside
          className={`border-base-content/15 bg-base-100 absolute inset-y-0 left-0 z-10 w-72 max-w-full shrink-0 flex-col border-r md:static md:flex ${listOpen ? "flex" : "hidden"}`}
        >
          <div className="p-3">
            <input
              type="search"
              aria-label={`${noun}をさがす`}
              className="input input-sm input-bordered w-full"
              placeholder={`${noun}をさがす`}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </div>
          <ul className="min-h-0 flex-1 overflow-auto">
            {shown.map((slug) => (
              <li key={slug}>
                <button
                  type="button"
                  aria-current={current?.slug === slug}
                  className={`hover:bg-base-content/5 block w-full px-3 py-2 text-left text-sm ${current?.slug === slug ? "bg-primary/10 border-primary border-l-2" : ""}`}
                  onClick={() => void open(slug)}
                >
                  <span className="text-base-content/60 block text-xs">
                    {kind === "posts" ? slug.slice(0, 10) : slug}
                    {summaries.get(slug)?.draft === true ? (
                      <span className="badge badge-warning badge-sm ml-2">
                        非公開
                      </span>
                    ) : null}
                  </span>
                  <span className="line-clamp-2">
                    {summaries.get(slug)?.title ?? slug}
                  </span>
                </button>
              </li>
            ))}
            {slugs.length === 0 && problem === "" ? (
              <li className="text-base-content/60 p-3 text-sm">読み込み中…</li>
            ) : null}
          </ul>
        </aside>

        <main className="min-w-0 flex-1">
          {current === null ? (
            <div className="text-base-content/60 grid h-full place-items-center p-6 text-center text-sm">
              左の一覧から{noun}を選ぶか、「新しい{noun}」を押してください。
            </div>
          ) : (
            <>
              {current.post === null ? null : (
                <Editor
                  key={current.key}
                  token={token}
                  slug={current.slug}
                  initial={current.post}
                  taken={taken}
                  knownTags={knownTags}
                  onSaved={(slug, url) => void onSaved(slug, url)}
                  onDirtyChange={setDirty}
                />
              )}
              {current.item === null || kind === "posts" ? null : (
                <ItemEditor
                  key={current.key}
                  token={token}
                  kind={kind}
                  slug={current.slug}
                  initial={current.item}
                  taken={taken}
                  knownTags={knownTags}
                  onSaved={(slug, url) => void onSaved(slug, url)}
                  onDirtyChange={setDirty}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
