// Compiles the simulation core to WebAssembly and puts it where Vite finds it.
// Cargo does nothing when the Rust code has not changed, so this is cheap to run.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';

const target = 'wasm32-unknown-unknown';
const built = `target/${target}/release/automatonic_sim_wasm.wasm`;
const wanted = 'src/sim/sim.wasm';

try {
  const args = ['build', '--release', '-p', 'automatonic-sim-wasm', '--target', target];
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
