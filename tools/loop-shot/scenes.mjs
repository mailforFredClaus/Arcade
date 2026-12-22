// Loop Shot: what's in each level's picture.
//
// A scene is a background (see BACK in paint.browser.js) with things laid
// over it: emoji artwork ('f:' Microsoft's Fluent Emoji, MIT licence; 'n:'
// Google's Noto Emoji, Apache 2.0), and plain shapes. Sizes and places are
// in blocks. A scene on 'open' stands alone, with bare floor round it.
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

const list = [];
const add = (name, w, h, back, items, o = {}) => list.push({ name, w, h, back, items: items.flat(2), ...o });

// ---- the first few: small, bright and simple ----------------------------------------
add('Heart', 11, 10, ['open'], [e('f:red-heart', 5.5, 5, 11.5), dot(W, [3, 2], [2, 3])], { max: 2 });
add('Watermelon', 13, 12, ['open'], [e('f:watermelon', 6.5, 6, 13.5)], { max: 4 });
add('Chick', 13, 13, ['checks', [S, B], { s: 4 }], [e('f:front-facing-baby-chick', 6.5, 7, 12)], { max: 4 });
add('Toadstool', 14, 14, ['open'], [e('n:mushroom', 7, 7, 15)], { max: 4 });
add('Sailing boat', 15, 15, ['bands', [S, S, B], { at: [0.4, 0.74, 1] }], [disc(12.5, 2.5, 2, Y), e('f:sailboat', 7, 7.5, 13)], { max: 5 });
add('Fox', 16, 16, ['stripes', [T, G], { s: 3 }], [e('n:fox', 8, 8.4, 15)], { max: 5 });

// ---- on their own, on the open floor ---------------------------------------------------
add('Penguin', 17, 20, ['open'], [ell(8.5, 18.3, 8, 1.7, S), e('f:penguin', 8.5, 9, 18)], { max: 5 });
add('Strawberry', 18, 20, ['gingham', [W, S, B], { s: 3 }], [e('n:strawberry', 9, 10, 18)], { max: 7 });
add('Rocket', 21, 23, ['open'], [e('f:rocket', 11.5, 11, 21), e('f:star', 3, 4, 5), e('f:star', 18, 20, 5)], { max: 7 });
add('Rooster', 21, 21, ['bands', [P, N, O], { at: [0.25, 0.5, 1] }], [disc(17, 6, 3, Y), hill(14, 1.2, 0.3, G), hill(18, 0.8, 0.5, DG, 2), e('n:rooster', 10, 10.5, 20)], { max: 9 });
add('Ice creams', 22, 21, ['open'], [e('n:soft-ice-cream', 6, 10, 19), e('n:ice-cream', 16, 11, 17)], { max: 7 });
add('Unicorn', 22, 22, ['bands', [I, B, S], { at: [0.3, 0.6, 1] }], [star(Y, W, [3, 3], [2, 10], [19, 13]), hill(18.5, 1, 0.5, G), e('n:unicorn', 11, 11, 21)], { max: 9 });
add('Castle', 24, 24, ['open'], [e('n:castle', 12, 12, 25)], { max: 7 });
add('Parrot', 20, 24, ['camo', [DG, G, T], { s: 0.45 }], [e('f:parrot', 10, 11, 20), line(BR, 1.8, [0, 21], [20, 21])], { max: 9 });
add('Dragon', 24, 24, ['open'], [e('n:dragon-face', 12, 12, 25)], { max: 8 });
add('Butterfly', 25, 23, ['open'], [e('n:butterfly', 12.5, 11.5, 26)], { max: 6 });
add('Carousel horse', 24, 26, ['stripes', [S, N, C], { s: 3, dir: 'v' }], [e('n:carousel-horse', 12, 13, 25)], { max: 9 });
add('Hourglass', 20, 25, ['open'], [e('n:hourglass-not-done', 10, 12.5, 26)], { max: 6 });
add('Balloons', 23, 25, ['open'], [e('n:balloon', 7, 9, 17), e('f:balloon', 16, 12, 18, { map: { 3: 5, 15: 4, 19: 4 } }), e('n:red-heart', 6, 20.5, 8, { map: { 3: 14 } })], { max: 7 });
add('T. rex', 25, 24, ['open'], [e('n:t-rex', 12.5, 12, 26)], { max: 6 });
add('Lollipop', 20, 24, ['open'], [e('n:lollipop', 10, 12, 25)], { max: 6 });
add('Crown', 24, 20, ['rays', [P, I, M], { n: 12 }], [e('n:crown', 12, 10.5, 21)], { max: 8 });
add('Steam train', 25, 24, ['open'], [e('n:locomotive', 12.5, 13, 25), cloud(3, 3, 1.6)], { max: 7 });
add('Peacock', 25, 25, ['bands', [P, N, O], { at: [0.3, 0.6, 1] }], [disc(4, 9, 3, Y), hill(19, 1.2, 0.35, PE), hill(22, 0.8, 0.5, C, 2), e('n:peacock', 12.5, 12.5, 24)], { max: 9 });
add('Scooter', 25, 22, ['bands', [S, S], {}], [rect(0, 5, 6, 14, T), rect(6, 2, 5, 17, PE), rect(11, 7, 5, 12, B), rect(16, 1, 4, 18, N), rect(20, 5, 5, 14, C), rect(0, 18, 25, 4, GY), ...[1, 7, 13, 19].map((x) => rect(x, 20, 4, 1, W)), e('n:motor-scooter', 12.5, 10.5, 22)], { max: 9 });
add('Christmas tree', 22, 26, ['open'], [e('n:christmas-tree', 11, 12, 26), ell(11, 24.5, 9, 1.5, W)], { max: 8 });
add('Ship', 26, 24, ['bands', [P, N, O], { at: [0.25, 0.5, 1] }], [disc(4, 9, 3, Y), e('n:passenger-ship', 13, 11, 24), rect(0, 19, 26, 5, B), ...[0, 6, 12, 18, 24].map((x) => ell(x + 1, 19, 2, 1, S))], { max: 9 });
add('Guitar', 24, 26, ['open'], [e('n:guitar', 12, 13, 27)], { max: 7 });
add('Robot', 22, 24, ['open'], [e('n:robot', 11, 12, 25)], { max: 7 });
add('Snail', 26, 21, ['open'], [e('n:snail', 13, 10, 25), rect(0, 18, 26, 3, G), ...[2, 8, 15, 21].map((x) => rect(x, 17, 1, 2, DG))], { max: 7 });

