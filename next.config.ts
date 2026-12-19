import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp"],
  // The wordmark font is read from disk at runtime, so ship it with the pipeline route.
  outputFileTracingIncludes: {
    "/api/prospects/[id]/advance": ["./node_modules/@fontsource/archivo/files/archivo-latin-800-normal.woff"],
  },
};

export default nextConfig;
