import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    plugins: [react()],
    define: {
      __QC_DEMO_MODE__: JSON.stringify(demo),
    },
    resolve: {
      alias: {
        '@qc-demo-seed': path.resolve(
          projectRoot,
          demo ? 'src/qc/demo/demoSeed.js' : 'src/qc/demo/demoSeed.stub.js',
        ),
      },
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
