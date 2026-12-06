import path from "node:path";
import { defineConfig } from "vitest/config";

// Tests d'intégration : exécutés contre le projet Supabase réel configuré
// dans .env.local. Chaque suite se désactive automatiquement si les variables
// requises sont absentes (ex. CI sans accès base).
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
    },
  },
});
