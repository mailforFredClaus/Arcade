// Loop Shot: what's in each level's picture.
//
// A scene is a background (see BACK in paint.browser.js) with things laid
// over it: emoji artwork ('f:' Microsoft's Fluent Emoji, MIT licence; 'n:'
// Google's Noto Emoji, Apache 2.0), and plain shapes. Sizes and places are
// in blocks. A scene on 'open' stands alone, with bare floor round it.
// Most pictures do: they have a shape, with a few loose bits round them.
// max: the most colours it may end up with. skip: colours it may not use.

const W = 1, K = 2, R = 3, O = 4, Y = 5, G = 6, DG = 7, T = 8, S = 9, B = 10, I = 11, P = 12, L = 13, N = 14, M = 15, BR = 16, PE = 17, GY = 18, MR = 19, C = 20;

const e = (name, x, y, s, o) => ({ e: name, x, y, s, ...o });
// (A little disc is nudged to where it comes out round.)
const disc = (x, y, r, c) => (r < 2.75 ? { t: 'disc', x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5, r: 2.5, c } : r < 3.4 ? { t: 'disc', x: Math.round(x), y: Math.round(y), r: 3, c } : { t: 'disc', x, y, r, c });
const ell = (x, y, rx, ry, c) => ({ t: 'ell', x, y, rx, ry, c });
const rect = (x, y, w, h, c) => ({ t: 'rect', x, y, w, h, c });
const poly = (c, ...p) => ({ t: 'poly', c, p });
const line = (c, lw, ...p) => ({ t: 'line', c, lw, p });
const cloud = (x, y, r, c = W) => ({ t: 'cloud', x, y, r, c });
const hill = (y, amp, f, c, ph = 0, amp2 = 0) => ({ t: 'hill', y, amp, f, c, ph, amp2 });
const peak = (x, y, w, h, c) => ({ t: 'peak', x, y, w, h, c });
const star = (c, mid, ...at) => at.map(([x, y]) => ({ t: 'star', x, y, c, mid }));
const dot = (c, ...at) => at.map(([x, y, s]) => ({ t: 'dot', x, y, c, s }));

// Loose little things, drawn block by block (they stay this size however big the picture).
const LITTLE = {
  heart: ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], leaf: ['..xx', '.xxx', 'xxx.', 'xx..'], drop: ['.x.', '.x.', 'xxx', 'xxx', '.x.'],
  bubble: ['.xx.', 'x..x', 'x..x', '.xx.'], bit: ['xx', 'xx'], pip: ['x', 'x'], note: ['..xx', '..x.', '..x.', 'xxx.', 'xxx.'], flake: ['x.x', '.x.', 'x.x'],
  puff: ['.xxx.', 'xxxxx', 'xxxxx'], ray: ['x..', '.x.', '..x'], bat: ['x...x', 'xx.xx', 'xxxxx', '.x.x.'], fish: ['.xx.x', 'xxxxx', '.xx.x'],
};
const bits = (kind, c, ...at) => at.map(([x, y]) => ({ t: 'bits', rows: LITTLE[kind], c, x, y }));

const list = [];
const add = (name, w, h, back, items, o = {}) => list.push({ name, w, h, back, items: items.flat(2), ...o });

// ---- the first few: small, bright and simple ----------------------------------------
add('Heart', 11, 10, ['open'], [e('f:red-heart', 5.5, 5, 11.5), dot(W, [3, 2], [2, 3])], { max: 2 });
add('Watermelon', 13, 12, ['open'], [e('f:watermelon', 6.5, 6, 13.5)], { max: 4 });
add('Chick', 15, 15, ['open'], [ell(7.5, 13.4, 7, 1.5, G), e('f:front-facing-baby-chick', 7.5, 6.8, 13)], { max: 4 });
add('Toadstool', 14, 14, ['open'], [e('n:mushroom', 7, 7, 15)], { max: 4 });
add('Sailing boat', 17, 17, ['open'], [disc(14.5, 2.5, 2, Y), e('f:sailboat', 8, 7.5, 14), ell(8.5, 15, 8, 1.6, B), ell(4, 14.2, 2, 0.9, S), ell(12, 14.2, 2, 0.9, S)], { max: 5 });
add('Fox', 17, 17, ['open'], [e('n:fox', 8.5, 8.4, 17)], { max: 5 });

