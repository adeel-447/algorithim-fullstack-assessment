import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dashboard pages always hit Postgres; Cache Components prerender rules fight that.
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
