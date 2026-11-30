// Builds dist/styles.css (tokens, base styles, fonts and component utilities)
// for consumers of the published package. Workspace apps use the source CSS instead.
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: true,
    rollupOptions: {
      input: { styles: 'src/styles/index.css' },
      output: {
        assetFileNames: (asset) =>
          asset.names.some((n) => n.endsWith('.css')) ? '[name][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
