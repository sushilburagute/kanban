import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { writePrecacheManifest } from "../scripts/precache";

test("missing compiler chunks replace stale URLs with the runtime discovery fallback", async (t) => {
  const projectDir = await mkdtemp(join(tmpdir(), "kanban-precache-"));
  t.after(() => rm(projectDir, { recursive: true, force: true }));
  await mkdir(join(projectDir, "public"));
  const manifest = join(projectDir, "public", "offline-assets.json");
  await writeFile(manifest, '["/_next/static/chunks/stale.js"]');
  await writePrecacheManifest({ projectDir, distDir: join(projectDir, ".next") });
  assert.deepEqual(JSON.parse(await readFile(manifest, "utf8")), []);
});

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
