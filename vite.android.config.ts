/**
 * Static build for the Android app (Capacitor webDir = dist/android).
 * `bun run build` (the TanStack Start web build used by the online version) is unchanged.
 */
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  root: path.resolve(__dirname, "native"),
  publicDir: path.resolve(__dirname, "public"),
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
    dedupe: ["react", "react-dom", "three", "@react-three/fiber", "@tanstack/react-router"],
  },
  define: { "import.meta.env.VITE_NATIVE": JSON.stringify("1") },
  build: {
    outDir: path.resolve(__dirname, "dist/android"),
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4000,
  },
});
