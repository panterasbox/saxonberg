import { defineConfig } from "vitest/config";
import { callSecPlugin } from "@saxonberg/server/services/loader/vite-plugin";

/** The pack ships no code: its one suite holds the Book of Jeruel to its words. */
export default defineConfig({
  plugins: [callSecPlugin()],
  test: { globals: true, environment: "node", include: ["__tests__/**/*.test.ts"] },
});
