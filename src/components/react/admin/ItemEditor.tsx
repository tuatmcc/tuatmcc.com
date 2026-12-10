import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { commitFiles, rawUrl } from "@libs/cms/github";
import { filledRows, SCHEMAS, serializeItem } from "@libs/cms/items";
import type {
  FieldSpec,
  ItemData,
  ItemKind,
  ItemValues,
  Row,
} from "@libs/cms/items";
import { labelClass, TagPicker, Visibility } from "./fields";

type Props = Readonly<{
  token: string;
  kind: ItemKind;
  /** The entry's folder name, or null for a new one. */
  slug: string | null;
  initial: ItemData;
  taken: ReadonlySet<string>;
  knownTags: readonly string[];
  onSaved: (slug: string, commitUrl: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}>;

type Picked = Readonly<{ bytes: Uint8Array; url: string }>;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const EXTENSIONS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};
const NAMES: Readonly<Record<ItemKind, string>> = {
  products: "作品",
  booklets: "部誌",
};

// written by hand in the site, so the page for this ID is already taken
const FIRST_ISSUE = "mcc-magazine2026";

const splitList = (text: string): string[] =>
  text.split(/[,、\s]+/u).filter((item) => item !== "");

function RowsField({
  spec,
  rows,
  onChange,
}: Readonly<{
  spec: FieldSpec;
  rows: readonly Row[];
  onChange: (rows: readonly Row[]) => void;
}>) {
  const columns = spec.columns ?? [];
  const change = (index: number, key: string, value: string) => {
    onChange(
      rows.map((row, at) => (at === index ? { ...row, [key]: value } : row)),
    );
  };
  return (
    <fieldset className="grid gap-2">
      <legend className={labelClass}>{spec.label}</legend>
      {spec.hint === undefined ? null : (
        <p className="text-base-content/80 text-sm">{spec.hint}</p>
      )}
      <ul className="grid gap-3">
        {rows.map((row, index) => (
          <li
            // rows have no id of their own; they are only added at the end or removed
            // eslint-disable-next-line react/no-array-index-key
            key={index}
            className="border-base-content/15 grid gap-2 border p-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))_auto] sm:items-end"
          >
            {columns.map((column) => (
              <label key={column.key} className="grid gap-1">
                <span className="text-xs font-bold">{column.label}</span>
                <input
                  className="input input-sm input-bordered w-full"
                  placeholder={column.placeholder}
                  value={row[column.key] ?? ""}
                  onChange={(event) => {
                    change(index, column.key, event.target.value);
                  }}
                />
              </label>
            ))}
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                onChange(rows.filter((_, at) => at !== index));
              }}
            >
              削除
            </button>
          </li>
        ))}
      </ul>
      <div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            onChange([...rows, {}]);
          }}
        >
          ＋ 行を足す
        </button>
      </div>
    </fieldset>
  );
}

function ImageField({
  spec,
  shown,
  onPick,
  onClear,
}: Readonly<{
  spec: FieldSpec;
  shown: string;
  onPick: (file: File) => void;
  onClear: () => void;
}>) {
  const input = useRef<HTMLInputElement>(null);
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? [];
    if (file !== undefined) onPick(file);
    event.target.value = "";
  };
  return (
    <div className="grid gap-2">
      <span className={labelClass}>{spec.label}</span>
      {shown === "" ? null : (
        <img
          src={shown}
          alt=""
          className="border-base-content/15 max-h-56 w-fit max-w-full border object-contain"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => input.current?.click()}
        >
          {shown === "" ? "画像を選ぶ" : "画像を変える"}
        </button>
        {shown !== "" && spec.required !== true ? (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onClear}
          >
            外す
          </button>
        ) : null}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={choose}
        />
      </div>
    </div>
  );
}

/** Files an entry pointed at before and no longer does (a changed or removed picture). */
function replacedImages(
  before: ItemData,
  after: ItemValues,
  kind: ItemKind,
): string[] {
  const names: string[] = [];
  for (const { key, type } of SCHEMAS[kind]) {
    if (type !== "image") continue;
    const old = before.values.text[key] ?? "";
    if (old.startsWith("./") && old !== (after.text[key] ?? "")) {
      names.push(old.slice(2));
    }
  }
  return names;
}

