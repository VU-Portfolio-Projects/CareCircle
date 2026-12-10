import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The API tests share one local Postgres database, so test files run one at a time.
    fileParallelism: false,
    globalSetup: ["test/global-setup.ts"],
    testTimeout: 20_000,
  },
});
