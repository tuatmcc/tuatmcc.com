import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "tuatmcc-com",
    compatibilityDate: "2025-07-31",
    previewUrls: true,
    observability: {
      enabled: true,
    },
    env: {
      DISCORD_INVITE: bindings.secret(),
      TUAT_CIDR: bindings.secret(),
      GITHUB_OAUTH_ID: bindings.secret(),
      GITHUB_OAUTH_SECRET: bindings.secret(),
      SESSION: bindings.kv({
        id: "7fca19d7d38a42a291566f79b76b68ad",
      }),
    },
  },
});
