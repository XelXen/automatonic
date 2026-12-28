// Builds the desktop app for the system that this runs on, and puts what people can download
// into out/app (2 minutes, the first time 4):
//
//   npm run app:build
//   npm run app:build -- --no-bundle    only the program itself, in target/release
//
// On a Mac, `-- --target universal-apple-darwin` makes one that runs on all of them.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { discreet, targetFolder } from './cargo.mjs';

const wishes = process.argv.slice(2);
const target = wishes[wishes.indexOf('--target') + 1 || -1];
const host = execFileSync('rustc', ['-vV'], { encoding: 'utf8' }).match(/host: (\S+)/)[1];

const compiled =
  target === 'universal-apple-darwin'
    ? ['aarch64-apple-darwin', 'x86_64-apple-darwin']
    : [target ?? host];
const flags = compiled.flatMap(discreet);

const tauri = join('node_modules', '@tauri-apps', 'cli', 'tauri.js');
const { status } = spawnSync(process.execPath, [tauri, 'build', ...wishes, '--', ...flags], {
  stdio: 'inherit',
});
if (status !== 0) process.exit(status ?? 1);
if (wishes.includes('--no-bundle')) process.exit(0);

/** Names without a version, so that a link to the latest one never changes. */
const NAMES = {
  '-setup.exe': 'Automatonic-Windows.exe',
  '.dmg': 'Automatonic-macOS.dmg',
  '.AppImage': 'Automatonic-Linux.AppImage',
  '.deb': 'Automatonic-Linux.deb',
};
// Tools and older versions can lie beside what was built just now.
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const fresh = `Automatonic_${version}_`;
const shelf = join(targetFolder(), target ?? '', 'release', 'bundle');
rmSync('out/app', { recursive: true, force: true });
mkdirSync('out/app', { recursive: true });
for (const file of readdirSync(shelf, { recursive: true })) {
  const ending = Object.keys(NAMES).find((end) => file.endsWith(end));
  if (!ending || !basename(file).startsWith(fresh)) continue;
  copyFileSync(join(shelf, file), join('out/app', NAMES[ending]));
  console.log(`out/app/${NAMES[ending]}`);
}
