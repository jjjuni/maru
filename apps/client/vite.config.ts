import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In dev the client runs on Vite (5173) and forwards realtime + file traffic to the Node server (3000).
const api = 'http://localhost:3000';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/socket.io': { target: api, ws: true }, '/files': api } },
});
