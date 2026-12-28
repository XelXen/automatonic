// Plays the finished game like people would, one with a mouse, one with a phone, and one as
// a guest in somebody else's page. Complains when something does not react (40 seconds):
//
//   npm run smoke
//
// They play at the same time. To look closer at one of them, run it alone after a build:
// node scripts/smoke/phone.mjs
import { spawn } from 'node:child_process';

const players = ['mouse', 'phone', 'guest'].map(
  (name) =>
    new Promise((done) => {
      const script = [`scripts/smoke/${name}.mjs`];
      spawn(process.execPath, script, { stdio: 'inherit' }).on('exit', done);
    }),
);
const codes = await Promise.all(players);
const fine = codes.every((code) => code === 0);
console.log(fine ? 'all fine' : 'something is broken');
process.exitCode = fine ? 0 : 1;
