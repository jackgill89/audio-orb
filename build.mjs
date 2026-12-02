// Builds the web demo and the Chrome extension into dist/.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/demo', { recursive: true });
mkdirSync('dist/extension', { recursive: true });

const common = { bundle: true, minify: true, target: 'chrome110', logLevel: 'info' };

await build({ ...common, entryPoints: ['demo/demo.js'], outfile: 'dist/demo/demo.js', format: 'esm' });
cpSync('demo/index.html', 'dist/demo/index.html');
cpSync('demo/demo.css', 'dist/demo/demo.css');

// Content scripts can't be ES modules, so the extension is a single IIFE bundle.
await build({ ...common, entryPoints: ['extension/content.js'], outfile: 'dist/extension/content.js', format: 'iife' });
cpSync('extension/manifest.json', 'dist/extension/manifest.json');
cpSync('extension/content.css', 'dist/extension/content.css');
cpSync('extension/icons', 'dist/extension/icons', { recursive: true });

console.log('Built demo to dist/demo and extension to dist/extension');
