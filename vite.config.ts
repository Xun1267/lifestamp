import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { recipeMarkdown } from "./scripts/recipe-markdown";
export default defineConfig({
  plugins: [recipeMarkdown(), react()],
  server: {
    port: 3000,
  },
});
