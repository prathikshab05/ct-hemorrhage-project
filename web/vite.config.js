import { defineConfig } from "vite";

export default defineConfig({
  // The page images live in ../assets, shared with the rest of the repository.
  server: { fs: { allow: [".."] } },
  // Keep fonts and images as files, because the site's security policy blocks inlined fonts.
  build: { assetsInlineLimit: 0 },
  worker: { format: "es" },
});
