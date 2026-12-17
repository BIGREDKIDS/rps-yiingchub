import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/game.html" },
        { source: "/index.html", destination: "/game.html" },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/:file(game.html|index.html|RPS-App.apk|update-manifest.json)",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
