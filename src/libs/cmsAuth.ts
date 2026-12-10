export const STATE_COOKIE = "cms_oauth_state";

// JSON placed inside a <script>: "<" becomes a backslash-u escape, so a value can
// never close the tag early. (Built from a code point so no tool rewrites the escape.)
const LT_ESCAPE = `${String.fromCodePoint(92)}u003c`;
const literal = (value: string) =>
  JSON.stringify(value).replaceAll("<", LT_ESCAPE);

export type PopupResult = Readonly<{ token: string } | { error: string }>;

/**
 * The page GitHub's sign-in lands on. It hands the token to the editor window
 * that opened the popup (Sveltia CMS / Decap protocol) and closes itself.
 * `origin` is the editor's own origin: the token is only ever sent there.
 */
export function popupPage(origin: string, result: PopupResult): string {
  const ok = "token" in result;
  const message = ok
    ? `authorization:github:success:${JSON.stringify({ token: result.token, provider: "github" })}`
    : `authorization:github:error:${JSON.stringify({ message: result.error })}`;

  return `<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>${ok ? "ログインしました" : "ログインできませんでした"}</title>
<p>${ok ? "ログインしました。このウィンドウは自動で閉じます。" : "ログインできませんでした。このウィンドウを閉じて、やり直してください。"}</p>
<script>
  (() => {
    const editor = ${literal(origin)};
    const message = ${literal(message)};
    addEventListener("message", (event) => {
      if (event.origin !== editor || event.data !== "authorizing:github") return;
      opener?.postMessage(message, editor);
      ${ok ? "close();" : ""}
    });
    opener?.postMessage("authorizing:github", editor);
  })();
</script>
</html>`;
}