// ---- creatures at home --------------------------------------------------------------------
add('Tropical fish', 21, 21, ['waves', [B, I], { s: 5 }], [hill(18, 1, 0.5, PE), e('n:tropical-fish', 10.5, 9.5, 18), dot(S, [2, 3], [3, 6], [18, 3], [17, 16], [19, 7])], { max: 7 });
add('Owl at night', 20, 23, ['bands', [I, B, P], { at: [0.35, 0.7, 1] }], [disc(16, 4, 3, C), star(Y, W, [3, 3], [9, 2], [2, 10], [17, 11]), line(BR, 2, [0, 20.5], [20, 20.5]), e('f:owl', 10, 12, 18)], { max: 8 });
add('Tiger', 22, 23, ['stripes', [G, DG, T], { s: 3, dir: '/' }], [e('n:tiger-face', 11, 11.5, 22)], { max: 8 });
add('Frog pond', 22, 22, ['waves', [S, T], { s: 4 }], [ell(11, 19, 10, 2.6, DG), e('n:frog', 11, 10.5, 19), e('f:lotus', 19, 18, 6)], { max: 8 });
add('Penguin chick', 20, 22, ['bands', [I, P, N], { at: [0.3, 0.6, 1] }], [peak(3, 19, 11, 11, S), peak(18, 19, 12, 13, S), hill(17.5, 1.2, 0.4, W), e('n:penguin', 10, 11, 19)], { max: 8 });
add('Panda', 22, 22, ['stripes', [G, DG, T, C], { s: 2, dir: 'v' }], [e('f:panda', 11, 11.5, 19)], { max: 7 });
add('Whale', 24, 22, ['bands', [S, C, B, I], { at: [0.35, 0.45, 0.8, 1] }], [e('n:spouting-whale', 12, 11, 22)], { max: 7 });
add('Octopus', 22, 24, ['waves', [B, I], { s: 5 }], [hill(21, 1, 0.45, Y), e('f:octopus', 11, 12, 20), dot(S, [2, 4], [3, 8], [19, 5], [18, 2], [20, 11])], { max: 7 });
add('Lion', 23, 23, ['rays', [Y, R], { n: 16 }], [e('n:lion', 11.5, 11.5, 21)], { max: 7 });
add('Flamingo', 21, 25, ['bands', [C, PE, S, T], { at: [0.3, 0.6, 0.85, 1], freq: 0.4 }], [disc(5, 6, 3, O), e('f:flamingo', 11, 13, 22)], { max: 8 });
add('Turtle', 25, 22, ['bands', [S, S, B, C], { at: [0.3, 0.6, 0.82, 1] }], [disc(21, 4, 2.6, Y), e('n:turtle', 12, 13, 21)], { max: 8 });
add('Bee', 22, 22, ['bands', [B, S, S], { at: [0.25, 0.6, 1] }], [hill(14, 1.5, 0.35, G), hill(19, 1, 0.5, DG, 2), disc(2.5, 16.5, 2.5, N), disc(19.5, 15.5, 2.5, N), dot(Y, [2, 16, 2], [19, 15, 2]), e('n:honeybee', 11, 10.5, 19, { line: K })], { max: 8 });
add('Ladybird', 22, 22, ['camo', [DG, G, T], { s: 0.42 }], [e('n:lady-beetle', 11, 11, 20)], { max: 7 });
add('Koala', 23, 22, ['quilt', [G, T, C], { s: 6 }], [e('n:koala', 11.5, 11.5, 21)], { max: 8 });
add('Pig', 22, 22, ['bands', [S, S, G, DG], { at: [0.3, 0.62, 0.85, 1] }], [cloud(2, 4, 1.4), e('n:pig-face', 11, 12, 19)], { max: 7 });
add('Hedgehog', 24, 21, ['bands', [O, Y, G], { at: [0.35, 0.72, 1] }], [e('n:hedgehog', 12, 12, 20), e('f:red-apple', 20, 4.5, 6), e('f:maple-leaf', 4, 4, 6)], { max: 8 });
add('Shark', 26, 22, ['waves', [S, B], { s: 4, phase: 2 }], [hill(19.5, 1, 0.4, C), e('n:shark', 13, 10.5, 23)], { max: 7 });
add('Crab', 24, 21, ['bands', [S, B, C, PE], { at: [0.3, 0.5, 0.8, 1] }], [e('n:crab', 12, 11, 22), e('f:spiral-shell', 21, 18, 5)], { max: 8 });
add('Dolphin', 25, 23, ['bands', [N, O, Y, I], { at: [0.25, 0.5, 0.7, 1] }], [disc(20, 4, 3, C), e('n:dolphin', 12, 11, 21, { line: B }), rect(0, 18, 25, 1, S)], { max: 8 });
add('Snake', 23, 23, ['bands', [P, N, O], { at: [0.22, 0.42, 1] }], [disc(18.5, 5, 3, Y), hill(12, 1.6, 0.3, PE), hill(18, 1.2, 0.35, C, 2), e('f:snake', 11.5, 11.5, 21)], { max: 8 });
add('Monkey', 22, 22, ['swirl', [G, Y], { n: 8 }], [e('n:monkey-face', 11, 11, 20)], { max: 7 });
add('Rabbit', 21, 24, ['gingham', [W, N, M], { s: 3 }], [e('f:rabbit-face', 10.5, 12.5, 20, { line: P })], { max: 7 });
add('Dinosaur', 27, 25, ['bands', [S, S, O, DG], { at: [0.4, 0.68, 0.8, 1] }], [peak(22, 19, 13, 12, BR), poly(R, [20.2, 9], [23.8, 9], [22.8, 7], [21.2, 7]), e('n:sauropod', 12, 14, 22)], { max: 8 });
add('Bat', 26, 20, ['bands', [I, P, N, O], { at: [0.25, 0.5, 0.75, 1] }], [disc(13, 8, 7, Y), poly(K, [0, 20], [0, 16], [2, 16], [3.5, 12.5], [5, 16], [7, 17.5], [19, 17.5], [21, 15], [22.5, 11.5], [24, 15], [26, 16], [26, 20]), e('n:bat', 13, 9, 22)], { max: 8 });
add('Llama', 22, 25, ['zig', [O, M, Y, T], { s: 3, p: 5 }], [e('f:llama', 11, 13, 22, { line: K })], { max: 8 });
add('Cow', 23, 22, ['bands', [S, G, DG], { at: [0.45, 0.8, 1] }], [cloud(16, 3.5, 1.4), e('n:cow-face', 11.5, 12, 20)], { max: 8 });
add('Jellyfish', 22, 25, ['bands', [I, K], { at: [0.55, 1] }], [e('n:jellyfish', 11, 12, 22), dot(T, [2, 3], [19, 4], [3, 15], [19, 18], [2, 22], [17, 23], [6, 20])], { max: 7 });
add('Hatching chick', 22, 22, ['rays', [S, B], { n: 14, cy: 0.6 }], [ell(11, 20, 9, 2, G), e('n:hatching-chick', 11, 11, 20)], { max: 7 });
add('Snowman', 22, 25, ['bands', [I, B, S], { at: [0.25, 0.55, 1] }], [star(Y, W, [3, 3], [18, 2]), peak(3, 21, 7, 9, DG), peak(3, 16, 5, 6, DG), peak(19.5, 21, 7, 11, DG), hill(20, 1, 0.4, W), e('n:snowman', 11, 12, 22)], { max: 9 });

