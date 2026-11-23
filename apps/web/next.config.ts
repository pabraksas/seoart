import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Хосты, которые dev-сервер обязан принять при запросе с чужого хоста
  // (ngrok, nginx-прокси). Без этого Next.js 16 отвечает 404 page not found.
  // Записи — hostname без схемы и порта; поддерживается *.domain.tld.
  allowedDevOrigins: (process.env.DEV_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== ''),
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
