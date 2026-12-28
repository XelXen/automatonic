/// <reference lib="webworker" />
/**
 * Runs the simulation off the main thread. It never works ahead by itself: the page
 * asks for one step at a time and hands back the previous buffer, which paces the
 * worker and keeps memory flat.
 */
import { Core } from './core';
import type { Request, Response } from './protocol';
import { pack } from './snapshot';

declare const self: DedicatedWorkerGlobalScope;

const SPECIES_EVERY_MS = 400;

let core: Core;
let watching = 0;
let speciesSent = 0;

function post(message: Response, transfer: Transferable[] = []) {
  self.postMessage(message, transfer);
}

function step({ world, ticks, budget, spare }: Extract<Request, { type: 'step' }>) {
  const start = performance.now();
  // Large batches run in slices so that a crowded world slows down gracefully
  // instead of freezing the picture.
  const slice = Math.max(1, Math.ceil(ticks / 16));
  let done = 0;
  while (done < ticks) {
    const n = Math.min(slice, ticks - done);
    core.tick(n);
    done += n;
    if (performance.now() - start > budget) break;
  }
  const packed = pack(core.publish(), spare);
  const now = performance.now();
  const due = now - speciesSent > SPECIES_EVERY_MS;
  if (due) speciesSent = now;
  const frame: Response = {
    type: 'frame',
    world,
    packed,
    ticks: done,
    spent: now - start,
    ...(due && { species: core.species() }),
    ...(watching && { watched: core.inspect(watching) }),
  };
  post(frame, [packed.buffer]);
}

function handle(request: Request) {
  switch (request.type) {
    case 'create':
      core.create(request.seed, request.levels, request.empty);
      speciesSent = 0;
      return;
    case 'load': {
      const ok = core.load(request.data);
      speciesSent = 0;
      return post({
        type: 'reply',
        reply: request.reply,
        value: { ok, levels: core.levels() },
      });
    }
    case 'level':
      return core.setLevel(request.ink, request.level);
    case 'step':
      return step(request);
    case 'skip':
      return core.tick(request.ticks);
    case 'watch':
      watching = request.id;
      return;
    case 'strike':
      return core.strike(request.x, request.y, request.radius);
    case 'bloom':
      return core.bloom(request.x, request.y, request.radius, request.count);
    case 'stir':
      return core.stir(request.x, request.y, request.dx, request.dy, request.radius);
    case 'release': {
      const value = core.release(request.genome, request.x, request.y, request.count);
      return post({ type: 'reply', reply: request.reply, value });
    }
    case 'specimen':
      return post({
        type: 'reply',
        reply: request.reply,
        value: core.specimen(request.species),
      });
    case 'save': {
      const value = core.save();
      return post({ type: 'reply', reply: request.reply, value }, [value.buffer]);
    }
  }
}

self.onmessage = (event: MessageEvent<Request>) => {
  try {
    handle(event.data);
  } catch (error) {
    post({ type: 'crashed', message: String(error) });
  }
};

Core.load().then(
  (loaded) => {
    core = loaded;
    post({ type: 'ready' });
  },
  (error) => post({ type: 'crashed', message: String(error) }),
);
