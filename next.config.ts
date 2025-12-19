import type { NextConfig } from "next";
import { codeInspectorPlugin } from "code-inspector-plugin";
import bundleAnalyzer from "@next/bundle-analyzer";
import withSerwistInit from "@serwist/next";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  experimental: {
    optimizePackageImports: [
      "motion",
      "@hugeicons/react",
      "@hugeicons-pro/core-solid-rounded",
      "@lobehub/icons",
      "lucide-react",
      "@radix-ui/react-accordion",
    ],
  },
  turbopack: {
    rules: codeInspectorPlugin({
      bundler: "turbopack",
      showSwitch: true,
    }),
  },
};

export default withSerwist(withBundleAnalyzer(nextConfig));
