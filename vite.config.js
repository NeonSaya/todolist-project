import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages 项目站点部署在 /<repo>/ 子路径下，构建时用 VITE_BASE 指定。
  base: process.env.VITE_BASE || "/",
  plugins: [react()],
  server: {
    // Ignore build outputs, including binaries held open by the Windows linker.
    watch: { ignored: ["**/src-tauri/target/**", "**/.cache/**"] },
  },
  build: {
    rolldownOptions: {
      output: {
        // Keep the framework cacheable between releases. The task UI stays available offline.
        codeSplitting: {
          groups: [
            {
              name: "framework",
              test: /node_modules[\\/](?:react|react-dom|scheduler|@tanstack)[\\/]/,
            },
            {
              // Keep motion available on first load so navigating offline
              // never depends on a later import of the task list.
              name: "motion",
              test: /node_modules[\\/](?:framer-motion|motion(?:-dom|-utils)?)[\\/]/,
            },
          ],
        },
      },
    },
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
