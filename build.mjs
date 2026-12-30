import { build } from 'esbuild';

await build({
  entryPoints: ['extension/src/content.ts', 'extension/src/background.ts'],
  outdir: 'extension/dist',
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  charset: 'utf8',
  logLevel: 'info',
});