// ---- on their own, on the open floor ---------------------------------------------------
add('Penguin', 17, 20, ['open'], [ell(8.5, 18.3, 8, 1.7, S), e('f:penguin', 8.5, 9, 18)], { max: 5 });
add('Strawberry', 23, 23, ['open'], [e('n:strawberry', 11.5, 12, 22), star(W, Y, [3, 4], [20, 20], [3, 19]), bits('heart', N, [18, 2])], { max: 6 });
add('Rocket', 21, 23, ['open'], [e('f:rocket', 11.5, 11, 21), e('f:star', 3, 4, 5), e('f:star', 18, 20, 5)], { max: 7 });
add('Rooster', 24, 24, ['open'], [ell(12, 22.4, 10, 1.6, G), e('n:rooster', 12, 11, 22, { map: { 16: 3 } }), bits('bit', Y, [1, 17], [21, 19]), bits('note', K, [19, 1])], { max: 8 });
add('Ice creams', 22, 21, ['open'], [e('n:soft-ice-cream', 6, 10, 19, { map: { 20: 14 } }), e('n:ice-cream', 16, 11, 17, { map: { 20: 8, 18: 9 } }), dot(R, [16, 2, 2])], { max: 7 });
add('Unicorn', 25, 24, ['open'], [e('n:unicorn', 12.5, 12, 23), line(Y, 1.5, [5.4, 0.6], [8.4, 5]), star(Y, W, [3, 4], [2, 15], [22, 19]), bits('heart', N, [1, 7])], { max: 9 });
add('Castle', 24, 24, ['open'], [e('n:castle', 12, 12, 25)], { max: 7 });
add('Parrot', 22, 25, ['open'], [e('f:parrot', 11, 11, 21), line(BR, 1.8, [1, 21.5], [21, 21.5]), bits('leaf', G, [17, 17], [1, 17]), bits('leaf', DG, [19, 23], [3, 23]), star(Y, W, [3, 5])], { max: 8 });
add('Dragon', 24, 24, ['open'], [e('n:dragon-face', 12, 12, 25)], { max: 8 });
add('Butterfly', 25, 23, ['open'], [e('n:butterfly', 12.5, 11.5, 26)], { max: 6 });
add('Carousel horse', 24, 26, ['open'], [e('n:carousel-horse', 12, 13, 27), star(Y, W, [3, 5], [21, 21])], { max: 8 });
add('Hourglass', 20, 25, ['open'], [e('n:hourglass-not-done', 10, 12.5, 26)], { max: 6 });
add('Balloons', 23, 25, ['open'], [e('n:balloon', 7, 9, 17), e('f:balloon', 16, 12, 18, { map: { 3: 5, 15: 4, 19: 4 } }), e('n:red-heart', 6, 20.5, 8, { map: { 3: 14 } })], { max: 7 });
add('T. rex', 26, 26, ['open'], [ell(13, 24, 12, 1.7, BR), e('n:t-rex', 13, 11.8, 26), bits('leaf', DG, [1, 18], [22, 18]), disc(14, 2.6, 2.4, O)], { max: 7 });
add('Lollipop', 20, 24, ['open'], [e('n:lollipop', 10, 12, 25)], { max: 6 });
add('Crown', 25, 22, ['open'], [e('n:crown', 12.5, 11, 23), star(W, Y, [3, 3], [21, 3]), bits('bit', S, [1, 17], [22, 17])], { max: 7 });
add('Steam train', 25, 24, ['open'], [e('n:locomotive', 12.5, 13, 25), cloud(3, 3, 1.6)], { max: 7 });
add('Peacock', 25, 25, ['open'], [e('n:peacock', 12.5, 12.5, 27), star(Y, O, [3, 3], [21, 4])], { max: 8 });
add('Scooter', 25, 23, ['open'], [e('n:motor-scooter', 12.5, 10.5, 25), rect(0, 20, 25, 2, GY), ...[1, 7, 13, 19].map((x) => rect(x, 21, 4, 1, W)), bits('heart', N, [19, 2]), bits('puff', W, [0, 9])], { max: 8 });
add('Christmas tree', 22, 26, ['open'], [e('n:christmas-tree', 11, 12, 26), ell(11, 24.5, 9, 1.5, W)], { max: 8 });
add('Ship', 26, 24, ['open'], [e('n:passenger-ship', 13, 11, 26), rect(0, 20, 26, 4, B), ...[0, 6, 12, 18, 24].map((x) => ell(x + 1, 20, 2, 1, S)), bits('puff', GY, [2, 3]), bits('fish', O, [6, 21], [18, 21])], { max: 8 });
add('Guitar', 24, 26, ['open'], [e('n:guitar', 12, 13, 27)], { max: 7 });
add('Robot', 24, 26, ['open'], [e('n:robot', 12, 13.5, 24, { map: { 18: 9 } }), bits('ray', Y, [3, 1]), star(Y, O, [21, 4]), bits('bit', M, [6, 25], [16, 25])], { max: 7 });
add('Snail', 26, 21, ['open'], [e('n:snail', 13, 10, 25), rect(0, 18, 26, 3, G), ...[2, 8, 15, 21].map((x) => rect(x, 17, 1, 2, DG))], { max: 7 });

