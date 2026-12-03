import { readdirSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { defineConfig } from "vite";
import { TOWN } from "./src/town-assets.js";

const avatarAssetsDirectory = path.resolve(
  "public/assets/avatar/clothing"
);

function getAvatarManifest() {
  const manifest = {};

  if (!existsSync(avatarAssetsDirectory)) {
    return manifest;
  }

  const categories = readdirSync(avatarAssetsDirectory, {
    withFileTypes: true,
  });

  for (const category of categories) {
    if (!category.isDirectory()) continue;

    const categoryPath = path.join(
      avatarAssetsDirectory,
      category.name
    );

    manifest[category.name] = readdirSync(categoryPath, {
      withFileTypes: true,
    })
      .filter((file) => file.isFile() && /\.(png|webp)$/i.test(file.name))
      .map((file) => ({
        name: path.parse(file.name).name,
        src: `/assets/avatar/clothing/${category.name}/${file.name}`,
      }));
  }

  return manifest;
}

function avatarManifestPlugin() {
  const manifestPath = "/assets/avatar/manifest.json";

  return {
    name: "avatar-assets-manifest",

    configureServer(server) {
      server.middlewares.use(manifestPath, (req, res, next) => {
        if (req.method !== "GET") return next();

        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(getAvatarManifest()));
      });
    },

    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "assets/avatar/manifest.json",
        source: JSON.stringify(getAvatarManifest(), null, 2),
      });
    },
  };
}

export default defineConfig({
  publicDir: "public",
  build: {
    rollupOptions: {
      output: {
        // three.js in a file of its own: it changes only when the three package is updated, so after a
        // deploy a returning player's browser keeps it and downloads just the game's code again
        manualChunks: (id) => (id.includes("/node_modules/three/") ? "three" : undefined),
      },
    },
  },
  plugins: [
    {
      name: "avatar-manifest",

      configureServer(server) {
        server.middlewares.use("/assets/avatar/manifest.json", (req, res) => {
          try {
            const manifest = getAvatarManifest();

            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(manifest));
          } catch (error) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: error.message }));
          }
        });
      },

      generateBundle() {
        const manifest = getAvatarManifest();

        this.emitFile({
          type: "asset",
          fileName: "assets/avatar/manifest.json",
          source: JSON.stringify(manifest, null, 2),
        });
      },
    },

    {
      name: "town-gzip",
      apply: "build",

      generateBundle() {
        const model = new URL(TOWN.fbx, "file:///");

        if (model.protocol !== "file:" || model.host) return;

        const modelUrl = new URL(`./public${model.pathname}`, import.meta.url);

        if (!existsSync(modelUrl)) return;

        const source = gzipSync(readFileSync(modelUrl), { level: 9 });
        const fileName = `${decodeURIComponent(model.pathname.slice(1))}.gz`;

        this.emitFile({ type: "asset", fileName, source });
      },
    },
  ],
  server: {
    // em dev, /ws/* vai pro wrangler (Worker + Durable Object) na porta 8787
    proxy: { "/ws": { target: "ws://localhost:8787", ws: true }, "/api": "http://localhost:8787" },
  },
});
