import { readFileSync, renameSync, rmSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const rootDir = dirname(fileURLToPath(import.meta.url));

/**
 * Copies manifest.json to dist/ and flattens extension HTML pages
 * (popup.html, options.html) to the dist root so manifest paths resolve cleanly.
 */
function chromeExtensionPlugin(): Plugin {
  return {
    name: "chrome-extension-bundle",
    enforce: "post",
    generateBundle() {
      const manifestContent = readFileSync(
        resolve(rootDir, "manifest.json"),
        "utf-8",
      );
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: manifestContent,
      });
    },
    closeBundle() {
      const outDir = resolve(rootDir, "dist");
      const moves: Array<[string, string]> = [
        [resolve(outDir, "src/popup/popup.html"), resolve(outDir, "popup.html")],
        [
          resolve(outDir, "src/options/options.html"),
          resolve(outDir, "options.html"),
        ],
      ];

      for (const [from, to] of moves) {
        if (existsSync(from)) {
          renameSync(from, to);
        }
      }

      const srcOutDir = resolve(outDir, "src");
      if (existsSync(srcOutDir)) {
        rmSync(srcOutDir, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  base: "/",
  publicDir: "public",
  plugins: [chromeExtensionPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        popup: resolve(rootDir, "src/popup/popup.html"),
        options: resolve(rootDir, "src/options/options.html"),
        background: resolve(rootDir, "src/background/service-worker.ts"),
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === "background"
            ? "background.js"
            : "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash].[ext]",
      },
    },
  },
});
