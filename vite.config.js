import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Vercel 建置時用根路徑（有雲端同步），GitHub Pages 用子路徑
  base: process.env.VERCEL ? "/" : "/tea-archive-pro/",
});
