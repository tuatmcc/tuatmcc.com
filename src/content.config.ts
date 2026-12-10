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

// Works and things the club runs: one folder per item in hp-md-content/products
const products = defineCollection({
  loader: syncedContentGlob("*/index.md", "./content/products"),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      summary: z.string().optional(),
      image: image().optional(),
      tags: z.string().array().default([]),
      links: z
        .object({
          label: z.string(),
          url: z.url().refine((url) => /^https?:/u.test(url)),
        })
        .array()
        .default([]),
      authors: z.string().array().default([]),
      // shown on the home page
      featured: z.boolean().default(false),
      draft: z.boolean().default(false),
    }),
});

// Club magazines: one folder per issue in hp-md-content/booklets
const booklets = defineCollection({
  loader: syncedContentGlob("*/index.md", "./content/booklets"),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      description: z.string().optional(),
      cover: image(),
      info: z
        .object({ term: z.string(), value: z.string() })
        .array()
        .default([]),
      contents: z
        .object({
          page: z.coerce.number(),
          title: z.string(),
          subtitle: z.string().optional(),
          author: z.string().optional(),
        })
        .array()
        .default([]),
      draft: z.boolean().default(false),
    }),
});

export const collections = {
  products,
  booklets,
  posts,
  workshopCovers,
  workshopPages,
};