export default function ItemEditor({
  token,
  kind,
  slug,
  initial,
  taken,
  knownTags,
  onSaved,
  onDirtyChange,
}: Props) {
  const schema = SCHEMAS[kind];
  const [values, setValues] = useState<ItemValues>(initial.values);
  const [authorText, setAuthorText] = useState(
    (initial.values.lists.authors ?? []).join(", "),
  );
  const [id, setId] = useState("");
  const [picked, setPicked] = useState<ReadonlyMap<string, Picked>>(new Map());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const merged = useMemo<ItemValues>(
    () =>
      "authors" in values.lists
        ? {
            ...values,
            lists: { ...values.lists, authors: splitList(authorText) },
          }
        : values,
    [values, authorText],
  );
  const text = serializeItem({ ...initial, values: merged }, kind);
  const dirty =
    picked.size > 0 ||
    text !== serializeItem(initial, kind) ||
    (slug === null && (values.text.title ?? "") !== "");
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      for (const { url } of picked.values()) URL.revokeObjectURL(url);
    },
    [picked],
  );

  const setText = (key: string, value: string) => {
    setValues((current) => ({
      ...current,
      text: { ...current.text, [key]: value },
    }));
  };
  const setFlag = (key: string, value: boolean) => {
    setValues((current) => ({
      ...current,
      flags: { ...current.flags, [key]: value },
    }));
  };
  const setList = (key: string, value: readonly string[]) => {
    setValues((current) => ({
      ...current,
      lists: { ...current.lists, [key]: value },
    }));
  };
  const setRows = (key: string, value: readonly Row[]) => {
    setValues((current) => ({
      ...current,
      rows: { ...current.rows, [key]: value },
    }));
  };

  const pickImage = async (key: string, file: File) => {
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
    setPicked((current) =>
      new Map(current).set(name, { bytes, url: URL.createObjectURL(file) }),
    );
    setText(key, `./${name}`);
    setError("");
  };

  const imageUrl = (value: string): string => {
    const name = value.replace(/^\.\//u, "");
    const local = picked.get(name);
    if (local !== undefined) return local.url;
    return value === "" || slug === null ? "" : rawUrl(kind, slug, name);
  };

  const targetSlug = slug ?? id;
  const problem = (): string => {
    for (const field of schema) {
      if (
        field.required === true &&
        field.type !== "flag" &&
        (merged.text[field.key] ?? "").trim() === ""
      ) {
        return `「${field.label}」を入れてください。`;
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(merged.text.date ?? "")) {
      return "日付を選んでください。";
    }
    if (slug === null) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/u.test(id)) {
        return "ID は、半角の英小文字・数字・ハイフンだけにしてください。";
      }
      if (taken.has(id) || (kind === "booklets" && id === FIRST_ISSUE)) {
        return "同じ ID のものがすでにあります。";
      }
    }
    for (const field of schema) {
      const columns = field.columns ?? [];
      const incomplete = filledRows(merged.rows[field.key] ?? [], columns).some(
        (row) =>
          columns.some(
            (column) =>
              column.required === true && (row[column.key] ?? "").trim() === "",
          ),
      );
      if (incomplete) {
        return `「${field.label}」の行に、入っていない欄があります。`;
      }
      const badPage = (merged.rows[field.key] ?? []).some(
        (row) =>
          row.page !== undefined && !/^\d+$/u.test(row.page.trim() || "0"),
      );
      if (badPage) return "ページは、数字で入れてください。";
    }
    for (const field of schema) {
      if (field.key === "links") {
        const bad = filledRows(
          merged.rows.links ?? [],
          field.columns ?? [],
        ).some((row) => !/^https?:\/\/\S+$/u.test(row.url ?? ""));
        if (bad) return "リンクの URL は https:// から始めてください。";
      }
    }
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
      const used = [...picked].filter(([name]) => text.includes(`./${name}`));
      const dropped = replacedImages(initial, merged, kind).map(
        (name) => `${kind}/${targetSlug}/${name}`,
      );
      const url = await commitFiles(
        token,
        `${kind === "products" ? "product" : "booklet"}: ${targetSlug} を${slug === null ? "追加" : "更新"}`,
        [
          { path: `${kind}/${targetSlug}/index.md`, contents: text },
          ...used.map(([name, image]) => ({
            path: `${kind}/${targetSlug}/${name}`,
            contents: image.bytes,
          })),
        ],
        slug === null ? [] : dropped,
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

  const field = (spec: FieldSpec) => {
    const { key, label, type } = spec;
    if (type === "text") {
      return (
        <label key={key} className="grid gap-1">
          <span className={labelClass}>{label}</span>
          <input
            className="input input-bordered w-full text-lg font-bold"
            value={values.text[key] ?? ""}
            onChange={(event) => {
              setText(key, event.target.value);
            }}
          />
        </label>
      );
    }
    if (type === "date") {
      return (
        <label key={key} className="grid gap-1">
          <span className={labelClass}>{label}</span>
          <input
            type="date"
            className="input input-bordered w-full max-w-xs"
            value={values.text[key] ?? ""}
            onChange={(event) => {
              setText(key, event.target.value);
            }}
          />
        </label>
      );
    }
    if (type === "long") {
      return (
        <label key={key} className="grid gap-1">
          <span className={labelClass}>{label}</span>
          {spec.hint === undefined ? null : (
            <span className="text-base-content/80 text-sm">{spec.hint}</span>
          )}
          <textarea
            rows={3}
            className="textarea textarea-bordered w-full"
            value={values.text[key] ?? ""}
            onChange={(event) => {
              setText(key, event.target.value);
            }}
          />
        </label>
      );
    }
    if (type === "image") {
      return (
        <ImageField
          key={key}
          spec={spec}
          shown={imageUrl(values.text[key] ?? "")}
          onPick={(file) => void pickImage(key, file)}
          onClear={() => {
            setText(key, "");
          }}
        />
      );
    }
    if (type === "list" && key === "tags") {
      return (
        <TagPicker
          key={key}
          known={knownTags}
          selected={values.lists[key] ?? []}
          onChange={(tags) => {
            setList(key, tags);
          }}
        />
      );
    }
    if (type === "list") {
      return (
        <label key={key} className="grid gap-1">
          <span className={labelClass}>{label}</span>
          <input
            className="input input-bordered w-full"
            placeholder="ru322, Xia7an"
            value={authorText}
            onChange={(event) => {
              setAuthorText(event.target.value);
            }}
          />
        </label>
      );
    }
    if (type === "rows") {
      return (
        <RowsField
          key={key}
          spec={spec}
          rows={values.rows[key] ?? []}
          onChange={(rows) => {
            setRows(key, rows);
          }}
        />
      );
    }
    if (key === "draft") {
      return (
        <Visibility
          key={key}
          draft={values.flags[key] ?? false}
          onChange={(value) => {
            setFlag(key, value);
          }}
        />
      );
    }
    return (
      <label key={key} className="flex items-start gap-3">
        <input
          type="checkbox"
          className="checkbox mt-0.5"
          checked={values.flags[key] ?? false}
          onChange={(event) => {
            setFlag(key, event.target.checked);
          }}
        />
        <span className="grid gap-0.5">
          <span className={labelClass}>{label}</span>
          {spec.hint === undefined ? null : (
            <span className="text-base-content/80 text-sm">{spec.hint}</span>
          )}
        </span>
      </label>
    );
  };

  const hidden = values.flags.draft ?? false;
  return (
    <form
      className="flex h-full min-h-0 flex-col overflow-auto"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="mx-auto grid w-full max-w-3xl gap-6 p-4 pb-8">
        {slug === null ? (
          <label className="grid gap-1">
            <span className={labelClass}>
              {NAMES[kind]}の ID（半角の英小文字・数字・ハイフン）
            </span>
            <input
              className="input input-bordered w-full max-w-xs"
              placeholder="my-first-product"
              value={id}
              onChange={(event) => {
                setId(event.target.value);
              }}
            />
          </label>
        ) : null}
        {schema.map((spec) => field(spec))}
      </div>

      <div className="border-base-content/15 bg-base-100 sticky bottom-0 mt-auto flex flex-wrap items-center gap-3 border-t px-4 py-3">
        <p role="alert" className="text-error min-w-0 flex-1 text-sm">
          {error}
        </p>
        <span className="text-base-content/60 text-xs">
          {hidden ? "非公開で保存します" : "保存するとすぐ公開されます"}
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