// ---- creatures at home --------------------------------------------------------------------
add('Tropical fish', 22, 22, ['fade', [S, B, I]], [hill(19, 1, 0.5, PE), e('n:tropical-fish', 11, 10, 19), bits('bubble', W, [1, 2]), bits('bit', S, [18, 2], [2, 15]), bits('leaf', G, [17, 16])], { max: 9 });
add('Owl at night', 20, 23, ['bands', [I, B, P], { at: [0.35, 0.7, 1] }], [disc(16, 4, 3, C), star(Y, W, [3, 3], [9, 2], [2, 10], [17, 11]), line(BR, 2, [0, 20.5], [20, 20.5]), e('f:owl', 10, 12, 18)], { max: 8 });
add('Tiger', 22, 23, ['fade', [T, G, DG]], [e('n:tiger-face', 11, 11.5, 22)], { max: 9 });
add('Frog pond', 25, 24, ['open'], [ell(12.5, 20, 12, 3.4, DG), ell(12.5, 19.6, 9, 2.2, T), e('n:frog', 12.5, 10, 20), e('f:lotus', 21, 19, 7), bits('drop', S, [2, 3], [21, 2])], { max: 8 });
add('Penguin chick', 20, 22, ['bands', [I, P, N], { at: [0.3, 0.6, 1] }], [peak(3, 19, 11, 11, S), peak(18, 19, 12, 13, S), hill(17.5, 1.2, 0.4, W), e('n:penguin', 10, 11, 19)], { max: 8 });
add('Panda', 25, 25, ['open'], [{ ...ell(3, 12, 1.4, 12, G) }, { ...ell(22, 12, 1.4, 12, G) }, ...[3, 9, 15, 21].flatMap((y) => [rect(1.6, y, 3, 1, DG), rect(20.6, y, 3, 1, DG)]), e('f:panda', 12.5, 12.5, 20), bits('leaf', G, [5, 1], [17, 20]), bits('leaf', T, [16, 0], [5, 21])], { max: 7 });
add('Whale', 25, 24, ['open'], [e('n:spouting-whale', 12.5, 11, 23, { map: { 18: 10 } }), ell(5, 21.5, 5.2, 1.8, I), ell(13, 22, 5.4, 1.8, T), ell(20.5, 21.5, 4.4, 1.8, I), bits('fish', O, [1, 3]), bits('drop', S, [21, 2])], { max: 7 });
add('Octopus', 25, 25, ['open'], [e('f:octopus', 12.5, 13, 23), bits('bubble', S, [1, 3], [20, 2]), bits('bit', S, [4, 1], [23, 8], [1, 9]), bits('fish', Y, [0, 20], [20, 22])], { max: 7 });
add('Lion', 23, 23, ['fade', [R, M, P, I]], [e('n:lion', 11.5, 11.5, 22)], { max: 8 });
add('Flamingo', 21, 25, ['fade', [C, PE, S]], [disc(5, 6, 3, O), e('f:flamingo', 11, 13, 22), rect(0, 22, 21, 3, T)], { max: 9 });
add('Turtle', 26, 23, ['open'], [disc(21.5, 4, 2.8, Y), ell(13, 20.4, 12, 1.9, C), e('n:turtle', 12.5, 11.5, 23), bits('leaf', G, [1, 3])], { max: 8 });
add('Bee', 25, 24, ['open'], [e('n:honeybee', 12.5, 11, 22, { map: { 18: 9 } }), disc(3, 20.5, 2.6, N), disc(21.5, 20.5, 2.6, M), dot(Y, [2, 20, 2], [21, 20, 2]), bits('pip', G, [3, 23], [21, 23]), bits('bit', Y, [2, 3], [21, 2])], { max: 8 });
add('Ladybird', 25, 24, ['open'], [{ ...ell(12.5, 13.5, 12.2, 8.6, G), a: -0.5 }, line(DG, 1.3, [3, 21], [22, 6]), line(DG, 1, [8, 17], [6, 10]), line(DG, 1, [15, 12], [20, 17]), e('n:lady-beetle', 12, 11, 17), bits('drop', S, [1, 2])], { max: 7 });
add('Koala', 25, 24, ['open'], [{ ...ell(4, 4, 4.4, 1.9, G), a: 0.7 }, { ...ell(21, 4, 4.4, 1.9, DG), a: -0.7 }, { ...ell(3.5, 20, 4.2, 1.8, DG), a: -0.7 }, { ...ell(21.5, 20, 4.2, 1.8, G), a: 0.7 }, e('n:koala', 12.5, 12, 22)], { max: 8 });
add('Pig', 24, 24, ['open'], [e('n:pig-face', 12, 11.5, 22), bits('heart', R, [0, 1], [19, 1]), { ...ell(12, 22, 9, 1.8, BR) }, bits('bit', BR, [1, 18], [21, 19])], { max: 7 });
add('Hedgehog', 26, 23, ['open'], [ell(13, 20.6, 12.4, 1.8, G), e('n:hedgehog', 12, 11.5, 22), e('f:red-apple', 22, 4, 7), e('f:maple-leaf', 3.5, 4, 7), bits('bit', O, [23, 14])], { max: 8 });
add('Shark', 26, 24, ['open'], [e('n:shark', 13, 11, 25), ell(5, 21.8, 5.4, 1.7, B), ell(14, 22.2, 5.6, 1.7, S), ell(22, 21.8, 4.4, 1.7, B), bits('fish', O, [0, 2], [20, 3]), bits('bubble', S, [1, 9])], { max: 7 });
add('Crab', 26, 23, ['open'], [ell(13, 20.5, 12.6, 2.2, C), ell(13, 21.4, 9, 1.4, PE), e('n:crab', 13, 10.5, 24), e('f:spiral-shell', 23, 19, 6), star(O, Y, [3, 19])], { max: 8 });
add('Dolphin', 26, 25, ['open'], [e('n:dolphin', 13, 11, 23), ell(5, 21.8, 5.2, 2, B), ell(13, 22.4, 5.6, 2, I), ell(21, 21.8, 5, 2, B), ell(13, 21, 3, 1, W), bits('drop', S, [2, 14], [22, 14]), disc(3.4, 3.4, 2.8, O), bits('fish', Y, [20, 10])], { max: 8 });
add('Snake', 25, 25, ['open'], [ell(12.5, 21.8, 11.8, 2.4, PE), e('f:snake', 12.5, 11.5, 23), e('n:cactus', 3, 18, 8), disc(3.6, 4, 2.8, O), bits('bit', BR, [17, 23], [8, 23]), star(M, Y, [22, 13])], { max: 8 });
add('Monkey', 25, 24, ['open'], [e('n:banana', 4.4, 5.4, 10, { map: { 17: 5, 20: 5, 4: 5 } }), e('n:banana', 21, 19, 10, { flip: true, map: { 17: 5, 20: 5, 4: 5 } }), e('n:monkey-face', 12.5, 12, 21, { map: { 17: 20 } }), bits('leaf', G, [20, 1], [1, 19]), bits('leaf', DG, [17, 0])], { max: 8 });
add('Rabbit', 24, 26, ['open'], [e('f:rabbit-face', 12, 12, 23, { map: { 18: 1 } }), e('n:carrot', 3.6, 21.5, 8), e('n:carrot', 20.4, 21.5, 8, { flip: true }), bits('heart', M, [0, 2], [19, 2])], { max: 7 });
add('Dinosaur', 27, 25, ['open'], [ell(13, 22.6, 12.6, 1.9, DG), e('n:sauropod', 13, 12, 25), e('n:palm-tree', 23, 14, 9), bits('puff', W, [19, 2], [1, 11])], { max: 8 });
add('Bat', 27, 25, ['open'], [disc(13.5, 12, 10.6, Y), disc(10, 8, 2.1, C), disc(17.5, 17.5, 2.4, C), e('n:bat', 13.5, 11, 27), star(W, S, [3, 3], [23, 3]), bits('bat', P, [1, 20], [21, 20])], { max: 8 });
add('Llama', 25, 26, ['open'], [ell(12, 24, 11.4, 1.7, PE), e('f:llama', 12, 12, 23, { map: { 18: 20 } }), e('n:cactus', 21.4, 18, 9), disc(20.5, 4, 2.7, O), rect(8, 11, 7, 5, M), rect(8, 12.4, 7, 1.3, T), bits('bit', M, [4, 20])], { max: 9 });
add('Cow', 25, 24, ['open'], [e('n:cow-face', 12.5, 11, 22), ell(12.5, 22, 11, 1.7, G), disc(2.5, 19.5, 2.5, N), disc(22.5, 19.5, 2.5, N), dot(Y, [2, 19, 2], [22, 19, 2]), bits('bit', DG, [6, 22], [17, 22])], { max: 8 });
add('Jellyfish', 22, 25, ['fade', [B, I, K]], [e('n:jellyfish', 11, 12, 23), bits('bubble', T, [1, 2], [17, 19]), dot(T, [19, 4], [3, 17], [2, 22])], { max: 8 });
add('Hatching chick', 25, 24, ['open'], [ell(12.5, 21.6, 11.4, 2.1, G), ell(12.5, 22.6, 8, 1.2, DG), e('n:hatching-chick', 12.5, 11, 21), star(N, Y, [3, 17], [22, 17], [4, 4]), bits('heart', R, [19, 2])], { max: 8 });
add('Snowman', 26, 26, ['open'], [peak(3.5, 23.5, 7, 9, DG), peak(3.5, 18, 5, 7, G), peak(22.5, 23.5, 7, 11, DG), peak(22.5, 16.5, 5, 7, G), ell(13, 24, 12.8, 1.9, S), e('n:snowman', 13, 12, 24), bits('flake', S, [2, 3], [20, 1], [6, 8])], { max: 9 });

