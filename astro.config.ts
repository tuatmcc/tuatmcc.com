import cloudflare from "@astrojs/cloudflare";
import { satteri } from "@astrojs/markdown-satteri";
import partytown from "@astrojs/partytown";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField, fontProviders } from "astro/config";
import expressiveCode from "astro-expressive-code";
import icon from "astro-icon";
import { markdownOptions } from "./src/markdown/config";

export default defineConfig({
  site: "https://tuatmcc.com",
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [
    react({
      include: ["**/react/**"],
    }),
    icon(),
    partytown(),
    expressiveCode({
      themes: ["github-light", "github-dark"],
    }),
  ],
  markdown: {
    processor: satteri(markdownOptions),
  },
  adapter: cloudflare({
    imageService: "passthrough",
    prerenderEnvironment: "node",
  }),
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Orbitron",
      weights: ["400", "500", "700"],
      cssVariable: "--font-family-orbitron",
    },
    {
      // Japanese body text; same family as the OG images
      provider: fontProviders.google(),
      name: "Zen Kaku Gothic New",
      weights: ["400", "500", "700"],
      cssVariable: "--font-family-zen",
    },
  ],
  env: {
    schema: {
      GOOGLE_ANALYTICS_ID: envField.string({
        context: "client",
        access: "public",
        optional: true,
      }),
      DISCORD_INVITE: envField.string({
        context: "server",
        access: "secret",
        optional: false,
      }),
      TUAT_CIDR: envField.string({
        context: "server",
        access: "secret",
        optional: false,
      }),
    },
  },
});
