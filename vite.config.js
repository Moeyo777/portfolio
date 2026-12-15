import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from Moeyo777.github.io (a user site), so the base path stays '/'.
export default defineConfig({
  plugins: [react()],
});
