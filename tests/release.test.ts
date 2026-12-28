/** What has to be true before a version can be released. */
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { version } from '../package.json';

const notes = (tag: string) =>
  execFileSync(process.execPath, ['scripts/notes.mjs', tag], { encoding: 'utf8', stdio: 'pipe' });

it('this version has a story, and tells how to get it', () => {
  const text = notes(`v${version}`);
  expect(text.indexOf('## Getting it')).toBeGreaterThan(100);
  expect(text).toContain(`/releases/download/v${version}/Automatonic-Windows.exe`);
  expect(text).not.toContain('/latest/');
});

it('no other version can be released', () => {
  expect(() => notes('v0.0.1')).toThrow('package.json says');
});
