import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Jewellery Studio",
        short_name: "Jewellery Studio",
        description: "Master dashboard for Neeraj Jewellers and Radha Krishna Jewellers",
        theme_color: "#1f3a2d",
        background_color: "#f7f3ea",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      // Only the app shell is cached; Supabase requests always go to the network.
      workbox: { navigateFallback: "/index.html" },
    }),
  ],
});
