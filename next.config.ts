import type { NextConfig } from "next";

const FONTS = [
  "./src/assets/fonts/archivo-400.ttf",
  "./src/assets/fonts/archivo-800.ttf",
  "./node_modules/@fontsource/archivo/files/archivo-latin-800-normal.woff",
  "./node_modules/@fontsource/archivo/files/archivo-latin-400-normal.woff",
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp"],
  // Fonts are read from disk at runtime (wordmarks and PDF lookbooks), so ship them with those routes.
  outputFileTracingIncludes: {
    "/api/prospects/[id]/advance": FONTS,
    "/api/prospects/[id]/download": FONTS,
    "/api/proposals/[token]/lookbook": FONTS,
  },
};

export default nextConfig;
