import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `next dev` only serves its dev assets to these hosts (the gateway, the VM's LAN
  // address, ...). Comma-separated, from compose; production builds ignore it.
  allowedDevOrigins: (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "localhost,127.0.0.1,gateway")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean),
  cacheComponents: true,
  partialPrefetching: true,
  // Photos are resized by imgproxy (see docs/adr/0006); next/image only builds
  // the srcset. Widths here must match the imgproxy presets.
  images: {
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    deviceSizes: [320, 480, 720, 960, 1440],
    imageSizes: [],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
