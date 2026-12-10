/** Brings a public Qiita article in as a draft for the editor. */

export type QiitaArticle = { title: string; body: string; url: string };

const NOTE_LABELS: Readonly<Record<string, string>> = {
  info: "ℹ️ 補足",
  warn: "⚠️ 注意",
  alert: "🚨 警告",
};

/** The 20-character article id from an article URL, or undefined. */
export function qiitaIdFromUrl(url: string): string | undefined {
  return /qiita\.com\/[^/]+\/items\/([0-9a-f]{20})/iu.exec(url)?.[1];
}

/** Qiita-only notation turned into plain Markdown the site can show. */
export function convertQiitaMarkdown(body: string): string {
  const out: string[] = [];
  // the opening marker while inside a code block
  let fence: string | undefined;
  let inNote = false;
  const quote = (line: string) => (inNote ? `> ${line}` : line);

  for (const line of body.replaceAll("\r\n", "\n").split("\n")) {
    const open = /^(\s*)(`{3,}|~{3,})(.*)$/u.exec(line);
    if (fence !== undefined) {
      if (
        open?.[2]?.startsWith(fence) === true &&
        (open[3] ?? "").trim() === ""
      ) {
        fence = undefined;
      }
      out.push(quote(line));
      continue;
    }
    if (open?.[2] !== undefined) {
      fence = open[2].slice(0, 3);
      // ```ts:src/a.ts  ->  ```ts title="src/a.ts"
      const info = /^([\w+#-]+):(.+)$/u.exec(open[3] ?? "");
      const rest =
        info?.[1] === undefined
          ? (open[3] ?? "")
          : `${info[1]} title="${(info[2] ?? "").trim()}"`;
      out.push(quote(`${open[1] ?? ""}${open[2]}${rest}`));
      continue;
    }
    const note = /^:::note(?:[ \t]+(\w+))?[ \t]*$/u.exec(line);
    if (note !== null && !inNote) {
      inNote = true;
      out.push(`> **${NOTE_LABELS[note[1] ?? ""] ?? "メモ"}**`, ">");
      continue;
    }
    if (inNote && /^:::[ \t]*$/u.test(line)) {
      inNote = false;
      continue;
    }
    out.push(quote(line));
  }
  return out.join("\n");
}

export async function fetchQiitaArticle(id: string): Promise<QiitaArticle> {
  const res = await fetch(`https://qiita.com/api/v2/items/${id}`);
  if (res.status === 404)
    throw new Error("記事が見つかりません。公開されていますか？");
  if (res.status === 403) {
    throw new Error(
      "取得の回数が上限に達しました。少し待ってからやり直してください。",
    );
  }
  if (!res.ok)
    throw new Error(`Qiita から取得できませんでした（${String(res.status)}）`);
  const item: unknown = await res.json();
  if (
    typeof item !== "object" ||
    item === null ||
    !("title" in item) ||
    !("body" in item) ||
    !("url" in item) ||
    typeof item.title !== "string" ||
    typeof item.body !== "string" ||
    typeof item.url !== "string"
  ) {
    throw new Error("Qiita の応答を読み取れませんでした。");
  }
  const body = `${convertQiitaMarkdown(item.body).trimEnd()}\n\n---\n\nこの記事は [Qiita](${item.url}) に投稿した記事の転載です。\n`;
  return { title: item.title, body, url: item.url };
}
