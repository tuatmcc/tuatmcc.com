import { describe, expect, test } from "vitest";
import { parsePost, serializePost } from "./frontmatter";
import { convertQiitaMarkdown, qiitaIdFromUrl } from "./qiita";

const existing = `---
title: MCC アドベントカレンダーまとめ
date: 2025-12-01
author: tuatmcc-public
description: MCC アドベントカレンダーまとめ
draft: false
tags: [blog]
---

# MCC アドベントカレンダーまとめ

- [農工大](https://example.com)
`;

describe("front matter", () => {
  test("reads the fields of an existing article", () => {
    const { meta, body } = parsePost(existing);

    expect(meta.title).toBe("MCC アドベントカレンダーまとめ");
    expect(meta.date).toBe("2025-12-01");
    expect(meta.authors).toEqual(["tuatmcc-public"]);
    expect(meta.tags).toEqual(["blog"]);
    expect(meta.draft).toBe(false);
    expect(body.startsWith("# MCC")).toBe(true);
  });

  test("writes an article back with the same content", () => {
    const text = serializePost(parsePost(existing));

    expect(parsePost(text)).toEqual(parsePost(existing));
    expect(text).toContain("authors: [tuatmcc-public]");
  });

  test("keeps fields it does not know, including multi-line ones", () => {
    const source =
      "---\ntitle: A\ndate: 2026-01-02\nfirstSlug: intro\nnotes:\n  - x\n  - y\n---\n\nbody\n";
    const text = serializePost(parsePost(source));

    expect(text).toContain("firstSlug: intro\nnotes:\n  - x\n  - y");
  });

  test("quotes text that would otherwise be read as something else", () => {
    const text = serializePost({
      meta: {
        ...parsePost(existing).meta,
        title: "Rust: 入門",
        description: "2026",
        tags: ["a b", "c"],
      },
      body: "x",
    });
    const back = parsePost(text).meta;

    expect(back.title).toBe("Rust: 入門");
    expect(back.description).toBe("2026");
    expect(back.tags).toEqual(["a b", "c"]);
  });

  test("reads block lists and quoted values", () => {
    const { meta } = parsePost(
      '---\ntitle: "a: b"\ndate: 2026-02-03\nauthors:\n  - ru322\n  - Xia7an\n---\n\nz',
    );

    expect(meta.title).toBe("a: b");
    expect(meta.authors).toEqual(["ru322", "Xia7an"]);
  });

  test("treats text without front matter as the body", () => {
    expect(parsePost("# only body").body).toBe("# only body");
  });
});

describe("Qiita import", () => {
  test("finds the article id in a URL", () => {
    expect(
      qiitaIdFromUrl("https://qiita.com/Qiita/items/c686397e4a0f4f11683d"),
    ).toBe("c686397e4a0f4f11683d");
    expect(qiitaIdFromUrl("https://example.com")).toBeUndefined();
  });

  test("turns notes and file names into plain Markdown, leaving code alone", () => {
    const source = [
      "前置き",
      "```ts:src/a.ts",
      "const x = 1;",
      "```",
      ":::note warn",
      "注意です",
      "```sh",
      "echo hi",
      "```",
      ":::",
      "",
      "```md",
      ":::note info",
      "例",
      "```",
    ].join("\n");

    expect(convertQiitaMarkdown(source)).toBe(
      [
        "前置き",
        '```ts title="src/a.ts"',
        "const x = 1;",
        "```",
        "> **⚠️ 注意**",
        ">",
        "> 注意です",
        "> ```sh",
        "> echo hi",
        "> ```",
        "",
        "```md",
        ":::note info",
        "例",
        "```",
      ].join("\n"),
    );
  });
});
