#!/usr/bin/env node
// Cross-platform launcher: checks Node, installs game/ dependencies if
// needed, then starts the Vite dev server (which opens the browser itself).
// Keep this file parseable by old Node (no `??`, no `?.`): a syntax error
// stops the whole file before the version check below can say what's wrong.
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REQUIRED_NODE_MAJOR = 18;
// What to hand to spawn for an npm command. On Windows npm is a .cmd file, which
// Node only starts through a shell, and then as one string.
const npm = (...args) => {
  const options = { cwd: gameDir, stdio: 'inherit' };
  return process.platform === 'win32' ? [['npm', ...args].join(' '), { ...options, shell: true }] : ['npm', args, options];
};
const gameDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'game');

function fail(message) {
  console.error(`world_of_quantum_materials: ${message}`);
  process.exit(1);
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
if (Number.isNaN(nodeMajor) || nodeMajor < REQUIRED_NODE_MAJOR) {
  fail(
    `needs Node.js ${REQUIRED_NODE_MAJOR}+ (found ${process.version}). ` +
      'Install a current Node.js from https://nodejs.org and try again.'
  );
}

if (!existsSync(gameDir)) {
  fail(`expected a "game" folder next to "bin" at ${gameDir}, but it's missing.`);
}

const nodeModulesDir = path.join(gameDir, 'node_modules');
const lockFile = path.join(gameDir, 'package-lock.json');
const needsInstall =
  !existsSync(nodeModulesDir) ||
  (existsSync(lockFile) && statSync(lockFile).mtimeMs > statSync(nodeModulesDir).mtimeMs);

if (needsInstall) {
  console.log('world_of_quantum_materials: installing dependencies (first run or lockfile changed)...');
  const install = spawnSync(...npm('install'));
  if (install.status !== 0) {
    fail('"npm install" failed -- see the output above.');
  }
}

console.log('world_of_quantum_materials: starting the dev server...');
// --open is passed only here (not baked into game/package.json's "dev"
// script) so headless tooling that runs "npm run dev" directly -- the
// run-game/verify-ui skills, CI -- doesn't get a browser-launch attempt.
const dev = spawn(...npm('run', 'dev', '--', '--open'));
dev.on('exit', (code) => process.exit(code === null ? 0 : code));
