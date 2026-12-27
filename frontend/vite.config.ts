import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the browser talks only to Vite, which passes API calls on to Django.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
});
