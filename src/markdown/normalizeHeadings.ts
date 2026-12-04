import { defineMdastPlugin, type MdastNode } from "satteri";

type Heading = Extract<MdastNode, { type: "heading" }>;
type HeadingDepth = Heading["depth"];

type DeepReadonly<T> = T extends (infer Item)[]
  ? readonly DeepReadonly<Item>[]
  : T extends object
    ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
    : T;

const maxDepth = 6;

const isHeadingDepth = (depth: number): depth is HeadingDepth =>
  Number.isInteger(depth) && depth >= 1 && depth <= maxDepth;

const isHeading = (node: DeepReadonly<MdastNode>): node is Heading =>
  node.type === "heading";

const collectHeadings = (node: DeepReadonly<MdastNode>): Heading[] => {
  const headings: Heading[] = [];
  if (isHeading(node)) {
    headings.push(node);
  }

  if ("children" in node && node.children !== undefined) {
    for (const child of node.children) {
      headings.push(...collectHeadings(child));
    }
  }
  return headings;
};

const shiftDepth = (depth: HeadingDepth): HeadingDepth => {
  const next = depth + 1;
  return isHeadingDepth(next) ? next : depth;
};

export const normalizeHeadings = defineMdastPlugin({
  name: "normalize-headings",
  before(root, context) {
    const headings = collectHeadings(root);

    const title = headings.find((heading) => heading.depth === 1);
    const titleCount = headings.filter((heading) => heading.depth === 1).length;

    if (title === undefined) {
      const [first] = headings;
      if (first !== undefined) context.setField(first, "depth", 1);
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
