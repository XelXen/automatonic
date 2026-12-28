// Compiles the simulation core to WebAssembly and puts it where Vite finds it.
// Cargo does nothing when the Rust code has not changed, so this is cheap to run.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { discreet, targetFolder } from './cargo.mjs';

const target = 'wasm32-unknown-unknown';
const wanted = 'src/sim/sim.wasm';

try {
  const args = ['build', '--release', '-p', 'automatonic-sim-wasm', '--target', target];
  execFileSync('cargo', [...args, ...discreet(target)], { stdio: 'inherit' });
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error('Automatonic needs Rust to build its simulation core: https://rustup.rs');
  }
  process.exit(1);
}
const built = `${targetFolder()}/${target}/release/automatonic_sim_wasm.wasm`;
if (!existsSync(wanted) || !readFileSync(built).equals(readFileSync(wanted))) {
  copyFileSync(built, wanted);
  console.log(`updated ${wanted}`);
}
