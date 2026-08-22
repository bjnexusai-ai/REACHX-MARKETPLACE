/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    env: {
      VITE_RAZORPAY_KEY_ID: "rzp_test_dummy_key",
      VITE_API_BASE_URL: "http://localhost:8080/api/v1",
    },
  },
});
