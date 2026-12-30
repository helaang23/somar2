import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const OPTIONAL_MODELS = ['soldier_base.glb', 'horse_base.glb', 'weapon_sword.glb', 'shield_round.glb', 'tree_pine.glb'];

// Tells the game which optional GLB files really exist in public/models, so a missing file is
// never requested (no 404s) and the procedural model is used instead.
function solmarModels(): Plugin {
  const id = 'virtual:solmar-models';
  const dir = path.resolve(__dirname, 'public/models');
  return {
    name: 'solmar-models',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load(source) {
      if (source !== `\0${id}`) return null;
      const present = OPTIONAL_MODELS.filter((f) => fs.existsSync(path.join(dir, f)));
      return `export default ${JSON.stringify(present)};`;
    },
    configureServer(server) {
      const refresh = (file: string): void => {
        if (!OPTIONAL_MODELS.includes(path.basename(file))) return;
        const mod = server.moduleGraph.getModuleById(`\0${id}`);
        if (mod) server.moduleGraph.invalidateModule(mod);
      };
      server.watcher.on('add', refresh).on('unlink', refresh);
    },
  };
}

// Same idea for recorded music: public/audio/<trackKey>.mp3 replaces the built-in score.
function solmarAudio(): Plugin {
  const id = 'virtual:solmar-audio';
  const dir = path.resolve(__dirname, 'public/audio');
  return {
    name: 'solmar-audio',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load: (source) => (source === `\0${id}` ? `export default ${JSON.stringify(fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.mp3')) : [])};` : null),
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      solmarModels(),
      solmarAudio(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            // Sounds are imported and bundled already
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true, filter: (f) => !f.startsWith(path.join(srcAssets, 'audio'))});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          // Libraries and texts change at different times than the game, so each caches on its own
          codeSplitting: {
            groups: [
              {name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 40},
              {name: 'three-core', test: /three[\\/]build[\\/]three\.core/, priority: 30},
              {name: 'three-render', test: /three[\\/]build[\\/]/, priority: 20},
              {name: 'texts', test: /src[\\/]i18n[\\/]/, priority: 10},
              {name: 'rules', test: /src[\\/](core|data)[\\/]/, priority: 5},
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
