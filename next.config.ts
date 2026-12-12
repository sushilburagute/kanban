import type { NextConfig } from "next";
import { writePrecacheManifest } from "./scripts/precache";

const nextConfig: NextConfig = {
  compiler: { runAfterProductionCompile: writePrecacheManifest },
  env: {
    NEXT_PUBLIC_SHELL_VERSION:
      process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || Date.now().toString(36),
  },
};

export default nextConfig;
