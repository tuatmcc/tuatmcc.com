/**
 * Raw HTML written inside an article is rebuilt from an allow-list before the site shows it.
 * Anyone who can write to the content repository (and anything pasted in from outside,
 * such as an imported Qiita article) is otherwise able to run script on every visitor's page.
 *
 * Every tag is read, checked and written out again; anything that is not a well-formed,
 * allowed tag is turned into plain text. Comments are dropped.
 */

const TAGS: ReadonlySet<string> = new Set([
  "a",
  "abbr",
  "audio",
  "b",
  "blockquote",
  "br",
  "caption",
  "center",
  "cite",
  "code",
  "col",
  "colgroup",
  "dd",
  "del",
  "details",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "iframe",
  "img",
  "ins",
  "kbd",
  "li",
  "mark",
  "ol",
  "p",
  "picture",
  "pre",
  "q",
  "s",
  "samp",
  "script",
  "small",
  "source",
  "span",
  "strong",
  "sub",
  "summary",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "time",
  "tr",
  "u",
  "ul",
  "video",
]);

const PLAIN_ATTRIBUTES: ReadonlySet<string> = new Set([
  "align",
  "allow",
  "allowfullscreen",
  "alt",
  "async",
  "charset",
  "class",
  "colspan",
  "controls",
  "datetime",
  "dir",
  "frameborder",
  "height",
  "id",
  "lang",
  "loading",
  "loop",
  "muted",
  "name",
  "open",
  "playsinline",
  "preload",
  "referrerpolicy",
  "rel",
  "role",
  "rowspan",
  "scope",
  "target",
  "title",
  "type",
  "width",
]);
const URL_ATTRIBUTES: ReadonlySet<string> = new Set([
  "cite",
  "href",
  "poster",
  "src",
]);

/** Where an embedded frame or script may come from. */
const FRAME_SOURCES: readonly RegExp[] = [
  /^https:\/\/www\.youtube\.com\/embed\//iu,
  /^https:\/\/www\.youtube-nocookie\.com\/embed\//iu,
  /^https:\/\/docs\.google\.com\/presentation\//iu,
  /^https:\/\/speakerdeck\.com\/player\//iu,
  /^https:\/\/www\.slideshare\.net\/slideshow\/embed_code\//iu,
];
const SCRIPT_SOURCES: readonly RegExp[] = [
  /^https:\/\/platform\.twitter\.com\//iu,
];

/** True for web, mail and relative addresses; false for javascript:, data: and the like. */
export function isSafeUrl(value: string): boolean {
  // browsers ignore tabs, newlines and spaces inside and around a scheme
  // eslint-disable-next-line no-control-regex
  const url = value.replaceAll(/[\u0000- ]/gu, "");
  if (/^(?:https?:\/\/|mailto:)/iu.test(url)) return true;
  // anything else must be relative: no scheme, and no entity that could spell one
  const head = url.split(/[/?#]/u)[0] ?? "";
  return !/[:&\\]/u.test(head);
}

const TAG =
  /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/gu;
const ATTRIBUTE =
  /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;
const COMMENT = /<!--[\s\S]*?-->/gu;

const escapeText = (text: string): string => text.replaceAll("<", "&lt;");
const escapeAttribute = (text: string): string =>
  text.replaceAll('"', "&quot;").replaceAll("<", "&lt;");

function keepAttribute(tag: string, name: string, value: string): boolean {
  if (name.startsWith("on")) return false;
  if (name.startsWith("data-") || name.startsWith("aria-")) return true;
  if (URL_ATTRIBUTES.has(name)) {
    if (!isSafeUrl(value)) return false;
    if (tag === "iframe" && name === "src") {
      return FRAME_SOURCES.some((source) => source.test(value));
    }
    if (tag === "script" && name === "src") {
      return SCRIPT_SOURCES.some((source) => source.test(value));
    }
    return true;
  }
  return PLAIN_ATTRIBUTES.has(name);
}

function rebuildTag(
  closing: string,
  rawName: string,
  rawAttributes: string,
  selfClosing: string,
): string {
  const tag = rawName.toLowerCase();
  if (!TAGS.has(tag)) return "";
  if (closing !== "") return `</${tag}>`;

  const kept: string[] = [];
  for (const match of rawAttributes.matchAll(ATTRIBUTE)) {
    const name = (match[1] ?? "").toLowerCase();
    const value = match[2] ?? match[3] ?? match[4];
    if (!keepAttribute(tag, name, value ?? "")) continue;
    kept.push(
      value === undefined ? name : `${name}="${escapeAttribute(value)}"`,
    );
  }
  // a frame or script without an allowed address would be empty or dangerous
  const needsSource = tag === "iframe" || tag === "script";
  if (needsSource && !kept.some((attribute) => attribute.startsWith("src="))) {
    return "";
  }
  return `<${[tag, ...kept].join(" ")}${selfClosing === "" ? "" : " /"}>`;
}

/** The allowed part of a piece of raw HTML, written out again; the rest as text. */
export function sanitizeHtml(raw: string): string {
  const html = raw.replaceAll(COMMENT, "");
  let out = "";
  let last = 0;
  for (const match of html.matchAll(TAG)) {
    out += escapeText(html.slice(last, match.index));
    out += rebuildTag(
      match[1] ?? "",
      match[2] ?? "",
      match[3] ?? "",
      match[4] ?? "",
    );
    last = match.index + match[0].length;
  }
  return out + escapeText(html.slice(last));
}
