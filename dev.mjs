import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = fileURLToPath(new URL('.', import.meta.url));
const buildDir = path.join(projectDir, 'release', 'chess-study');
const pluginFiles = [
  'main.js',
  'main.js.LEGAL.txt',
  'manifest.json',
  'styles.css',
  'LICENSE-Stockfish.txt',
  'LICENSE-chess.js.txt',
];

function ensurePluginDirectory(directory) {
  const entry = fs.lstatSync(directory, { throwIfNoEntry: false });
  if (!entry) {
    fs.mkdirSync(directory);
  } else if (!entry.isDirectory()) {
    throw new Error(`Expected a directory at ${directory}`);
  }
}

try {
  const vaultPath = process.env.CHESS_STUDY_DEV_VAULT;
  if (!vaultPath?.trim()) {
    throw new Error('Set CHESS_STUDY_DEV_VAULT to the path of an existing Obsidian test vault.');
  }

  const vault = fs.realpathSync(vaultPath);
  const obsidianDir = path.join(vault, '.obsidian');
  if (!fs.lstatSync(obsidianDir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Expected an .obsidian directory inside the vault at ${vault}`);
  }

  console.log('Building Chess Study…');
  execFileSync(process.execPath, ['build.mjs'], { cwd: projectDir, stdio: 'inherit' });

  const pluginsDir = path.join(obsidianDir, 'plugins');
  const destination = path.join(pluginsDir, 'chess-study');
  console.log(`Build complete. Deploying Chess Study to ${destination}`);
  ensurePluginDirectory(pluginsDir);
  ensurePluginDirectory(destination);

  // Stage the files first, then replace each artifact without following existing links.
  const stagingDir = fs.mkdtempSync(path.join(destination, '.deploy-'));
  try {
    for (const file of pluginFiles) {
      fs.copyFileSync(path.join(buildDir, file), path.join(stagingDir, file));
      if (fs.lstatSync(path.join(destination, file), { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error(`Cannot replace a directory with a plugin file at ${path.join(destination, file)}`);
      }
    }
    for (const file of pluginFiles) {
      fs.renameSync(path.join(stagingDir, file), path.join(destination, file));
    }
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }

  console.log('Deployment complete. Reload Chess Study in Obsidian to use the new build.');
} catch (error) {
  console.error(`Chess Study development deployment failed: ${error.message}`);
  process.exitCode = 1;
}
