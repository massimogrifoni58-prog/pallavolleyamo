import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Il sito si divide in parti: React, dati (cambiano spesso) e codice del sito.
// Cosi', quando si aggiornano solo i dati, il browser riusa le altre parti gia' scaricate.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/scheduler")) return "react";
          if (id.includes("node_modules/leaflet")) return "mappa";
          if (/[\\/]data[\\/][^\\/]+\.json$/.test(id)) return "dati";
        },
      },
    },
  },
});
