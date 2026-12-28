// Lets the desktop app prove itself, and shows what it saw (15 seconds). Takes the one that was
// built last, or any other:
//
//   npm run app:check
//   npm run app:check -- /usr/bin/Automatonic out/check/deb
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { targetFolder } from './cargo.mjs';

const [chosen, folder = 'out/check'] = process.argv.slice(2);
const program = chosen ?? `${targetFolder()}/release/Automatonic`;
rmSync(folder, { recursive: true, force: true });
const { status, error } = spawnSync(program, ['--check', resolve(folder)], { stdio: 'inherit' });
if (error) throw error;
const report = `${folder}/report.json`;
console.log(existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : 'There is no report.');
console.log(status === 0 ? `all fine, see ${folder}/picture.png` : 'something is broken');
process.exitCode = status ?? 1;
