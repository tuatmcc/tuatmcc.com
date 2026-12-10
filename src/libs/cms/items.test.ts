import { describe, expect, it } from "vitest";
import { emptyItem, parseItem, serializeItem } from "./items";

const PRODUCT = `---
title: テスト用ゲーム
date: 2026-11-20
summary: 学祭で展示した、2Dアクションゲームです。
image: ./cover.png
tags: [作品, ゲーム]
authors: [ojii3]
links:
  - label: GitHub
    url: "https://github.com/tuatmcc"
  - label: 遊ぶ
    url: "https://example.com/play"
featured: true
draft: false
---
`;

const BOOKLET = `---
title: MCC Magazine 2026
date: 2026-12-31
description: 技術記事のごった煮です。
cover: ./cover.png
info:
  - term: 仕様
    value: JIS B5/40P
contents:
  - page: 6
    title: 学祭用のミニロボット
    subtitle: 赤外線で撃ち合う
    author: fan.beep
  - page: 11
    title: Looking Glass Go
    author: イノユウ
draft: false
---
`;

describe("products and booklets", () => {
  it("reads a product", () => {
    const { values } = parseItem(PRODUCT, "products");
    expect(values.text.title).toBe("テスト用ゲーム");
    expect(values.lists.tags).toEqual(["作品", "ゲーム"]);
    expect(values.rows.links).toEqual([
      { label: "GitHub", url: "https://github.com/tuatmcc" },
      { label: "遊ぶ", url: "https://example.com/play" },
    ]);
    expect(values.flags.featured).toBe(true);
  });

  it("writes a product back as it was read", () => {
    expect(serializeItem(parseItem(PRODUCT, "products"), "products")).toBe(
      PRODUCT,
    );
  });

  it("writes a booklet back as it was read", () => {
    const item = parseItem(BOOKLET, "booklets");
    expect(item.values.rows.contents).toHaveLength(2);
    expect(serializeItem(item, "booklets")).toBe(BOOKLET);
  });

  it("keeps fields it does not know", () => {
    const text = PRODUCT.replace("draft: false", "draft: false\nfoo: bar");
    expect(serializeItem(parseItem(text, "products"), "products")).toContain(
      "foo: bar",
    );
  });

  it("drops empty rows and writes a blank item that the site accepts", () => {
    const blank = emptyItem("booklets");
    const out = serializeItem(
      {
        ...blank,
        values: {
          ...blank.values,
          text: { ...blank.values.text, title: "A", date: "2026-01-01" },
          rows: { info: [{ term: "", value: "" }], contents: [] },
        },
      },
      "booklets",
    );
    expect(out).toBe("---\ntitle: A\ndate: 2026-01-01\ndraft: false\n---\n");
  });
});