// ---- good things to eat ---------------------------------------------------------------------
add('Doughnut', 21, 21, ['checks', [T, S], { s: 3 }], [e('n:doughnut', 10.5, 10.5, 20)], { max: 7 });
add('Burger', 23, 22, ['gingham', [W, S, B], { s: 3 }], [e('n:hamburger', 11.5, 11, 21)], { max: 8 });
add('Pizza', 23, 23, ['stripes', [G, W, R], { s: 3 }], [e('n:pizza', 11.5, 11.5, 22, { line: K })], { max: 7 });
add('Cupcake', 21, 23, ['quilt', [N, Y, T, P], { s: 5 }], [e('n:cupcake', 10.5, 11.5, 20)], { max: 8 });
add('Pineapple', 20, 24, ['waves', [B, S, T], { s: 4 }], [disc(3.5, 3.5, 3, W), hill(20, 0.8, 0.5, C), e('n:pineapple', 10, 12, 23)], { max: 8 });
add('Birthday cake', 23, 24, ['rays', [P, L], { n: 14, cy: 0.7 }], [e('n:birthday-cake', 11.5, 12.5, 22)], { max: 8 });
add('Cherries', 21, 21, ['checks', [Y, S, N], { s: 4 }], [e('n:cherries', 10.5, 10.5, 19)], { max: 7 });
add('Sushi', 25, 20, ['waves', [T, S], { s: 3 }], [e('f:sushi', 12.5, 10, 23)], { max: 7 });
add('Avocado', 21, 23, ['checks', [Y, C], { s: 4 }], [e('n:avocado', 10.5, 11.5, 22)], { max: 6 });
add('Lemonade', 22, 24, ['rays', [O, Y], { n: 12 }], [e('n:tropical-drink', 11, 12, 23, { line: B })], { max: 8 });
add('Bubble tea', 20, 24, ['quilt', [P, B, T], { s: 5 }], [e('n:bubble-tea', 10, 12, 22)], { max: 8 });
add('Grapes', 21, 23, ['stripes', [G, Y], { s: 3, dir: '/' }], [e('n:grapes', 10.5, 11.5, 22)], { max: 7 });
add('Popcorn', 21, 24, ['rays', [B, P, S], { n: 12, turn: 0.5 }], [e('n:popcorn', 10.5, 12, 21)], { max: 8 });
add('Taco', 25, 20, ['zig', [T, Y, M], { s: 3, p: 5 }], [e('n:taco', 12.5, 10, 23, { line: K })], { max: 8 });
add('Fried egg', 23, 22, ['checks', [R, W], { s: 3 }], [e('n:cooking', 11.5, 11, 22)], { max: 7 });
add('Carrot', 22, 22, ['bands', [S, BR, BR], { at: [0.3, 0.6, 1] }], [e('n:carrot', 11, 11, 21), dot(PE, [2, 16], [6, 19], [17, 18], [19, 14])], { max: 7 });
add('Pancakes', 23, 20, ['stripes', [S, W, B], { s: 2, dir: 'h' }], [e('n:pancakes', 11.5, 10, 21)], { max: 8 });
add('Pretzel', 23, 21, ['checks', [R, C], { s: 4 }], [e('n:pretzel', 11.5, 10.5, 21, { line: K })], { max: 7 });

