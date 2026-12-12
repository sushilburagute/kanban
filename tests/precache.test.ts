import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { writePrecacheManifest } from "../scripts/precache";

test("offline manifest follows the compiler output directory and includes lazy chunks", async (t) => {
  const projectDir = await mkdtemp(join(tmpdir(), "kanban-precache-"));
  t.after(() => rm(projectDir, { recursive: true, force: true }));
  const distDir = join(projectDir, "custom-output");
  const chunks = join(distDir, "static", "chunks");
  await mkdir(join(chunks, "lazy"), { recursive: true });
  await mkdir(join(projectDir, "public"));
  for (const file of ["lazy/editor.js", "app.css", "app.css.map"]) {
    await writeFile(join(chunks, file), "");
  }
  await writePrecacheManifest({ projectDir, distDir });
  const manifest = await readFile(join(projectDir, "public", "offline-assets.json"), "utf8");
  assert.deepEqual(JSON.parse(manifest), [
    "/_next/static/chunks/app.css",
    "/_next/static/chunks/lazy/editor.js",
  ]);
});
