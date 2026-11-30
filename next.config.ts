import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The demo stores access-controlled PDFs on the local disk and
  // uses Node's built-in SQLite driver. Keep these out of the bundler.
  serverExternalPackages: ["pdf-lib"],
  outputFileTracingIncludes: {
    "/**": ["./fixtures/**"],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
};

export default nextConfig;
