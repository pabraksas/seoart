import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // `forbidden()` из server-компонента (страница /admin) и ответ 403
    // вместе с src/app/forbidden.tsx. Без флага вызов forbidden() роняет
    // рендер в 500.
    authInterrupts: true,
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