// ---- places --------------------------------------------------------------------------------
add('Desert island', 24, 23, ['bands', [P, N, O, B, I], { at: [0.2, 0.42, 0.62, 0.84, 1] }], [disc(4.5, 10, 3, Y), e('n:desert-island', 12, 13, 21)], { max: 9 });
add('Volcano', 25, 25, ['bands', [MR, P, O], { at: [0.4, 0.72, 1] }], [e('n:volcano', 12.5, 13, 25), rect(0, 23, 25, 2, K)], { max: 8 });
add('Mount Fuji', 25, 23, ['rays', [R, O, Y], { n: 15, cy: 0.35 }], [disc(12.5, 7, 4.5, W), peak(12.5, 20, 28, 15, I), poly(W, [12.5, 5], [16.2, 9], [14.5, 10], [12.5, 8.6], [10.5, 10], [8.8, 9]), rect(0, 19, 25, 4, B), dot(S, [3, 20, 2], [9, 21, 2], [16, 20, 2], [21, 21, 2])], { max: 7 });
add('Windmill hill', 24, 25, ['bands', [P, N, O], { at: [0.25, 0.5, 1] }], [disc(3.5, 12, 3, Y), hill(17, 1.6, 0.25, G), hill(21, 1, 0.4, DG, 2), poly(C, [9.5, 21], [10.8, 9], [14.2, 9], [15.5, 21]), poly(R, [10, 9.4], [12.5, 6], [15, 9.4]), line(BR, 1.3, [5.5, 2.5], [19.5, 15.5]), line(BR, 1.3, [19.5, 2.5], [5.5, 15.5]), rect(11.5, 17, 2, 4, BR), dot(Y, [3, 21], [6, 23], [18, 22], [21, 20], [20, 24])], { max: 9 });
add('Sunflowers', 23, 25, ['bands', [S, B, G, DG], { at: [0.35, 0.6, 0.85, 1] }], [e('n:sunflower', 8, 11, 17), e('n:sunflower', 17, 16, 14, { flip: true })], { max: 8 });
add('City at night', 26, 24, ['bands', [I, P, M, O], { at: [0.3, 0.52, 0.7, 1] }], [disc(20, 5, 2.7, C), rect(1, 10, 5, 14, K), rect(5, 14, 4, 10, B), rect(9, 7, 5, 17, K), rect(14, 12, 4, 12, B), rect(18, 9, 4, 15, K), rect(22, 15, 4, 9, B), rect(11, 4, 1, 3, K), dot(Y, [2, 12], [4, 12], [2, 15], [4, 18], [2, 21], [6, 16], [7, 19], [10, 9], [12, 9], [10, 12], [12, 15], [10, 18], [12, 18], [15, 14], [16, 17], [15, 20], [19, 11], [20, 14], [19, 17], [20, 20], [23, 17], [24, 20])], { max: 8 });
add('Lighthouse', 22, 26, ['bands', [I, B, S, B], { at: [0.3, 0.6, 0.78, 1] }], [poly(Y, [11, 6.5], [0, 2], [0, 10]), poly(C, [11, 6.5], [22, 3], [22, 10]), poly(GY, [3, 26], [6, 21], [16, 21], [19, 26]), poly(W, [8, 22], [9, 8], [13, 8], [14, 22]), rect(8.4, 11, 5.2, 3, R), rect(7.9, 17, 6.2, 3, R), rect(9, 5, 4, 3, Y), poly(R, [8, 5], [11, 2], [14, 5]), rect(8, 8, 6, 1, K)], { max: 8 });
add('Cottage', 24, 23, ['bands', [S, S, G], { at: [0.4, 0.74, 1] }], [cloud(1.5, 4, 1.3), disc(21, 3, 2.2, Y), e('n:house-with-garden', 12, 12.5, 21)], { max: 8 });
add('Camping', 25, 23, ['bands', [I, B, DG], { at: [0.35, 0.68, 1] }], [disc(20, 4, 2.5, C), star(Y, Y, [3, 3], [9, 5], [14, 2]), peak(4, 17, 6, 11, DG), peak(21, 17, 7, 12, DG), e('n:camping', 12.5, 14, 19)], { max: 8 });
add('Sunset sea', 25, 24, ['bands', [P, M, O, Y, B, I], { at: [0.16, 0.3, 0.44, 0.56, 0.8, 1] }], [disc(12.5, 12, 6, Y), disc(12.5, 12, 4.4, W), rect(0, 13, 25, 11, B), rect(0, 20, 25, 4, I), rect(8, 14, 9, 1, Y), rect(10, 16, 6, 1, O), rect(9, 18, 7, 1, Y), rect(11, 21, 4, 1, O), poly(K, [1, 17], [8, 17], [7, 19], [2, 19]), poly(R, [5, 8], [5, 16], [9, 16]), rect(4, 8, 1, 9, K)], { max: 9 });
add('Ferris wheel', 25, 26, ['bands', [N, PE, S], { at: [0.35, 0.65, 1] }], [e('n:ferris-wheel', 12.5, 13, 25)], { max: 8 });
add('Snowy peaks', 26, 23, ['bands', [L, N, PE], { at: [0.35, 0.6, 1] }], [disc(5, 5, 2.8, W), peak(8, 21, 18, 14, B), poly(W, [8, 7], [10.8, 11.4], [9, 11], [8, 12.4], [6.6, 11], [5.2, 11.4]), peak(18, 21, 20, 17, I), poly(W, [18, 4], [21.4, 9.8], [19.4, 9], [18, 11], [16.4, 9], [14.6, 9.8]), hill(19.5, 1, 0.35, DG), peak(4, 22, 5, 7, G), peak(11, 23, 5, 7, G), peak(22, 22, 6, 8, G)], { max: 8 });
add('Circus', 25, 24, ['rays', [B, S], { n: 18, cy: 0.75 }], [e('n:circus-tent', 12.5, 12, 24), rect(0, 22, 25, 2, G)], { max: 8 });
add('Beach day', 25, 23, ['bands', [S, T, Y], { at: [0.4, 0.62, 1] }], [disc(21, 4, 2.6, O), e('n:beach-with-umbrella', 12, 13, 21)], { max: 8 });
add('Rainbow falls', 26, 22, ['bands', [I, B, S], { at: [0.2, 0.5, 1] }], [...[R, O, Y, G, B, P].map((c, i) => disc(13, 18, 12.4 - i * 1.6, c)), disc(13, 18, 2.8, S), cloud(0.5, 18, 2.2), cloud(17.5, 18, 2.2), rect(0, 20, 26, 2, G)], { max: 9 });
add('Pagoda', 24, 25, ['rings', [R, O], { s: 4, cy: 0.4 }], [e('n:japanese-castle', 12, 13, 23, { line: K }), rect(0, 23, 24, 2, DG)], { max: 8 });
add('Palm sunset', 24, 25, ['bands', [P, M, O, Y], { at: [0.25, 0.45, 0.65, 1] }], [disc(16, 15, 5.5, C), rect(0, 19, 24, 6, B), rect(12, 20, 8, 1, C), rect(14, 22, 5, 1, Y), ell(6, 24.5, 9, 2.5, K), e('n:palm-tree', 9, 12, 23, { map: { 6: 2, 7: 2, 16: 2, 4: 2, 17: 2, 5: 2, 8: 2 } })], { max: 8 });
add('Haunted house', 24, 24, ['bands', [I, P, O], { at: [0.4, 0.74, 1] }], [disc(18, 5, 3.6, Y), e('n:derelict-house', 11.5, 14, 20, { line: K }), e('f:ghost', 20, 14, 7)], { max: 8 });