// ---- good things to eat ---------------------------------------------------------------------
add('Doughnut', 24, 24, ['open'], [e('n:doughnut', 12, 12, 21), bits('heart', M, [0, 0], [19, 18]), star(Y, W, [21, 3], [3, 20]), bits('bit', S, [1, 9], [21, 9])], { max: 7 });
add('Burger', 23, 22, ['fade', [S, T, G]], [e('n:hamburger', 11.5, 11, 22)], { max: 9 });
add('Pizza', 25, 25, ['open'], [e('n:pizza', 12.5, 12.5, 23, { map: { 17: 5 } }), bits('leaf', G, [1, 3], [19, 20]), bits('bit', DG, [2, 18], [21, 12]), star(R, O, [20, 3])], { max: 8 });
add('Cupcake', 24, 25, ['open'], [e('n:cupcake', 12, 13, 23), star(Y, W, [3, 4], [20, 4]), bits('heart', R, [0, 18], [19, 18]), bits('bit', T, [1, 11], [21, 11])], { max: 8 });
add('Pineapple', 22, 26, ['open'], [ell(11, 24, 10, 1.7, C), e('n:pineapple', 11, 12, 25), bits('drop', S, [1, 4], [18, 4]), star(N, Y, [2, 20], [19, 20])], { max: 8 });
add('Birthday cake', 25, 26, ['open'], [e('n:birthday-cake', 12.5, 13.5, 24), star(Y, W, [3, 4], [21, 4]), bits('bit', M, [1, 10], [22, 10]), bits('ray', S, [6, 1], [17, 0]), bits('bit', G, [8, 4], [15, 2])], { max: 9 });
add('Cherries', 21, 22, ['fade', [N, Y, S]], [e('n:cherries', 10.5, 11, 20)], { max: 8 });
add('Sushi', 26, 23, ['open'], [line(BR, 1.3, [2, 2], [24, 6]), line(BR, 1.3, [2, 5], [24, 8]), e('f:sushi', 13, 13, 25), bits('leaf', G, [0, 17], [21, 18]), star(N, Y, [21, 2])], { max: 8 });
add('Avocado', 23, 25, ['open'], [e('n:avocado', 11.5, 12.5, 24), bits('heart', R, [0, 1], [18, 18]), star(Y, W, [20, 4], [3, 21])], { max: 7 });
add('Lemonade', 22, 24, ['fade', [L, O, Y, G]], [e('n:tropical-drink', 11, 12, 23)], { max: 9 });
add('Bubble tea', 24, 26, ['open'], [e('n:bubble-tea', 12, 13, 25), bits('heart', M, [1, 3], [18, 17]), star(T, W, [20, 7], [3, 19]), bits('bit', K, [1, 12], [21, 13])], { max: 8 });
add('Grapes', 24, 25, ['open'], [e('n:grapes', 12, 12.5, 24, { map: { 2: 11 } }), bits('leaf', G, [1, 2], [2, 19]), bits('leaf', DG, [19, 1]), star(Y, O, [20, 20])], { max: 7 });
add('Popcorn', 21, 24, ['fade', [P, B, T]], [e('n:popcorn', 10.5, 12, 22)], { max: 8 });
add('Taco', 26, 23, ['open'], [e('n:taco', 13, 10.5, 25), e('n:hot-pepper', 4, 19, 8), e('n:hot-pepper', 21.5, 19, 8, { flip: true }), bits('bit', G, [11, 20], [14, 21]), star(Y, W, [22, 3])], { max: 8 });
add('Fried egg', 25, 24, ['open'], [e('n:cooking', 12.5, 12, 25), bits('drop', O, [1, 1], [21, 1]), star(W, Y, [3, 20])], { max: 7 });
add('Carrot', 27, 25, ['open'], [ell(13.5, 23, 12.8, 1.8, BR), e('n:carrot', 10.5, 10.5, 21), e('f:rabbit-face', 19.5, 16, 14, { map: { 18: 1 } }), bits('drop', S, [1, 2], [6, 0]), star(N, W, [24, 5]), bits('leaf', G, [1, 18])], { max: 9 });
add('Pancakes', 23, 21, ['fade', [B, S, N]], [e('n:pancakes', 11.5, 10.5, 22)], { max: 9 });
add('Pretzel', 25, 23, ['open'], [e('n:pretzel', 12.5, 11.5, 24), star(W, S, [3, 3], [21, 3], [3, 20], [21, 20]), dot(W, [8, 5, 2], [15, 5, 2], [12, 9, 2], [6, 12, 2], [17, 12, 2])], { max: 6 });

