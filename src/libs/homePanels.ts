import { getCollection } from "astro:content";

/** The home page's sections in order; Products only appears once something is published. */
export async function getHomePanels() {
  const hasProducts =
    (await getCollection("products", ({ data }) => !data.draft)).length > 0;
  return {
    hasProducts,
    panels: [
      { id: "top", label: "Top" },
      { id: "about", label: "About" },
      { id: "activities", label: "Activities" },
      ...(hasProducts ? [{ id: "products", label: "Products" }] : []),
      { id: "booklet", label: "Booklet" },
      { id: "recruit", label: "Join us" },
    ],
  };
}
