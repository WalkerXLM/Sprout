import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { dir: "test", environment: "jsdom", setupFiles: "./test/setup.ts" },
});
