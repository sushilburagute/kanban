import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Collect lazy chunks before the deployment adapter moves the compiled assets.
export async function writePrecacheManifest({
  projectDir,
  distDir,
}: {
  projectDir: string;
  distDir: string;
}) {
  const files = await readdir(join(distDir, "static", "chunks"), { recursive: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      // Some adapters emit client chunks separately. Clear any stale local manifest.
      return [];
    }
  );
  const chunks = files
    .filter((file) => /\.(js|css)$/.test(file))
    .map((file) => "/_next/static/chunks/" + file.replaceAll("\\", "/"));
  if (!chunks.length)
    console.warn("Offline assets will be discovered during service worker install");
  await writeFile(join(projectDir, "public", "offline-assets.json"), JSON.stringify(chunks.sort()));
}
