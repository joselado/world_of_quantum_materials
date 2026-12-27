import { defineConfig } from 'vite';

// Relative asset paths, which is what lets one build run from anywhere it is
// put: a GitHub Pages project site serves the game from a sub-path
// (/world_of_quantum_materials/), a downloaded copy runs from a local folder,
// and a plain static host serves it from the root. Vite's default absolute
// base ("/assets/...") is correct for none of those but the last.
//
// Safe for the one kind of chunk that is fetched later too, the languages
// (src/i18n/index.ts): Vite resolves a dynamic import() with a relative base
// against the script that asks for it, not against the page.
export default defineConfig({
  base: './',
});
