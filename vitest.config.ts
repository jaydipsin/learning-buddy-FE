import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Ionic ships browser-oriented directory imports that Node ESM cannot
    // resolve directly. Let Vite resolve these dependencies for the tests.
    server: { deps: { inline: [/@ionic\//, /@stencil\//, /ionicons/] } },
  },
});
