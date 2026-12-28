// Compiles the simulation core to WebAssembly and puts it where Vite finds it.
// Cargo does nothing when the Rust code has not changed, so this is cheap to run.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const target = 'wasm32-unknown-unknown';
const built = `target/${target}/release/automatonic_sim_wasm.wasm`;
const wanted = 'src/sim/sim.wasm';
// Rust notes down where its library lies, for error messages. Whoever plays the game need
// not learn the name of whoever built it. Cargo adds this to the flags in .cargo/config.toml.
const discreet = [`--remap-path-prefix=${homedir()}=~`];

try {
  const flags = ['--config', `target.${target}.rustflags=${JSON.stringify(discreet)}`];
  const args = ['build', '--release', '-p', 'automatonic-sim-wasm', '--target', target, ...flags];
  execFileSync('cargo', args, { stdio: 'inherit' });
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error('Automatonic needs Rust to build its simulation core: https://rustup.rs');
  }
  process.exit(1);
}
if (!existsSync(wanted) || !readFileSync(built).equals(readFileSync(wanted))) {
  copyFileSync(built, wanted);
  console.log(`updated ${wanted}`);
}
