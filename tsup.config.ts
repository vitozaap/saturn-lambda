import { defineConfig } from "tsup"

export default defineConfig({
    entry: { index: "src/handler.ts" },
    format: ['cjs'],
    platform: "node",
    target: "node24",
    outDir: "dist",
    clean: true,
    minify: true,
    sourcemap: true,
    noExternal: ['pg', '@aws-sdk/client-sqs', 'ioredis'],
    external: ['pg-native']
})