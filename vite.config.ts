/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

import { contentSecurityPolicy } from './config/content-security-policy.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = {
    '/api': {
      target: env.API_PROXY_TARGET || 'http://127.0.0.1:8000',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api/, ''),
    },
  };

  return {
    plugins: [react(), contentSecurityPolicy(env.VITE_API_BASE_URL || '/api')],
    // Fonts stay separate files, because the content security policy refuses data: fonts.
    build: { assetsInlineLimit: 0 },
    server: { proxy },
    preview: { proxy },
  };
});
