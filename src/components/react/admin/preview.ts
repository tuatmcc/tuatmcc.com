import DOMPurify from "dompurify";
import { Marked } from "marked";

const marked = new Marked({ gfm: true, breaks: false });

/**
 * Markdown to safe HTML for the preview. `resolveImage` turns a relative image
 * path (next to the article) into something the browser can load.
 * The site draws math and code with its own build, so the preview is close but
 * not identical.
 */
export function renderPreview(
  markdown: string,
  resolveImage: (src: string) => string,
): string {
  // Imported text is not trusted: no forms, styles or frames, which could imitate
  // or cover the editor's own buttons.
  const html = DOMPurify.sanitize(marked.parse(markdown, { async: false }), {
    FORBID_TAGS: [
      "style",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "option",
      "iframe",
      "object",
      "embed",
      "link",
      "meta",
      "base",
    ],
    FORBID_ATTR: ["style", "formaction", "action"],
  });
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const img of doc.querySelectorAll("img")) {
    const src = img.getAttribute("src") ?? "";
    if (
      src !== "" &&
      !/^([a-z]+:)?\/\//iu.test(src) &&
      !src.startsWith("data:")
    ) {
      img.setAttribute("src", resolveImage(src.replace(/^\.\//u, "")));
    }
  }
  for (const link of doc.querySelectorAll("a[href]")) {
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noreferrer noopener");
  }
  return doc.body.innerHTML;
}
