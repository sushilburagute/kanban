import { readdir, writeFile } from "node:fs/promises";

// Include lazy editor and command chunks, which don't occur in server HTML.
const files = await readdir(".next/static/chunks", { recursive: true });
const chunks = files
  .filter((file) => /\.(js|css)$/.test(file))
  .map((file) => "/_next/static/chunks/" + file.replaceAll("\\", "/"));
await writeFile("public/offline-assets.json", JSON.stringify(chunks.sort()));
