// Collects the licences of everything that others wrote and that ends up in the desktop app,
// for its credits. Runs by itself whenever the app is built, and writes dist/licences.txt.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const APP = 'automatonic-app';
const options = { encoding: 'utf8', maxBuffer: 1 << 28 };
const host = execFileSync('rustc', ['-vV'], options).match(/host: (\S+)/)[1];
const { packages, resolve } = JSON.parse(
  execFileSync('cargo', ['metadata', '--format-version=1', '--filter-platform', host], options),
);
const byId = new Map(packages.map((crate) => [crate.id, crate]));
const nodes = new Map(resolve.nodes.map((node) => [node.id, node]));

// What only helps with building the app does not become a part of it.
const inside = new Set();
const visit = (id) => {
  if (inside.has(id)) return;
  inside.add(id);
  for (const { pkg, dep_kinds } of nodes.get(id).deps) {
    if (dep_kinds.some(({ kind }) => kind === null)) visit(pkg);
  }
};
visit(packages.find((crate) => crate.name === APP).id);
const crates = [...inside].map((id) => byId.get(id)).filter((crate) => crate.source);

/** The licence texts that come with a crate. If we may choose, the shortest road is MIT. */
function textsOf({ name, manifest_path, license, license_file }) {
  const folder = dirname(manifest_path);
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^(licen[cs]e|copying|unlicense|notice)/i.test(entry.name))
    .map((entry) => entry.name);
  if (license_file && !files.includes(license_file)) files.push(license_file);
  const mit = files.filter((file) => /mit/i.test(file));
  const chosen = /\bOR\b|\//.test(license ?? '') && mit.length > 0 ? mit : files;
  return chosen.map((file) => {
    const text = readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n').trim();
    if (!text) throw new Error(`the licence of ${name} is empty`);
    return text;
  });
}

const shared = new Map();
const silent = [];
for (const crate of crates.sort((a, b) => a.name.localeCompare(b.name))) {
  const texts = textsOf(crate);
  if (texts.length === 0) silent.push(crate);
  for (const text of texts) {
    // Texts that only differ in how their lines are broken are the same.
    const key = text.replace(/\s+/g, ' ').toLowerCase();
    if (!shared.has(key)) shared.set(key, { text, users: [] });
    shared.get(key).users.push(`${crate.name} ${crate.version}`);
  }
}

/** Addresses are for bug reports, not for lists like this one. */
const makersOf = (authors) =>
  authors.map((author) => author.replace(/\s*<.*>/, '')).join(', ') || 'Its contributors';

const RULE = '-'.repeat(76);
const parts = [...shared.values()]
  .sort((a, b) => b.users.length - a.users.length)
  .map(({ text, users }) => `${RULE}\n${users.join(', ')}\n\n${text}`);
const unnamed = silent.map(
  ({ name, version, license, authors, repository }) =>
    `- ${name} ${version}: ${license}. ${makersOf(authors)}. ${repository ?? ''}`,
);
writeFileSync(
  'dist/licences.txt',
  `The window of the desktop app is made with Tauri (https://tauri.app). That stands on ${crates.length - 1}
other crates, and on the standard library of Rust (https://www.rust-lang.org), which its
contributors offer under the MIT License or the Apache License 2.0. On Windows the app also
contains the loader of Microsoft Edge WebView2, Copyright (C) Microsoft Corporation.

Thanks to everybody who wrote them. Here are their terms. The source code of every crate is
at https://crates.io.

These name their licence, but do not come with its text:

${unnamed.join('\n')}

${parts.join('\n\n')}
`,
);
console.log(`dist/licences.txt: ${crates.length} crates, ${shared.size} different texts`);
