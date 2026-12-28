// Genera dist/index.html: una sola página, con los sistemas de serie ya medidos.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Library } from '../src/core/plan.ts';
import { measure } from '../src/core/sim.ts';
import { BASE } from '../src/data/base.ts';
const lib: Library = {}; for (const f of BASE) { const p = f(lib); lib[p.id] = p; measure(p, lib); if (!p.prof) throw new Error(`Sistema de serie inválido: ${p.id} (${p.why})`); }
const out = await build({ entryPoints: ['src/ui/app.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none' });
const html = readFileSync('src/ui/index.html', 'utf8').replace('/*APP*/', () => `const BASE_LIB=${JSON.stringify(lib)};\n${out.outputFiles[0].text}`);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', html); console.log('dist/index.html', Math.round(html.length / 1024), 'KB');
