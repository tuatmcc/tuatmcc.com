import type { CompileOptions } from "satteri";
import { satteriKatex } from "satteri-katex";
import { normalizeHeadings } from "./normalizeHeadings";

export const markdownOptions: Pick<
  CompileOptions,
  "features" | "mdastPlugins"
> = {
  features: { math: true },
  mdastPlugins: [normalizeHeadings, satteriKatex()],
};
