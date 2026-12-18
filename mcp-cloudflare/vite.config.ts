import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: {
    lib: {
      entry: "src/widget.ts",
      formats: ["es"],
      fileName: "widget",
    },
    outDir: "public",
    emptyOutDir: false,
  },
});
