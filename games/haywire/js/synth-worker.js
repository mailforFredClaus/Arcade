// Haywire: works the sounds out (synth.js) off to one side, so that the game
// never waits for them.

import { SOUNDS, make, echo, air, tune } from './synth.js';

self.onmessage = (e) => {
  const rate = e.data.rate, send = (name, list, r = rate) => self.postMessage({ name, list, rate: r }, list.map((d) => d.buffer));
  // One of everything first, then the other variations, and the long things last.
  for (const n of Object.keys(SOUNDS)) send(n, [make(n, 0, rate)]);
  for (const k of ['in', 'out']) { send('echo:' + k, echo(k, rate)); send('air:' + k, air(k, 22050), 22050); }
  for (const n of Object.keys(SOUNDS)) for (let k = 1; k < SOUNDS[n][2]; k++) send(n, [make(n, k, rate)]);
  const g = tune(24000);
  let r;
  while (!(r = g.next()).done);
  send('tune', r.value, 24000);
  self.close();
};
