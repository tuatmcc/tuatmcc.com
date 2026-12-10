import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { syncedContentGlob } from "./loaders/github";

const posts = defineCollection({
  loader: syncedContentGlob("**/index.md", "./content/posts"),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    author: z.string().optional(),
    authors: z.string().array().optional(),
    draft: z.boolean().optional(),
    tags: z.string().array().optional(),
  }),
});

const workshopCovers = defineCollection({
  loader: syncedContentGlob("*/index.md", "./content/workshops"),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    draft: z.boolean().optional(),
    author: z.string().optional(),
    authors: z.string().array().optional(),
    firstSlug: z.string().optional(),
  }),
});

const workshopPages = defineCollection({
  loader: syncedContentGlob(["*/*.md", "!*/index.md"], "./content/workshops"),
  schema: z.object({
    title: z.string(),
  }),
});

export const collections = {
  posts,
  workshopCovers,
  workshopPages,
};
