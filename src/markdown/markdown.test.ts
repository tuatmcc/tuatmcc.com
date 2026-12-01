import { describe, expect, test } from "bun:test";
import { markdownToHtml } from "satteri";
import { markdownOptions } from "./config";

const render = async (source: string) =>
  (await markdownToHtml(source, markdownOptions)).html;

describe("markdown pipeline", () => {
  test("keeps a document with one top-level heading unchanged", async () => {
    const html = await render("# Title\n\n## Section\n\nBody");

    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<h2>Section</h2>");
  });

  test("shifts extra top-level headings down one level", async () => {
    const html = await render("# One\n\n## Two\n\n# Three");

    expect(html).toContain("<h1>One</h1>");
    expect(html).toContain("<h3>Two</h3>");
    expect(html).toContain("<h2>Three</h2>");
  });

  test("promotes the first heading when there is no top-level heading", async () => {
    const html = await render("## Only heading");

    expect(html).toContain("<h1>Only heading</h1>");
  });

  test("renders GFM tables and strikethrough", async () => {
    const html = await render("| a | b |\n| - | - |\n| 1 | 2 |\n\n~~gone~~");

    expect(html).toContain("<table>");
    expect(html).toContain("<del>gone</del>");
  });

  test("renders inline and display math with KaTeX", async () => {
    const html = await render("Inline $x^2$\n\n$$\n\\frac{a}{b}\n$$");

    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
  });
});
