// Genera dist/index.html: una sola página sin dependencias, con los diseños base ya medidos.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { baseLibrary } from '../src/core/measure.ts';
const lib = baseLibrary(); for (const b of Object.values(lib)) if (!b.prof) throw new Error(`Diseño base inválido: ${b.id} (${b.missing})`);
const out = await build({ entryPoints: ['src/ui/app.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none' });
const html = readFileSync('src/ui/index.html', 'utf8').replace('/*APP*/', () => `const BASE=${JSON.stringify(lib)};\n${out.outputFiles[0].text}`);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', html); console.log('dist/index.html', Math.round(html.length / 1024), 'KB');