// ---- space ---------------------------------------------------------------------------------
add('Moon and stars', 24, 24, ['bands', [I, P, M], { at: [0.33, 0.66, 1] }], [disc(12, 12, 10.4, W), disc(12, 12, 9.4, S), disc(12, 12, 8.6, K), disc(12, 12, 9.4, W), disc(14.8, 10.4, 7.6, S), disc(15, 10.2, 7, K), star(O, Y, [3, 3], [21, 4], [2, 20], [20, 21], [15, 7], [18, 12], [13, 12]), dot(N, [7, 1], [1, 11], [22, 13], [11, 23])], { max: 8 });
add('Ringed planet', 25, 23, ['camo', [M, P, I], { s: 0.42 }], [star(Y, W, [3, 4], [21, 3], [4, 19], [22, 18]), e('n:ringed-planet', 12.5, 11.5, 22)], { max: 9 });
add('Lift-off', 23, 26, ['bands', [K, I, B, S], { at: [0.25, 0.5, 0.75, 1] }], [star(Y, W, [3, 4], [19, 3], [5, 12], [19, 14]), e('n:rocket', 11.5, 11, 20, { a: -45 }), cloud(1, 24, 2.2), cloud(9, 24.5, 2.4), cloud(16, 24, 2.2)], { max: 9 });
add('Flying saucer', 24, 24, ['bands', [I, P, I], { at: [0.4, 0.8, 1] }], [star(Y, W, [3, 3], [20, 4], [2, 13], [21, 14]), poly(C, [8, 11], [16, 11], [21, 22], [3, 22]), rect(0, 22, 24, 2, G), e('n:flying-saucer', 12, 8, 18), e('n:cow', 12, 18, 7)], { max: 8 });
add('Astronaut', 23, 25, ['swirl', [I, P, B], { n: 9, k: 0.02 }], [star(W, Y, [2, 4], [20, 3], [2, 20], [20, 21]), e('n:astronaut', 11.5, 13, 22)], { max: 8 });
add('Shooting star', 24, 24, ['bands', [I, B, P, M], { at: [0.3, 0.55, 0.8, 1], freq: 0.35 }], [poly(O, [15, 13], [2, 1], [9, 15]), poly(R, [14, 12], [0, 4], [9, 16]), e('n:star', 15, 14.5, 16), star(W, W, [20, 3], [4, 19], [12, 3])], { max: 8 });
add('Alien', 22, 23, ['rings', [P, K, M], { s: 3 }], [e('n:alien', 11, 11.5, 21, { line: G })], { max: 7 });
add('Space invader', 23, 20, ['waves', [T, G, Y], { s: 4 }], [e('n:alien-monster', 11.5, 10, 20)], { max: 8 });
add('Earth', 24, 24, ['camo', [M, P, K], { s: 0.42 }], [star(Y, W, [3, 3], [20, 2], [2, 19], [21, 20]), e('n:globe-showing-europe-africa', 12, 12, 21)], { max: 9 });

