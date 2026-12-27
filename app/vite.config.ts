import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/",
  plugins: [react()],
  test: { dir: "test", environment: "jsdom", setupFiles: "./test/setup.ts" },
});
