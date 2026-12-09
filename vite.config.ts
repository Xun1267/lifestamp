import netlify from "@netlify/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { recipeMarkdown } from "./scripts/recipe-markdown";
export default defineConfig({
  plugins: [recipeMarkdown(), react(), netlify()],
  server: {
    port: 3000,
  },
});
