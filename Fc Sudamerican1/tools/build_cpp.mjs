import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'cpp', 'physics_addon.cpp');
const outDir = path.join(root, 'cpp', 'build');
const out = path.join(outDir, 'physics_native.node');

fs.mkdirSync(outDir, { recursive: true });

const nodeIncCandidates = [
  '/usr/include/node',
  path.join(path.dirname(process.execPath), '..', 'include', 'node'),
  '/usr/local/include/node',
];
const nodeInc = nodeIncCandidates.find((p) => fs.existsSync(path.join(p, 'node_api.h')));

if (!nodeInc) {
  console.warn('Warning: node_api.h not found, skipping native C++ addon build.');
  process.exit(0);
}

let compiler = null;
for (const c of ['g++', 'c++', 'clang++']) {
  try {
    execFileSync('which', [c], { stdio: 'ignore' });
    compiler = c;
    break;
  } catch { /* try next */ }
}

if (!compiler) {
  console.warn('Warning: C++ compiler not found, skipping native C++ addon build.');
  process.exit(0);
}

execFileSync(compiler, [
  '-O3',
  '-std=c++20',
  '-shared',
  '-fPIC',
  `-I${nodeInc}`,
  src,
  '-o',
  out,
], { stdio: 'inherit' });

const stat = fs.statSync(out);
console.log(`OK ${path.relative(root, out)} (${(stat.size / 1024).toFixed(1)} KB, ${compiler} -O3 -std=c++20)`);
