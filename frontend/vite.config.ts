import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const appVersion: string = pkg.version || '2.0.0';

let buildHash = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7);
if (!buildHash) {
  try {
    buildHash = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    buildHash = '';
  }
}

const dateParts = Object.fromEntries(
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Santiago',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
    .formatToParts(new Date())
    .map(p => [p.type, p.value])
);
const buildDate = `${dateParts.day}/${dateParts.month}/${dateParts.year} • ${dateParts.hour}:${dateParts.minute} hrs`;

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_HASH__: JSON.stringify(buildHash),
    __APP_BUILD_DATE__: JSON.stringify(buildDate)
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-icons': ['lucide-react'],
          'vendor-ui': ['sweetalert2']
        }
      }
    }
  },
  server: {
    host: true,
    port: 3000,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        secure: false
      }
    }
  }
});
