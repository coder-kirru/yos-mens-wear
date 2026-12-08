import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const jsDirs = [
  'server.js',
  'app.js',
  'config',
  'models',
  'services',
  'middleware',
  'controllers',
  'routes',
  'public/js',
  'tests',
];

function collectJsFiles(entry) {
  const fullPath = path.join(root, entry);
  if (!fs.existsSync(fullPath)) return [];
  const stat = fs.statSync(fullPath);
  if (stat.isFile()) return entry.endsWith('.js') ? [fullPath] : [];
  const files = [];
  for (const child of fs.readdirSync(fullPath)) {
    files.push(...collectJsFiles(path.join(entry, child)));
  }
  return files;
}

const allFiles = jsDirs.flatMap(collectJsFiles);
for (const file of allFiles) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Syntax check passed for ${allFiles.length} JavaScript files.`);
