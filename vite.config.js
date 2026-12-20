import { defineConfig } from "vite";
import { existsSync, readFileSync, readdirSync } from "node:fs";
export default defineConfig({
  base: "./",
  define: {
    __ICONS__: JSON.stringify(
      Object.fromEntries(
        readdirSync("public/assets/icons")
          .filter((n) => n.endsWith(".svg"))
          .map((n) => [n, readFileSync("public/assets/icons/" + n, "utf8")]),
      ),
    ),
    __ART__: JSON.stringify(
      ["orion", "ursa_major", "cassiopeia"].filter((n) =>
        existsSync("public/assets/constellations/art_" + n + ".svg"),
      ),
    ),
  },
  plugins: [
    {
      name: "preview",
      transformIndexHtml(html) {
        return existsSync("public/assets/og_preview.jpg")
          ? html.replace(
              "</head>",
              '<meta property="og:image" content="./assets/og_preview.jpg"></head>',
            )
          : html;
      },
    },
  ],
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: { manualChunks: { three: ["three"], peer: ["peerjs"] } },
    },
  },
});
