// What the scripts that build something have to know about cargo.
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

/** Where it puts what it builds. Some people let all their projects share one folder. */
export function targetFolder() {
  const about = execFileSync('cargo', ['metadata', '--format-version=1', '--no-deps'], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  });
  return JSON.parse(about).target_directory;
}

/**
 * Rust notes down where its library lies, for error messages. Whoever plays the game need not
 * learn the name of whoever built it. Cargo adds this to the flags in .cargo/config.toml.
 */
export function discreet(triple) {
  const flags = [`--remap-path-prefix=${homedir()}=~`];
  return ['--config', `target.${triple}.rustflags=${JSON.stringify(flags)}`];
}
