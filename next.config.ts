import type { NextConfig } from "next";

const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
const isUserSite = repositoryName.endsWith(".github.io");
const pagesBasePath = process.env.GITHUB_ACTIONS === "true" && repositoryName && !isUserSite
  ? `/${repositoryName}`
  : "";

// Vercel hosts only the trial of the parent portal; the live site is built by GitHub
// Actions. The address and publishable key are the public ones in deploy-pages.yml.
const trialEnvironment = process.env.VERCEL === "1" ? {
  NEXT_PUBLIC_PARENT_DEMO: "1",
  NEXT_PUBLIC_SUPABASE_URL: "https://datpwzmistmoelqcaibg.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_Wxc-KcFzMSo7Ky4fanMvBw_kjOG0fcM",
} : { NEXT_PUBLIC_PARENT_DEMO: process.env.NEXT_PUBLIC_PARENT_DEMO ?? "0" };

const nextConfig: NextConfig = {
  env: trialEnvironment,
  output: "export",
  trailingSlash: true,
  basePath: pagesBasePath,
  assetPrefix: pagesBasePath || undefined,
  images: { unoptimized: true },
};

export default nextConfig;
