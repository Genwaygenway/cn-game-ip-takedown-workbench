import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nodeModulesDir = path.join(rootDir, 'node_modules');
const serverEntry = path.join(rootDir, 'dist', 'server', 'server', 'index.js');
const clientEntry = path.join(rootDir, 'dist', 'client', 'index.html');

if (!fs.existsSync(nodeModulesDir)) {
  console.error('[ensure-build] Dependencies are not installed. Please run "npm install" first.');
  process.exit(1);
}

if (!fs.existsSync(serverEntry) || !fs.existsSync(clientEntry)) {
  console.log('[ensure-build] dist/ artifacts not found. Building client and server before start...');
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}