// ---- places --------------------------------------------------------------------------------
add('Desert island', 26, 25, ['open'], [disc(4, 5, 3, Y), ell(13, 21.6, 12.8, 2.8, B), ell(13, 21, 10, 1.7, S), e('n:desert-island', 13, 12, 22), bits('puff', W, [20, 3]), bits('fish', O, [2, 21], [19, 21])], { max: 9 });
add('Volcano', 26, 26, ['open'], [e('n:volcano', 13, 13.5, 26), rect(1, 24, 24, 2, K), bits('puff', GY, [2, 2], [19, 1]), bits('bit', R, [3, 9], [21, 9], [6, 6]), bits('bit', O, [18, 6], [1, 14])], { max: 8 });
add('Mount Fuji', 25, 23, ['rays', [R, O, Y], { n: 15, cy: 0.35 }], [disc(12.5, 7, 4.5, W), peak(12.5, 20, 28, 15, I), poly(W, [12.5, 5], [16.2, 9], [14.5, 10], [12.5, 8.6], [10.5, 10], [8.8, 9]), rect(0, 19, 25, 4, B), dot(S, [3, 20, 2], [9, 21, 2], [16, 20, 2], [21, 21, 2])], { max: 7 });
add('Windmill hill', 24, 25, ['bands', [P, N, O], { at: [0.25, 0.5, 1] }], [disc(3.5, 12, 3, Y), hill(17, 1.6, 0.25, G), hill(21, 1, 0.4, DG, 2), poly(C, [9.5, 21], [10.8, 9], [14.2, 9], [15.5, 21]), poly(R, [10, 9.4], [12.5, 6], [15, 9.4]), line(BR, 1.3, [5.5, 2.5], [19.5, 15.5]), line(BR, 1.3, [19.5, 2.5], [5.5, 15.5]), rect(11.5, 17, 2, 4, BR), dot(Y, [3, 21], [6, 23], [18, 22], [21, 20], [20, 24])], { max: 9 });
add('Sunflowers', 25, 26, ['open'], [hill(23, 0.7, 0.4, DG), e('n:sunflower', 8, 11, 19), e('n:sunflower', 18.5, 16, 15, { flip: true }), bits('leaf', G, [1, 18], [21, 6]), e('n:honeybee', 20, 3.5, 7)], { max: 8 });
add('City at night', 26, 25, ['fade', [I, P, M, O]], [disc(21, 4, 3.2, C), rect(0, 10, 5, 15, B), rect(5, 14, 4, 11, T), rect(9, 7, 5, 18, K), rect(14, 12, 4, 13, B), rect(18, 9, 4, 16, K), rect(22, 15, 4, 10, T), rect(11, 3, 1, 4, K), dot(Y, [2, 12], [4, 12], [2, 15], [4, 18], [2, 21], [6, 16], [7, 19], [10, 9], [12, 9], [10, 12], [12, 15], [10, 18], [12, 21], [15, 14], [16, 17], [15, 21], [19, 11], [20, 14], [19, 18], [20, 21], [23, 17], [24, 20]), rect(0, 23, 26, 2, K), star(Y, W, [4, 4], [16, 3])], { max: 9 });
add('Lighthouse', 26, 27, ['open'], [poly(Y, [13, 6.5], [1, 2], [1, 11]), poly(C, [13, 6.5], [25, 2], [25, 11]), ell(13, 25, 12.8, 1.9, B), ell(5, 24.4, 3, 1, S), ell(21, 24.4, 3, 1, S), poly(GY, [5, 25], [8, 20.5], [18, 20.5], [21, 25]), poly(W, [9.6, 22], [10.8, 8], [15.2, 8], [16.4, 22]), rect(10.2, 11, 5.6, 3, R), rect(9.7, 17, 6.6, 3, R), rect(11, 5, 4, 3, Y), poly(R, [9.8, 5.2], [13, 2], [16.2, 5.2])], { max: 8 });
add('Cottage', 26, 25, ['open'], [disc(22.5, 3, 2.6, Y), ell(13, 22.8, 12.8, 1.9, DG), e('n:house-with-garden', 13, 12.5, 24), bits('puff', W, [2, 2])], { max: 9 });
add('Camping', 26, 25, ['open'], [peak(4.5, 21, 8, 10, DG), peak(4.5, 15, 6, 9, G), peak(22, 21, 7.5, 12, DG), peak(22, 14, 5.5, 8, G), ell(13, 22.4, 12.8, 2, BR), disc(12.5, 4, 2.8, C), e('n:camping', 13, 14, 20), star(Y, W, [8, 3], [17, 4])], { max: 9 });
add('Sunset sea', 25, 24, ['bands', [P, M, O, Y, B, I], { at: [0.16, 0.3, 0.44, 0.56, 0.8, 1] }], [disc(12.5, 12, 6, Y), disc(12.5, 12, 4.4, W), rect(0, 13, 25, 11, B), rect(0, 20, 25, 4, I), rect(8, 14, 9, 1, Y), rect(10, 16, 6, 1, O), rect(9, 18, 7, 1, Y), rect(11, 21, 4, 1, O), poly(K, [1, 17], [8, 17], [7, 19], [2, 19]), poly(R, [5, 8], [5, 16], [9, 16]), rect(4, 8, 1, 9, K)], { max: 9 });
add('Ferris wheel', 26, 27, ['open'], [e('n:ferris-wheel', 13, 13, 27, { map: { 18: 9 } }), rect(3, 25, 20, 2, DG), bits('heart', M, [0, 0]), star(Y, W, [23, 3])], { max: 9 });
add('Snowy peaks', 26, 23, ['bands', [L, N, PE], { at: [0.35, 0.6, 1] }], [disc(5, 5, 2.8, W), peak(8, 21, 18, 14, B), poly(W, [8, 7], [10.8, 11.4], [9, 11], [8, 12.4], [6.6, 11], [5.2, 11.4]), peak(18, 21, 20, 17, I), poly(W, [18, 4], [21.4, 9.8], [19.4, 9], [18, 11], [16.4, 9], [14.6, 9.8]), hill(19.5, 1, 0.35, DG), peak(4, 22, 5, 7, G), peak(11, 23, 5, 7, G), peak(22, 22, 6, 8, G)], { max: 8 });
add('Circus', 25, 24, ['fade', [I, P, N]], [e('n:circus-tent', 12.5, 12, 24), rect(0, 22, 25, 2, G), star(Y, W, [3, 3], [21, 4])], { max: 9 });
add('Beach day', 25, 23, ['fade', [B, S, T, Y]], [disc(21, 4, 2.6, O), e('n:beach-with-umbrella', 12, 12.5, 22)], { max: 9 });
add('Rainbow falls', 26, 22, ['bands', [I, B, S], { at: [0.2, 0.5, 1] }], [...[R, O, Y, G, B, P].map((c, i) => disc(13, 18, 12.4 - i * 1.6, c)), disc(13, 18, 2.8, S), cloud(0.5, 18, 2.2), cloud(17.5, 18, 2.2), rect(0, 20, 26, 2, G)], { max: 9 });
add('Pagoda', 26, 26, ['open'], [ell(13, 24, 12.6, 1.9, GY), e('n:japanese-castle', 13, 12.5, 24), star(N, M, [3, 4], [22, 5], [2, 14], [23, 16], [6, 9]), bits('leaf', G, [0, 20], [22, 20])], { max: 9 });
add('Palm sunset', 24, 25, ['bands', [P, M, O, Y], { at: [0.25, 0.45, 0.65, 1] }], [disc(16, 15, 5.5, C), rect(0, 19, 24, 6, B), rect(12, 20, 8, 1, C), rect(14, 22, 5, 1, Y), ell(6, 24.5, 9, 2.5, K), e('n:palm-tree', 9, 12, 23, { map: { 6: 2, 7: 2, 16: 2, 4: 2, 17: 2, 5: 2, 8: 2 } })], { max: 8 });
add('Haunted house', 24, 24, ['bands', [I, P, O], { at: [0.4, 0.74, 1] }], [disc(18, 5, 3.6, Y), e('n:derelict-house', 11.5, 14, 20, { line: K }), e('f:ghost', 20, 14, 7)], { max: 8 });

