// Works out Hints in the background, so the game never stutters.
import { makeLevel } from './levels.js';
import { unpack } from './engine.js';
import { Quick, findWay } from './quick.js';

onmessage = ({ data: { n, st } }) => {
  const level = makeLevel(n), done = {}, way = findWay(Quick.from(unpack(level, st), level), level, done);
  postMessage({ way, sure: !!done.sure });
};
