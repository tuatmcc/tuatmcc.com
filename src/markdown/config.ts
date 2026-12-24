import type { CompileOptions } from "satteri";
import { satteriKatex } from "satteri-katex";
import { normalizeHeadings } from "./normalizeHeadings";
import { sanitizeContent } from "./sanitizeContent";

export const markdownOptions: Pick<
  CompileOptions,
  "features" | "mdastPlugins"
> = {
  features: { math: true },
  mdastPlugins: [sanitizeContent, normalizeHeadings, satteriKatex()],
};