// ---- space ---------------------------------------------------------------------------------
add('Moon and stars', 24, 24, ['bands', [I, P, M], { at: [0.33, 0.66, 1] }], [disc(12, 12, 10.4, W), disc(12, 12, 9.4, S), disc(12, 12, 8.6, K), disc(12, 12, 9.4, W), disc(14.8, 10.4, 7.6, S), disc(15, 10.2, 7, K), star(O, Y, [3, 3], [21, 4], [2, 20], [20, 21], [15, 7], [18, 12], [13, 12]), dot(N, [7, 1], [1, 11], [22, 13], [11, 23])], { max: 8 });
add('Ringed planet', 25, 23, ['fade', [K, I, P]], [star(Y, W, [3, 4], [21, 3], [4, 19], [22, 18], [12, 2]), dot(N, [7, 2], [1, 11], [23, 11], [14, 21]), e('n:ringed-planet', 12.5, 11.5, 22)], { max: 9 });
add('Lift-off', 25, 27, ['open'], [star(Y, W, [3, 4], [21, 3], [3, 14], [22, 13]), poly(O, [9, 18], [16, 18], [14.5, 25], [10.5, 25]), e('n:rocket', 12.5, 10.5, 22, { a: -45 }), cloud(2, 25, 2.2), cloud(10, 25.5, 2.4), cloud(17, 25, 2.2), bits('bit', S, [1, 9], [22, 18])], { max: 8 });
add('Flying saucer', 26, 26, ['open'], [poly(C, [9, 11], [17, 11], [22.5, 23], [3.5, 23]), ell(13, 23.6, 12.4, 1.8, G), ell(13, 24.6, 9, 1, DG), e('n:flying-saucer', 13, 8, 21), e('n:cow', 13, 18.5, 8), star(Y, W, [2, 15], [23, 15], [2, 3])], { max: 9 });
add('Astronaut', 26, 26, ['open'], [e('n:astronaut', 13, 13, 25), star(Y, W, [3, 4], [22, 20]), disc(22, 4.5, 3, O), line(PE, 1, [18.5, 6.5], [25, 3]), bits('bit', S, [2, 12], [1, 20])], { max: 9 });
add('Shooting star', 24, 24, ['fade', [I, B, P, M]], [poly(O, [15, 13], [2, 1], [9, 15]), poly(R, [14, 12], [0, 4], [9, 16]), e('n:star', 15, 14.5, 16), star(W, W, [20, 3], [4, 19], [12, 3])], { max: 9 });
add('Alien', 25, 25, ['open'], [e('n:alien', 12.5, 12.5, 24, { map: { 18: 6 } }), star(Y, W, [3, 4], [21, 4], [3, 21]), disc(21.5, 20.5, 2.6, P), bits('bit', T, [1, 12], [22, 12])], { max: 7 });
add('Space invader', 26, 25, ['open'], [e('n:alien-monster', 13, 10, 24), bits('pip', G, [4, 19], [12, 20], [20, 19]), bits('ray', O, [1, 2]), star(Y, W, [22, 2]), poly(T, [9, 25], [9, 23.4], [12, 23.4], [12, 22], [14, 22], [14, 23.4], [17, 23.4], [17, 25])], { max: 7 });
add('Earth', 24, 24, ['fade', [P, K, M]], [star(Y, W, [3, 3], [20, 2], [2, 19], [21, 20]), e('n:globe-showing-europe-africa', 12, 12, 21)], { max: 9 });

