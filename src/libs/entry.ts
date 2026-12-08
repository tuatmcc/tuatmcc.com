/** Posts and workshops give either `author` or `authors`; this returns the list. */
export function authorsOf(
  data: Readonly<{
    author?: string | undefined;
    authors?: readonly string[] | undefined;
  }>,
): string[] {
  if (data.author !== undefined && data.author !== "") return [data.author];
  return [...(data.authors ?? [])];
}

/** 2025.12.01 */
export function formatDate(date: Readonly<Date>): string {
  return date
    .toLocaleDateString("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    .replaceAll("/", ".");
}
