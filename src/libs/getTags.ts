type TaggedPost = {
  readonly data: {
    readonly tags?: readonly string[] | undefined;
  };
};

export const getTags = (
  posts: readonly TaggedPost[],
): { name: string; count: number }[] => {
  const tagMap: Record<string, number> = {};

  posts.forEach((post) => {
    post.data.tags?.forEach((tag) => {
      tagMap[tag] = (tagMap[tag] ?? 0) + 1;
    });
  });

  return Object.entries(tagMap)
    .map(([name, count]) => ({ name, count }))
    .toSorted((a, b) => b.count - a.count);
};