// ---- things -------------------------------------------------------------------------------
add('Hot-air balloon', 25, 27, ['open'], [cloud(0.8, 8, 1.4), cloud(17.5, 18, 1.5), disc(12.5, 9.5, 9.2, R), ell(12.5, 9.5, 6.4, 9.2, Y), ell(12.5, 9.5, 3.8, 9.2, S), ell(12.5, 9.5, 1.6, 9.2, W), poly(O, [7.6, 16], [17.4, 16], [14.5, 19.4], [10.5, 19.4]), rect(10, 22, 5, 4, BR), rect(10, 22, 5, 1, PE), rect(10, 19, 1, 3, K), rect(14, 19, 1, 3, K)], { max: 8 });
add('Pirate flag', 26, 26, ['open'], [rect(1, 0, 2, 26, BR), disc(2, 1.5, 1.7, Y), poly(K, [3, 3], [9, 2], [15, 4], [21, 3], [25.5, 4], [24, 11], [25.5, 18], [20, 17], [14, 19], [8, 17], [3, 18]), poly(R, [3, 15.6], [8, 14.6], [14, 16.6], [20, 14.6], [25, 15.6], [25.5, 18], [20, 17], [14, 19], [8, 17], [3, 18]), e('n:skull-and-crossbones', 14, 9.5, 13, { only: [1, 2, 18] }), bits('bit', GY, [7, 22], [14, 23]), star(Y, O, [21, 22])], { max: 7 });
add('Teddy bear', 25, 25, ['open'], [e('n:teddy-bear', 12.5, 12.5, 24), bits('heart', R, [0, 1], [20, 1]), bits('heart', N, [0, 18]), star(Y, W, [22, 19])], { max: 7 });
add('Present', 22, 22, ['fade', [Y, G, T]], [e('n:wrapped-gift', 11, 11, 21)], { max: 8 });
add('Game pad', 26, 23, ['open'], [e('f:video-game', 13, 12, 25, { map: { 11: 12 } }), star(Y, W, [3, 3], [22, 3]), bits('bit', M, [9, 1], [15, 1]), bits('heart', R, [10, 19]), bits('bit', T, [1, 20], [23, 20])], { max: 8 });
add('Jack-o’-lantern', 25, 25, ['open'], [e('n:jack-o-lantern', 12.5, 13, 23), bits('bat', P, [0, 1], [19, 0]), star(Y, W, [2, 20], [22, 20]), bits('bit', I, [6, 2], [17, 5])], { max: 8 });
add('Double-decker', 25, 26, ['open'], [cloud(0.6, 3.5, 1.2), cloud(19.5, 5.5, 1.1), e('n:oncoming-bus', 12.5, 12, 23, { map: { 5: 3, 4: 3, 17: 3 } }), rect(0, 23, 25, 3, GY), ...[1, 8, 15, 22].map((x) => rect(x, 24, 3, 1, W))], { max: 8 });
add('Artist’s palette', 26, 25, ['open'], [e('n:artist-palette', 12, 13, 23), e('n:paintbrush', 20.5, 6, 12), bits('drop', B, [1, 1]), bits('drop', R, [5, 0]), bits('bit', G, [22, 20], [24, 17])], { max: 9 });
add('Treasure gem', 25, 24, ['open'], [e('f:gem-stone', 12.5, 12, 23), star(Y, W, [3, 3], [21, 3], [3, 20], [21, 20]), bits('bit', P, [1, 11], [22, 11]), bits('bit', M, [12, 22])], { max: 7 });
add('Trumpet', 26, 24, ['open'], [e('n:trumpet', 13, 13, 25), bits('note', P, [1, 1], [21, 17]), bits('note', M, [7, 3]), bits('note', T, [2, 18])], { max: 7 });
add('Crystal ball', 24, 26, ['open'], [e('n:crystal-ball', 12, 13, 24), star(Y, W, [3, 4], [20, 4], [2, 17]), bits('bit', M, [21, 16], [1, 10], [20, 10])], { max: 9 });
add('Umbrella', 25, 26, ['open'], [e('n:umbrella', 12.5, 13, 24), bits('drop', S, [0, 1], [5, 0], [20, 1]), bits('drop', B, [1, 17], [21, 17], [18, 21]), ell(9, 25, 6, 1, B)], { max: 7 });
add('Kite', 26, 26, ['open'], [e('f:kite', 13, 13, 25), cloud(0.8, 5, 1.4), cloud(18, 22.5, 1.5), bits('ray', S, [21, 2], [2, 13])], { max: 8 });
add('Football', 25, 25, ['open'], [e('n:soccer-ball', 12.5, 11, 21), ell(12.5, 22.6, 12, 2.1, G), ell(12.5, 23.6, 8, 1.2, DG), star(Y, O, [2, 3], [22, 3]), bits('ray', S, [0, 12], [3, 16])], { max: 7 });
add('Tulips', 25, 27, ['open'], [line(G, 1.2, [6, 12], [11, 25]), line(G, 1.2, [19, 12], [14, 25]), line(DG, 1.2, [12.5, 10], [12.5, 25]), ...[[6, 9, R, MR], [19, 9, Y, O], [12.5, 6, N, M]].flatMap(([x, y, a, b]) => [poly(a, [x - 3.6, y - 4.5], [x - 1.6, y - 2], [x, y - 5], [x + 1.6, y - 2], [x + 3.6, y - 4.5], [x + 3.6, y + 1], [x + 1.8, y + 3.4], [x - 1.8, y + 3.4], [x - 3.6, y + 1]), poly(b, [x, y - 3], [x + 1.4, y], [x, y + 3.4], [x - 1.4, y])]), poly(DG, [2.5, 15], [10.5, 21], [12, 26], [8, 25]), poly(DG, [22.5, 15], [14.5, 21], [13, 26], [17, 25]), rect(8, 23.4, 9, 2, N), bits('bit', S, [1, 1], [22, 1])], { max: 9 });
add('Bouquet', 24, 26, ['open'], [e('n:bouquet', 12, 13, 26), bits('heart', R, [0, 18], [19, 18])], { max: 9 });
add('Fire engine', 27, 23, ['open'], [e('f:fire-engine', 13.5, 10, 25), rect(0, 19, 27, 4, GY), ...[1, 8, 15, 22].map((x) => rect(x, 20.6, 4, 1, W)), bits('puff', W, [1, 1]), bits('drop', S, [22, 0], [18, 1])], { max: 8 });
add('Tractor', 26, 24, ['open'], [e('n:tractor', 13, 10.5, 24), rect(0, 20, 26, 4, BR), ...[2, 7, 12, 17, 22].map((x) => rect(x, 20, 2, 1, G)), ...[0, 6, 12, 18].map((x) => rect(x + 1, 22, 4, 1, PE)), bits('puff', W, [20, 2]), disc(3, 3, 2.6, Y)], { max: 8 });
add('Magic hat', 25, 26, ['open'], [e('n:top-hat', 12.5, 16, 21, { map: { 11: 12 } }), e('f:rabbit-face', 12.5, 7.5, 13), star(Y, W, [3, 5], [21, 6], [2, 13], [22, 20]), line(K, 1.2, [18, 24], [24, 16]), bits('bit', M, [4, 1], [19, 1])], { max: 8 });
add('Maple leaf', 25, 25, ['open'], [e('n:maple-leaf', 12.5, 12.5, 25), bits('leaf', O, [1, 1], [20, 19]), bits('leaf', Y, [20, 1], [1, 19]), bits('leaf', BR, [1, 8])], { max: 6 });
add('Clown', 26, 25, ['open'], [e('n:clown-face', 13, 13, 23), e('n:balloon', 3.4, 5.5, 9), e('n:balloon', 22.8, 5.5, 9, { map: { 3: 10, 19: 11 } }), bits('bit', Y, [2, 20], [22, 20]), bits('ray', G, [1, 14], [23, 14])], { max: 9 });
add('Phoenix', 26, 26, ['open'], [e('f:phoenix-bird', 13, 13, 25), ell(13, 24.4, 9, 1.5, P), bits('drop', P, [1, 1], [22, 1]), bits('drop', I, [1, 18], [22, 18]), bits('bit', T, [2, 12], [23, 12])], { max: 8 });
add('Dartboard', 23, 23, ['fade', [G, T, B]], [e('n:bullseye', 11.5, 11.5, 21)], { max: 7 });
add('Sheriff', 25, 25, ['open'], [e('n:cowboy-hat-face', 12.5, 11.5, 23), e('n:cactus', 3.4, 20, 9), e('n:cactus', 21.8, 20, 9, { flip: true }), e('f:star', 12.5, 22, 6, { map: { 4: 5 } }), bits('bit', PE, [1, 12], [22, 12])], { max: 8 });
add('Snow globe', 24, 26, ['open'], [poly(BR, [5, 25.5], [6.5, 20], [17.5, 20], [19, 25.5]), rect(6, 22, 12, 1, Y), disc(12, 11.5, 10.4, S), ell(12, 18, 7.6, 3.2, W), e('n:evergreen-tree', 12, 11.5, 14), e('n:snowman', 17, 15.5, 6), dot(W, [6, 8], [8, 5], [15, 5], [17, 8], [5, 12], [12, 3], [19, 12]), bits('flake', W, [0, 1], [21, 1])], { max: 8 });

