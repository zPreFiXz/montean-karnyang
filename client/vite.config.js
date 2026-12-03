import path from "path";
import { fileURLToPath } from "url";

// ESM ไม่มี __dirname ให้สร้างเองจาก import.meta.url
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    // dev: ส่งต่อ /api ไปหา Express (port 3000) ให้เว็บเรียก same-origin ได้เหมือนตอนรันจริง
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      // รูปอะไหล่ผ่านสำเนาในเซิร์ฟเวอร์ (ดู server/utils/imageCache.js)
      "/img": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
