import { defineMdastPlugin } from "satteri";
import { isSafeUrl, sanitizeHtml } from "./sanitizeHtml";

/**
 * Keeps an article from running script on the page: raw HTML is rebuilt from an
 * allow-list, and links and images may only point at web, mail or relative addresses.
 */
export const sanitizeContent = defineMdastPlugin({
  name: "sanitize-content",
  html(node, context) {
    context.setField(node, "value", sanitizeHtml(node.value));
  },
  link(node, context) {
    if (!isSafeUrl(node.url)) context.setField(node, "url", "");
  },
  image(node, context) {
    if (!isSafeUrl(node.url)) context.setField(node, "url", "");
  },
  definition(node, context) {
    if (!isSafeUrl(node.url)) context.setField(node, "url", "");
  },
});