// Everything above is laid out at about 24 blocks across. After the first few
// the pictures are drawn finer than that, which leaves room for detail. (The
// loose bits and stars stay the size they are.)
const FINER = 1.26;
function finer(sc, k) {
  const at = (v) => v.map((q) => q.map((n) => n * k)), o = { ...sc, w: Math.round(sc.w * k), h: Math.round(sc.h * k) };
  o.items = sc.items.map((t) => {
    const n = { ...t };
    for (const f of ['x', 'y', ...(t.t === 'dot' || t.t === 'star' || t.t === 'bits' ? [] : ['w', 'h', 'r', 'rx', 'ry', 's', 'sh', 'lw', 'amp', 'amp2'])]) if (typeof n[f] === 'number') n[f] *= k;
    if (n.f) n.f /= k;
    if (n.p) n.p = at(n.p);
    if (n.t === 'dot' && n.s > 1) n.s = Math.round(n.s * k);
    if (n.t === 'rect') { const x = Math.round(n.x), y = Math.round(n.y); n.w = Math.max(1, Math.round(n.x + n.w) - x); n.h = Math.max(1, Math.round(n.y + n.h) - y); n.x = x; n.y = y; }
    return n;
  });
  const b = { ...(sc.back[2] || {}) };
  for (const f of ['s', 'p', 'r']) if (b[f] >= 1) b[f] = Math.round(b[f] * k);
  o.back = [sc.back[0], sc.back[1], b];
  return o;
}
// Light and shade on those that would otherwise be one flat colour (see
// paint.browser.js): it gives them a bit of roundness, and more to unpick.
const SHADE = {
  'Game pad': [[P, I, 4], [P, M, -3]], 'Peacock': [[G, DG, 4], [G, T, -4]], 'Teddy bear': [[BR, MR, 3], [BR, O, -3]], 'Rabbit': [[W, L, 4]],
  'Artist’s palette': [[O, BR, 3], [O, PE, -4]], 'Robot': [[S, B, 4], [S, T, -3]], 'Jack-o’-lantern': [[O, R, 4], [O, Y, -3]], 'Trumpet': [[Y, O, 2]],
  'Snake': [[G, DG, 3], [G, Y, -2]], 'Sushi': [[O, R, 3], [W, L, 4], [R, M, 3], [O, Y, -3]], 'Llama': [[C, PE, 4], [C, W, -3]], 'Alien': [[G, DG, 5], [G, Y, -3]], 'Castle': [[GY, I, 3], [GY, L, -3]],
  'Birthday cake': [[C, PE, 4], [C, N, -4]], 'Pretzel': [[O, R, 2], [O, Y, -2]], 'Pig': [[PE, N, 4]], 'Koala': [[GY, I, 4], [GY, L, -3]],
  'Doughnut': [[BR, MR, 4], [BR, O, -3]], 'Strawberry': [[R, MR, 4], [R, M, -3]], 'Whale': [[B, I, 4], [B, S, -3]], 'Crown': [[Y, O, 3], [Y, C, -2]],
  'Crab': [[O, R, 4], [O, Y, -3]], 'Lift-off': [[W, L, 3]], 'Umbrella': [[B, I, 3], [B, T, -3]], 'Ladybird': [[G, DG, 4], [G, Y, -3]], 'Pizza': [[Y, C, -3], [Y, BR, 2]],
  'Frog pond': [[G, DG, 4], [G, Y, -3]], 'Bat': [[BR, MR, 3], [BR, PE, -2]], 'Octopus': [[O, R, 4], [O, Y, -4]], 'Maple leaf': [[O, BR, 3], [O, Y, -3]],
  'Guitar': [[R, MR, 3], [R, O, -2]], 'Grapes': [[P, M, -3]], 'Dolphin': [[S, B, 3], [S, T, -2]], 'Butterfly': [[K, P, 3], [K, M, -3], [S, B, 4]], 'Treasure gem': [[S, T, 4], [B, I, 4]],
  'Space invader': [[P, I, 3], [L, N, -3], [P, M, -2]], 'Pirate flag': [[K, I, 4]], 'Dinosaur': [[G, T, -2]], 'Unicorn': [[W, L, 4]], 'Taco': [[Y, O, 3]], 'T. rex': [[G, Y, -2]],
  'Snow globe': [[S, B, 4], [S, T, -3]], 'Magic hat': [[K, I, 3], [GY, L, -2]], 'Turtle': [[Y, O, 3], [DG, G, -3]], 'Penguin': [[K, I, 2]], 'Cupcake': [[PE, N, -4]],
  'Clown': [[W, L, 4]], 'Monkey': [[BR, MR, 3]], 'Snowman': [[W, L, 4]], 'Hedgehog': [[BR, MR, 3]], 'Balloons': [[R, MR, 3], [Y, O, 3], [R, M, -2]], 'Parrot': [[M, MR, 3], [M, N, -2]],
  'Panda': [[W, L, 4]], 'Shark': [[GY, I, 3], [GY, L, -2]], 'Cow': [[PE, N, 4]], 'Rooster': [[R, MR, 3], [DG, G, -3]], 'Fire engine': [[R, MR, 3], [R, O, -2]], 'Pineapple': [[Y, O, 3], [DG, G, -4]],
  'Avocado': [[Y, G, -2]], 'Ice creams': [[N, M, 3], [T, G, -3]], 'Scooter': [[Y, O, 3]], 'Hatching chick': [[Y, O, 3], [W, L, 3]], 'Double-decker': [[R, MR, 3]], 'Flying saucer': [[GY, I, 3], [GY, L, -3]],
  'Phoenix': [[R, M, 3]], 'Kite': [[S, B, 3]], 'Football': [[W, L, 3]], 'Bee': [[S, B, 2]], 'Carrot': [[O, R, 1], [O, Y, -1], [DG, G, -4], [W, L, 2]], 'Tractor': [[G, T, -2]],
};
for (const s of list) if (SHADE[s.name]) { s.shade = SHADE[s.name]; s.max = Math.min(9, (s.max || 8) + 1); }
for (const n of Object.keys(SHADE)) if (!list.some((s) => s.name === n)) throw new Error(`no picture called ${n}`);

export const SCENES = list.map((s, i) => (i < 6 ? s : finer(s, i < 12 ? 1.12 : FINER)));
