/**
 * Products and booklets: front matter only, no article text.
 * What each kind holds is written down once in SCHEMAS; the reader, the writer and
 * the editor form are all driven by it, so a field is added in one place.
 */
import {
  flow,
  FRONT_MATTER,
  quoteIfNeeded,
  readList,
  readScalar,
  splitEntries,
} from "./frontmatter";
import type { Entry } from "./frontmatter";

export type ItemKind = "products" | "booklets";
export type Row = Readonly<Record<string, string>>;

export type Column = Readonly<{
  key: string;
  label: string;
  placeholder: string;
  /** The site cannot be built if a filled-in row lacks this. */
  required?: boolean;
}>;

export type FieldSpec = Readonly<{
  key: string;
  label: string;
  type: "text" | "long" | "date" | "image" | "flag" | "list" | "rows";
  hint?: string;
  required?: boolean;
  columns?: readonly Column[];
}>;

export const SCHEMAS: Readonly<Record<ItemKind, readonly FieldSpec[]>> = {
  products: [
    { key: "title", label: "名前", type: "text", required: true },
    { key: "date", label: "公開日", type: "date", required: true },
    {
      key: "summary",
      label: "ひとこと説明",
      type: "long",
      hint: "カードに出る短い説明です",
    },
    { key: "image", label: "画像", type: "image" },
    { key: "tags", label: "タグ", type: "list" },
    { key: "authors", label: "作った人（GitHub のユーザー名）", type: "list" },
    {
      key: "links",
      label: "リンク",
      type: "rows",
      hint: "GitHub やデモのページなど",
      columns: [
        {
          key: "label",
          label: "表示する名前",
          placeholder: "GitHub",
          required: true,
        },
        { key: "url", label: "URL", placeholder: "https://", required: true },
      ],
    },
    {
      key: "featured",
      label: "ホームページにも出す",
      type: "flag",
      hint: "ホームページには、これを入れたもの（なければ新しい順）が3つまで出ます",
    },
    { key: "draft", label: "公開の状態", type: "flag" },
  ],
  booklets: [
    { key: "title", label: "名前", type: "text", required: true },
    { key: "date", label: "発行日", type: "date", required: true },
    { key: "description", label: "紹介文", type: "long" },
    { key: "cover", label: "表紙", type: "image", required: true },
    {
      key: "info",
      label: "頒布の情報",
      type: "rows",
      hint: "発行年月日・頒布スペース・価格・仕様など",
      columns: [
        {
          key: "term",
          label: "項目",
          placeholder: "頒布価格",
          required: true,
        },
        {
          key: "value",
          label: "内容",
          placeholder: "500円",
          required: true,
        },
      ],
    },
    {
      key: "contents",
      label: "目次",
      type: "rows",
      columns: [
        { key: "page", label: "ページ", placeholder: "6", required: true },
        { key: "title", label: "記事の題", placeholder: "", required: true },
        { key: "subtitle", label: "副題", placeholder: "" },
        { key: "author", label: "書いた人", placeholder: "" },
      ],
    },
    { key: "draft", label: "公開の状態", type: "flag" },
  ],
};

export type ItemValues = Readonly<{
  text: Readonly<Record<string, string>>;
  flags: Readonly<Record<string, boolean>>;
  lists: Readonly<Record<string, readonly string[]>>;
  rows: Readonly<Record<string, readonly Row[]>>;
}>;

export type ItemData = Readonly<{
  values: ItemValues;
  /** Lines of fields the editor does not know, written back unchanged. */
  extra: readonly string[];
  /** Anything written under the front matter, kept as it was. */
  body: string;
}>;

type Draft = {
  text: Record<string, string>;
  flags: Record<string, boolean>;
  lists: Record<string, readonly string[]>;
  rows: Record<string, readonly Row[]>;
};

function blank(kind: ItemKind): Draft {
  const draft: Draft = { text: {}, flags: {}, lists: {}, rows: {} };
  for (const { key, type } of SCHEMAS[kind]) {
    if (type === "flag") draft.flags[key] = false;
    else if (type === "list") draft.lists[key] = [];
    else if (type === "rows") draft.rows[key] = [];
    else draft.text[key] = "";
  }
  return draft;
}

export const emptyItem = (kind: ItemKind): ItemData => ({
  values: blank(kind),
  extra: [],
  body: "",
});

