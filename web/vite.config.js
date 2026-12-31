import { defineConfig } from "vite";

// The page images live in ../assets, shared with the rest of the repository.
export default defineConfig({
  server: { fs: { allow: [".."] } },
  worker: { format: "es" },
});
