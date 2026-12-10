import { describe, expect, it } from "vitest";
import { isSafeUrl, sanitizeHtml } from "./sanitizeHtml";

describe("sanitizeHtml", () => {
  it("drops scripts that are not on the list and event handlers", () => {
    expect(sanitizeHtml("<script>alert(1)</script>")).toBe("alert(1)</script>");
    expect(sanitizeHtml('<img src="x" onerror="alert(1)">')).toBe(
      '<img src="x">',
    );
    expect(sanitizeHtml("<p onclick=alert(1)>hi</p>")).toBe("<p>hi</p>");
  });

  it("drops javascript: addresses however they are spelled", () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe(
      "<a>x</a>",
    );
    expect(sanitizeHtml('<a href="  JaVa\nScRiPt:alert(1)">x</a>')).toBe(
      "<a>x</a>",
    );
    expect(sanitizeHtml('<a href="javascript&colon;alert(1)">x</a>')).toBe(
      "<a>x</a>",
    );
    expect(sanitizeHtml('<a href="data:text/html,<b>">x</a>')).toBe("<a>x</a>");
  });

  it("keeps what the existing articles use", () => {
    const details = "<details><summary>more</summary>text</details>";
    expect(sanitizeHtml(details)).toBe(details);
    const tweet =
      '<script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>';
    expect(sanitizeHtml(tweet)).toBe(tweet);
    const video =
      '<iframe width="100%" src="https://www.youtube.com/embed/abc" title="v" allowfullscreen></iframe>';
    expect(sanitizeHtml(video)).toBe(video);
    expect(sanitizeHtml('<a href="/posts/x?y=1&amp;z=2">x</a>')).toBe(
      '<a href="/posts/x?y=1&amp;z=2">x</a>',
    );
  });
});

describe("sanitizeHtml (rest)", () => {
  it("removes frames and scripts from other places, and forms and styles", () => {
    expect(sanitizeHtml('<iframe src="https://evil.example/"></iframe>')).toBe(
      "</iframe>",
    );
    expect(
      sanitizeHtml('<script src="https://evil.example/x.js"></script>'),
    ).toBe("</script>");
    expect(
      sanitizeHtml("<form action=x><input></form><style>a{}</style>"),
    ).toBe("a{}");
  });

  it("turns anything that is not a well-formed tag into text", () => {
    expect(sanitizeHtml("<a/href=javascript:alert(1)>")).toBe(
      "&lt;a/href=javascript:alert(1)>",
    );
    expect(sanitizeHtml("<!-- hidden --><b>x</b>")).toBe("<b>x</b>");
  });
});

describe("isSafeUrl", () => {
  it("allows web, mail and relative addresses", () => {
    for (const url of [
      "https://a.example/x",
      "mailto:a@b",
      "/x",
      "./x",
      "#h",
      "x/y",
    ]) {
      expect(isSafeUrl(url)).toBe(true);
    }
  });
  it("refuses other schemes", () => {
    for (const url of [
      "javascript:x",
      "vbscript:x",
      "data:text/html,x",
      " javascript:x",
    ]) {
      expect(isSafeUrl(url)).toBe(false);
    }
  });
});