// ---- things -------------------------------------------------------------------------------
add('Hot-air balloon', 22, 26, ['bands', [S, C, T, G], { at: [0.5, 0.7, 0.86, 1] }], [cloud(1, 8, 1.2), cloud(16, 16, 1.2), disc(11, 9.5, 8.6, R), ell(11, 9.5, 5.6, 8.6, Y), ell(11, 9.5, 2.4, 8.6, R), poly(O, [6.4, 16], [15.6, 16], [13, 19], [9, 19]), rect(9, 21, 4, 3, BR), rect(9, 19, 1, 2, K), rect(12, 19, 1, 2, K)], { max: 8 });
add('Pirate flag', 24, 22, ['waves', [S, B], { s: 4 }], [rect(1, 0, 2, 22, BR), rect(3, 2, 20, 16, K), e('n:skull-and-crossbones', 13, 10, 14, { only: [1, 2] }), rect(3, 2, 20, 1, R), rect(3, 17, 20, 1, R)], { max: 6 });
add('Teddy bear', 22, 24, ['quilt', [S, N, Y, W], { s: 5 }], [e('n:teddy-bear', 11, 12, 21)], { max: 8 });
add('Present', 22, 22, ['stripes', [G, W, R], { s: 2, dir: '/' }], [e('n:wrapped-gift', 11, 11, 20, { line: K })], { max: 7 });
add('Game pad', 25, 21, ['quilt', [P, M, S], { s: 5 }], [e('f:video-game', 12.5, 10.5, 23, { line: W })], { max: 8 });
add('Jack-o’-lantern', 23, 23, ['checks', [P, I], { s: 4 }], [e('n:jack-o-lantern', 11.5, 11.5, 22)], { max: 8 });
add('Double-decker', 24, 24, ['bands', [S, L, GY], { at: [0.5, 0.8, 1] }], [cloud(1, 3.5, 1.2), e('n:oncoming-bus', 12, 12.5, 21, { map: { 5: 3, 4: 3, 17: 3 } }), rect(0, 22, 24, 2, K), dot(W, [2, 22, 1], [3, 22], [9, 22], [10, 22], [16, 22], [17, 22], [22, 22])], { max: 8 });
add('Artist’s palette', 23, 22, ['stripes', [W, S], { s: 3, dir: 'v' }], [e('n:artist-palette', 11.5, 11, 22)], { max: 9 });
add('Treasure gem', 23, 21, ['rays', [K, P], { n: 16 }], [e('f:gem-stone', 11.5, 11, 21), star(Y, W, [3, 3], [20, 3], [3, 18], [20, 18])], { max: 7 });
add('Trumpet', 25, 21, ['zig', [R, MR], { s: 4, p: 6 }], [e('n:trumpet', 12.5, 10.5, 24)], { max: 7 });
add('Crystal ball', 22, 24, ['rays', [T, B, I], { n: 12 }], [star(Y, W, [3, 4], [18, 4]), e('n:crystal-ball', 11, 12, 20)], { max: 9 });
add('Umbrella', 24, 23, ['stripes', [B, S], { s: 2, dir: '/' }], [e('n:umbrella', 12, 11.5, 22, { line: W })], { max: 7 });
add('Kite', 24, 25, ['bands', [S, S, W, G], { at: [0.4, 0.66, 0.82, 1] }], [e('f:kite', 12, 12, 23)], { max: 8 });
add('Football', 22, 22, ['checks', [G, DG], { s: 4 }], [e('n:soccer-ball', 11, 11, 18)], { max: 6 });
add('Tulips', 22, 24, ['gingham', [C, Y, O], { s: 3 }], [e('n:tulip', 11, 12, 23, { line: DG })], { max: 7 });
add('Bouquet', 23, 25, ['stripes', [S, W, L], { s: 3, dir: '/' }], [e('n:bouquet', 11.5, 12.5, 23)], { max: 9 });
add('Fire engine', 26, 20, ['bands', [S, S], {}], [rect(0, 5, 6, 12, PE), rect(6, 2, 5, 15, B), rect(11, 6, 5, 11, C), rect(16, 1, 5, 16, T), rect(21, 4, 5, 13, P), rect(0, 16, 26, 4, GY), e('f:fire-engine', 13, 10.5, 23)], { max: 9 });
add('Tractor', 24, 22, ['bands', [S, Y, BR], { at: [0.45, 0.75, 1] }], [disc(4, 4, 2.4, O), e('n:tractor', 12, 11.5, 21)], { max: 8 });
add('Magic hat', 22, 23, ['swirl', [M, I, T], { n: 9 }], [e('n:top-hat', 11, 13, 19, { line: Y }), star(Y, W, [4, 4], [18, 5])], { max: 8 });
add('Maple leaf', 23, 23, ['camo', [O, Y, C], { s: 0.4 }], [e('n:maple-leaf', 11.5, 11.5, 22, { line: MR })], { max: 6 });
add('Clown', 22, 23, ['confetti', []], [e('n:clown-face', 11, 12, 21)], { max: 8 });
add('Phoenix', 24, 24, ['rays', [K, MR], { n: 14 }], [e('f:phoenix-bird', 12, 12, 23)], { max: 8 });
add('Dartboard', 23, 23, ['bricks', [K, BR, MR]], [e('n:bullseye', 11.5, 11.5, 21)], { max: 8 });
add('Sheriff', 23, 23, ['bands', [S, O, Y, BR], { at: [0.3, 0.55, 0.8, 1] }], [e('n:cowboy-hat-face', 11.5, 11.5, 21)], { max: 8 });
add('Snow globe', 22, 24, ['stripes', [R, G], { s: 3 }], [rect(5, 19, 12, 4, BR), disc(11, 11, 9.4, W), disc(11, 11, 8.4, S), ell(11, 17, 7, 3, W), e('n:evergreen-tree', 11, 11, 13), dot(W, [5, 8], [7, 5], [15, 5], [16, 9], [4, 12])], { max: 8 });

export const SCENES = list;