/** A list of `- key: value` groups; undefined for anything else, or for keys we do not list. */
function readRows(
  entry: Entry,
  columns: readonly Column[],
): Record<string, string>[] | undefined {
  if (entry.value === "[]") return [];
  if (entry.value !== "") return undefined;
  const rows: Record<string, string>[] = [];
  for (const line of entry.lines.slice(1)) {
    if (line.trim() === "") continue;
    const start = /^\s*-\s+([\w-]+):[ \t]*(.*)$/u.exec(line);
    const more = /^\s+([\w-]+):[ \t]*(.*)$/u.exec(line);
    const found = start ?? more;
    const key = found?.[1];
    if (key === undefined || !columns.some((column) => column.key === key)) {
      return undefined;
    }
    const value = readScalar({
      key,
      value: (found?.[2] ?? "").trim(),
      lines: [line],
    });
    if (value === undefined) return undefined;
    if (start === null) {
      const last = rows.at(-1);
      if (last === undefined) return undefined;
      last[key] = value;
    } else {
      rows.push({ [key]: value });
    }
  }
  return rows;
}

export function parseItem(text: string, kind: ItemKind): ItemData {
  const match = FRONT_MATTER.exec(text);
  const draft = blank(kind);
  if (match?.[1] === undefined) return { values: draft, extra: [], body: text };

  const extra: string[] = [];
  for (const entry of splitEntries(match[1].split(/\r?\n/u))) {
    const spec = SCHEMAS[kind].find((field) => field.key === entry.key);
    const scalar = readScalar(entry);
    const list = readList(entry);
    const rows =
      spec?.type === "rows" ? readRows(entry, spec.columns ?? []) : undefined;
    if (spec === undefined) extra.push(...entry.lines);
    else if (spec.type === "flag" && scalar !== undefined)
      draft.flags[spec.key] = scalar === "true";
    else if (spec.type === "list" && list !== undefined)
      draft.lists[spec.key] = list;
    else if (spec.type === "rows" && rows !== undefined)
      draft.rows[spec.key] = rows;
    else if (
      (spec.type === "text" || spec.type === "long" || spec.type === "image") &&
      scalar !== undefined
    )
      draft.text[spec.key] = scalar;
    else if (spec.type === "date" && scalar !== undefined)
      draft.text[spec.key] = scalar.slice(0, 10);
    else extra.push(...entry.lines);
  }
  return {
    values: draft,
    extra,
    body: text.slice(match[0].length).replace(/^\r?\n/u, ""),
  };
}

const rowValue = (key: string, value: string): string =>
  key === "page" && /^\d+$/u.test(value) ? value : quoteIfNeeded(value);

function rowLines(row: Row, columns: readonly Column[]): string[] {
  const filled = columns.filter(({ key }) => (row[key] ?? "").trim() !== "");
  return filled.map(
    ({ key }, index) =>
      `${index === 0 ? "  - " : "    "}${key}: ${rowValue(key, (row[key] ?? "").trim())}`,
  );
}

/** Rows with nothing in them are dropped, so an unused blank row is harmless. */
export function filledRows(
  rows: readonly Row[],
  columns: readonly Column[],
): Row[] {
  return rows.filter((row) =>
    columns.some(({ key }) => (row[key] ?? "").trim() !== ""),
  );
}

export function serializeItem(
  { values, extra, body }: ItemData,
  kind: ItemKind,
): string {
  const lines: string[] = [];
  for (const spec of SCHEMAS[kind]) {
    const { key } = spec;
    if (spec.type === "flag") {
      lines.push(`${key}: ${String(values.flags[key] ?? false)}`);
    } else if (spec.type === "list") {
      const items = values.lists[key] ?? [];
      if (items.length > 0) lines.push(`${key}: ${flow(items)}`);
    } else if (spec.type === "rows") {
      const columns = spec.columns ?? [];
      const rows = filledRows(values.rows[key] ?? [], columns);
      if (rows.length > 0) {
        lines.push(`${key}:`);
        for (const row of rows) lines.push(...rowLines(row, columns));
      }
    } else {
      const value = (values.text[key] ?? "").trim();
      if (value !== "" || (spec.required === true && spec.type !== "image")) {
        lines.push(
          `${key}: ${spec.type === "date" ? value : quoteIfNeeded(value)}`,
        );
      }
    }
  }
  lines.push(...extra);
  const rest = body.replace(/^\s*\n/u, "").trimEnd();
  return `---\n${lines.join("\n")}\n---\n${rest === "" ? "" : `\n${rest}\n`}`;
}
