// Builds the next Loop Shot level off the main thread, so the cannons
// never stutter while it's being worked out.

import { makeLevel } from './levels.js';

self.onmessage = (e) => {
  self.postMessage(makeLevel(e.data.n));
};
