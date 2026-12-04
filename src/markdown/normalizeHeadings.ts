import { defineMdastPlugin, type MdastNode } from "satteri";

type Heading = Extract<MdastNode, { type: "heading" }>;
type HeadingDepth = Heading["depth"];

const maxDepth = 6;

const collectHeadings = (node: MdastNode, headings: Heading[]) => {
  if (node.type === "heading") {
    headings.push(node);
  }

  if ("children" in node && Array.isArray(node.children)) {
    for (const child of node.children) {
      collectHeadings(child, headings);
    }
  }
};

const shiftDepth = (depth: HeadingDepth): HeadingDepth =>
  depth < maxDepth ? ((depth + 1) as HeadingDepth) : depth;

export const normalizeHeadings = defineMdastPlugin({
  name: "normalize-headings",
  before(root, context) {
    const headings: Heading[] = [];
    collectHeadings(root, headings);

    const title = headings.find((heading) => heading.depth === 1);
    const titleCount = headings.filter((heading) => heading.depth === 1).length;

    if (!title) {
      const [first] = headings;
      if (first) context.setField(first, "depth", 1);
      return;
    }

    if (titleCount < 2) return;

    for (const heading of headings) {
      if (heading !== title) {
        context.setField(heading, "depth", shiftDepth(heading.depth));
      }
    }
  },
});
