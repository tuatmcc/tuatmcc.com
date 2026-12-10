import { getCollection } from "astro:content";
import cover from "../pages/booklet/mcc-magazine2026/img/cover.png";

const formatDate = (date: Readonly<Date>) =>
  date
    .toLocaleDateString("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    .replaceAll("/", ".");

/** Every issue, newest first: the first is written by hand, the rest come from the content repository. */
export async function getBooklets() {
  const added = (
    await getCollection("booklets", ({ data }) => !data.draft)
  ).map(({ id, data }) => ({
    href: `/booklet/${id}`,
    title: data.title,
    time: data.date.valueOf(),
    date: formatDate(data.date),
    cover: data.cover,
  }));
  return [
    {
      href: "/booklet/mcc-magazine2026",
      title: "MCC Magazine 2026",
      time: Date.UTC(2026, 11, 31),
      date: "2026.12.31",
      cover,
    },
    ...added,
  ].toSorted((a, b) => b.time - a.time);
}
