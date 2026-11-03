import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// `@appdeploy/client` only exists on the AppDeploy platform (not on npm), so
// local `vite dev` / `vite build` would fail with
// "Rollup failed to resolve import @appdeploy/client".
// Alias it to a local mock ONLY for local runs. On the platform
// APPDEPLOY_VITE_OUT_DIR is set, so the real module is used.
const isAppDeployBuild = Boolean(process.env.APPDEPLOY_VITE_OUT_DIR);

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: isAppDeployBuild
    ? {}
    : {
        alias: {
          '@appdeploy/client': path.resolve(
            process.cwd(),
            'src/appdeploy-client.local.ts'
          ),
        },
      },
  build: {
    outDir: process.env.APPDEPLOY_VITE_OUT_DIR || 'dist',
    sourcemap:
      process.env.APPDEPLOY_VITE_SOURCEMAP === 'hidden' ? 'hidden' : false,
    rollupOptions: {
      maxParallelFileOps: 128,
    },
  },
});
