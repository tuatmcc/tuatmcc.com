/**
 * Reads and writes the YAML front matter of an article (posts/<slug>/index.md).
 * Only the fields the editor knows are rewritten; any other line is kept as it was,
 * so editing an article never drops something the site (or a person) put there.
 */

export type PostMeta = {
  title: string;
  /** YYYY-MM-DD */
  date: string;
  authors: readonly string[];
  tags: readonly string[];
  description: string;
  draft: boolean;
  /** Lines of fields the editor does not know, written back unchanged. */
  extra: readonly string[];
};

export type Post = { meta: PostMeta; body: string };
/** The same, for code that only reads it. */
export type PostData = Readonly<{ meta: Readonly<PostMeta>; body: string }>;

export type Entry = { key: string; value: string; lines: string[] };

const KEY_LINE = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/u;
export const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/u;

export const emptyMeta = (): PostMeta => ({
  title: "",
  date: "",
  authors: [],
  tags: [],
  description: "",
  draft: false,
  extra: [],
});

export function splitEntries(lines: readonly string[]): Entry[] {
  const entries: Entry[] = [];
  for (const line of lines) {
    const match = KEY_LINE.exec(line);
    if (match?.[1] !== undefined && !/^\s/u.test(line)) {
      entries.push({
        key: match[1],
        value: (match[2] ?? "").trim(),
        lines: [line],
      });
    } else {
      entries.at(-1)?.lines.push(line);
    }
  }
  return entries;
}

export function unquote(value: string): string {
  if (value.startsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed === "string") return parsed;
    } catch {
      // not valid JSON: fall through and keep the text as written
    }
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replaceAll("''", "'");
  }
  return value;
}

/** Splits the inside of a flow list `[a, "b, c"]` on commas outside quotes. */
function splitFlow(inner: string): string[] {
  const items: string[] = [];
  let current = "";
  let quote = "";
  for (const char of inner) {
    if (quote !== "") {
      current += char;
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") {
      quote = char;
      current += char;
    } else if (char === ",") {
      items.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  items.push(current);
  return items
    .map((item) => unquote(item.trim()))
    .filter((item) => item !== "");
}

/** A list written as `[a, b]` or as `- a` lines; undefined if it is neither. */
export function readList(entry: Entry): string[] | undefined {
  if (entry.value.startsWith("[") && entry.value.endsWith("]")) {
    return entry.lines.length === 1
      ? splitFlow(entry.value.slice(1, -1))
      : undefined;
  }
  if (entry.value === "") {
    const items: string[] = [];
    for (const line of entry.lines.slice(1)) {
      const match = /^\s*-\s+(.*)$/u.exec(line);
      if (match?.[1] === undefined) return undefined;
      items.push(unquote(match[1].trim()));
    }
    return items;
  }
  return undefined;
}

/** A one-line value; undefined for block scalars (`>` / `|`) and multi-line values. */
export function readScalar(entry: Entry): string | undefined {
  if (entry.lines.length > 1 || /^[>|]/u.test(entry.value)) return undefined;
  return unquote(entry.value);
}

export function parsePost(text: string): Post {
  const match = FRONT_MATTER.exec(text);
  if (match?.[1] === undefined) return { meta: emptyMeta(), body: text };

  const meta = emptyMeta();
  const extra: string[] = [];
  const authors: string[] = [];
  let single = "";

  for (const entry of splitEntries(match[1].split(/\r?\n/u))) {
    const scalar = readScalar(entry);
    const list = readList(entry);
    if (entry.key === "title" && scalar !== undefined) meta.title = scalar;
    else if (entry.key === "date" && scalar !== undefined)
      meta.date = scalar.slice(0, 10);
    else if (entry.key === "description" && scalar !== undefined)
      meta.description = scalar;
    else if (entry.key === "draft" && scalar !== undefined)
      meta.draft = scalar === "true";
    else if (entry.key === "author" && scalar !== undefined) single = scalar;
    else if (entry.key === "authors" && list !== undefined)
      authors.push(...list);
    else if (entry.key === "tags" && list !== undefined) meta.tags = list;
    else extra.push(...entry.lines);
  }

  // The older single `author` is folded into `authors`; the site accepts either.
  if (single !== "" && !authors.includes(single)) authors.unshift(single);
  meta.authors = authors;
  meta.extra = extra;

  return { meta, body: text.slice(match[0].length).replace(/^\r?\n/u, "") };
}

const PLAIN = /^[^\s\-?:,[\]{}#&*!|>'"%@`]([^:#]*[^\s:#])?$/u;
const RESERVED = /^(true|false|null|yes|no|on|off|~|[-+]?\d[\d_.,eE+-]*)$/iu;

export function quoteIfNeeded(value: string): string {
  return PLAIN.test(value) && !RESERVED.test(value)
    ? value
    : JSON.stringify(value);
}

export function flow(items: readonly string[]): string {
  return `[${items.map((item) => (/^[^\s,[\]'"]+$/u.test(item) && !RESERVED.test(item) ? item : JSON.stringify(item))).join(", ")}]`;
}

export function serializePost({ meta, body }: PostData): string {
  const lines = [`title: ${quoteIfNeeded(meta.title)}`, `date: ${meta.date}`];
  if (meta.authors.length > 0) lines.push(`authors: ${flow(meta.authors)}`);
  if (meta.description !== "")
    lines.push(`description: ${quoteIfNeeded(meta.description)}`);
  lines.push(`draft: ${String(meta.draft)}`);
  if (meta.tags.length > 0) lines.push(`tags: ${flow(meta.tags)}`);
  lines.push(...meta.extra);
  return `---\n${lines.join("\n")}\n---\n\n${body.replace(/^\s*\n/u, "").trimEnd()}\n`;
}
