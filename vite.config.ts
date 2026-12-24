/* Builds the screens of public/ into dist/, which server/server.ts serves; `pnpm dev` serves them as they are edited. */
import { cpSync } from "node:fs";
import { defineConfig } from "vite";

const APP = process.env.MOONSHINE_URL ?? "http://127.0.0.1:4000";

/** Files the screens load by address while they run: copied as they are. */
const AS_IS = ["app/_vendor", "app/_kit/connect-kit.js", "app/_kit/connect-kit-answers.js"];

export default defineConfig({
  root: "public",
  publicDir: false,
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    manifest: true,
    target: "es2022",
    rolldownOptions: {
      /* Astryx marks its files "use client" for server-rendering frameworks; here every file runs in the browser */
      onLog: (level, log, print) => log.code !== "MODULE_LEVEL_DIRECTIVE" && print(level, log),
      input: ["ui", "welcome"].map(p => `${import.meta.dirname}/public/app/${p}/index.html`)
    }
  },
  server: { proxy: { "/api": APP, "/connectors": APP, "/brand": APP } },
  plugins: [
    {
      name: "copy-as-is",
      apply: "build",
      closeBundle() {
        for (const f of AS_IS) cpSync(`public/${f}`, `dist/${f}`, { recursive: true });
      }
    }
  ]
});
