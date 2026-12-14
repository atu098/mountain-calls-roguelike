// world.js — builds the seeded mountain pass: nine connected regions in a
// serpentine climb from the trailhead (region 1) to the summit (region 9),
// exactly one quest per seed, one true clue, and gear that gates the danger
// ahead (crampons for ice, a lantern for the dark cave, rope for the cliff).

import { Rng } from './rng.js';

export const W = 56;
export const H = 31;

export const REGION_NAMES = [
  'Trailhead Pines', 'Lantern Hollow', 'The Rope Bridge', 'Goat Scree',
  'The Long Traverse', 'Icefall Steps', 'Wolf Col', 'The Dark Cave',
  'Summit Shrine',
];

export const GEAR = {
  lantern:  { glyph: '(', name: 'Lantern',  note: 'lights the Dark Cave; reveals the true altar' },
  axe:      { glyph: '/', name: 'Ice Axe',  note: '+2 damage; bites the Beast hard' },
  crampons: { glyph: ']', name: 'Crampons', note: 'cross ice % safely, no slide, no cuts' },
  rope:     { glyph: '+', name: 'Climbing Rope', note: 'scale cliff C shortcuts' },
  shield:   { glyph: ')', name: 'Kite Shield', note: 'Guard blocks all and counters' },
  herbs:    { glyph: '!', name: 'Herb Bundle', note: 'Q: heal 8 HP' },
};

export const QUESTS = {
  relic: {
    title: 'RECOVER THE RELIC',
    goal: 'Take the Sun Relic & from the Summit Shrine, then return to <.',
    clue: 'True clue: “Ice guards the shrine. Crampons wait in a side alcove of region 4, Goat Scree — do not climb barefoot.”',
    keyGear: 'crampons',
  },
  curse: {
    title: 'BREAK THE CURSE',
    goal: 'Smash the true curse altar A at the summit, then return to <.',
    clue: 'True clue: “Three altars stand at the summit; only the one that casts a shadow in lantern-light is real. The Lantern hangs in region 2.”',
    keyGear: 'lantern',
  },
  beast: {
    title: 'DRIVE OUT THE BEAST',
    goal: 'Slay the Pass Beast B at the summit, then return to <.',
    clue: 'True clue: “The Beast fears iron and high ground. An Ice Axe lies in region 3; strike it from ^ tiles and shove it onto scree.”',
    keyGear: 'axe',
  },
};

// Serpentine region number 1..9: bottom row left→right, middle right→left,
// top row left→right, so the climb snakes up the face of the mountain.
export function regionAt(x, y) {
  const col = Math.min(2, Math.floor(x / (W / 3)));
  const rowFromBottom = Math.min(2, Math.floor((H - 1 - y) / (H / 3)));
  const order = rowFromBottom === 1 ? 2 - col : col;
  return rowFromBottom * 3 + order + 1;
}

export const BLOCKED = new Set(['#', 'T', 'C', 'x']);
export const key = (x, y) => x + ',' + y;

export function makeWorld(seed) {
  const rng = new Rng(seed);
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const r = rng.next();
      // Quiet background so the carved trail reads at a glance; tactical
      // ground (^ high, , scree) lives on the trail itself, not everywhere.
      row.push(r < 0.78 ? '#' : 'T');
    }
    grid.push(row);
  }
  const set = (x, y, c) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) grid[y][x] = c; };
  const carve = (x, y, c = '.') => { set(x, y, c); set(x + 1, y, c); set(x, y + 1, c); };

  // Waypoints: one per region, in climb order, jittered by the seed.
  const centres = [];
  for (let region = 1; region <= 9; region++) {
    const rowFromBottom = Math.floor((region - 1) / 3);
    const order = (region - 1) % 3;
    const col = rowFromBottom === 1 ? 2 - order : order;
    centres.push({
      x: Math.floor((col + 0.5) * (W / 3)) + rng.range(-3, 3),
      y: H - 1 - Math.floor((rowFromBottom + 0.5) * (H / 3)) + rng.range(-2, 2),
      region,
    });
  }
  // Carve the pass itself: an L-shaped trail linking every region centre.
  const pathTiles = [];
  for (let i = 0; i < centres.length - 1; i++) {
    let { x, y } = centres[i];
    const t = centres[i + 1];
    while (x !== t.x) { carve(x, y); pathTiles.push([x, y]); x += Math.sign(t.x - x); }
    while (y !== t.y) { carve(x, y); pathTiles.push([x, y]); y += Math.sign(t.y - y); }
    carve(x, y); pathTiles.push([x, y]);
  }
  // Side alcoves: short spurs off the trail where gear and herbs hide.
  const alcoves = [];
  for (let i = 0; i < 14; i++) {
    let [x, y] = rng.pick(pathTiles);
    const dx = rng.pick([-1, 0, 1]), dy = dx === 0 ? rng.pick([-1, 1]) : 0;
    for (let s = 0; s < rng.range(2, 4); s++) { x += dx; y += dy; carve(x, y, rng.chance(0.3) ? '^' : '.'); }
    alcoves.push({ x, y, region: regionAt(x, y) });
  }
  // Scatter tactical ground along the trail: high ground, scree, snow.
  for (const [x, y] of pathTiles) {
    const r = rng.next();
    if (r < 0.07) set(x, y, '^');
    else if (r < 0.13) set(x, y, ',');
    else if (r < 0.17) set(x, y, '*');
  }

  const start = { ...centres[0] };
  const summit = { ...centres[8] };
  set(start.x, start.y, '<');
  // Summit shrine clearing.
  for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) set(summit.x + dx, summit.y + dy, '.');
  set(summit.x, summit.y, questKind === 'relic' ? '&' : questKind === 'curse' ? 'A' : '.');
  const decoys = questKind === 'curse'
    ? [{ x: summit.x - 3, y: summit.y - 1 }, { x: summit.x + 3, y: summit.y - 1 }] : [];
  for (const d of decoys) set(d.x, d.y, 'A');

  // Gated danger, placed on the trail so gear choices matter:
  // region 3 stream + bridge, region 6 icefall, region 8 dark cave, cliff shortcuts.
  const inRegion = (region) => pathTiles.filter(([x, y]) => regionAt(x, y) === region);
  const paintBand = (region, glyph, count) => {
    const tiles = rng.shuffle(inRegion(region));
    const painted = [];
    for (const [x, y] of tiles.slice(0, count)) { set(x, y, glyph); painted.push([x, y]); }
    return painted;
  };
  const bridgeTiles = paintBand(3, '=', 5);
  for (const [x, y] of inRegion(3)) if (grid[y][x] === '.') set(x, y, rng.chance(0.5) ? '~' : '.');
  const iceTiles = paintBand(6, '%', 16);
  paintBand(8, 'd', 18);           // dark cave floor: blind without a lantern
  paintBand(7, '*', 10);           // wolf col snow
  const cliffs = [];
  for (const region of [4, 5, 7]) {
    const spot = rng.pick(inRegion(region).length ? inRegion(region) : pathTiles);
    set(spot[0] + 2, spot[1] - 2, 'C'); cliffs.push([spot[0] + 2, spot[1] - 2]);
  }
  set(start.x, start.y, '<');
  set(summit.x, summit.y, questKind === 'relic' ? '&' : questKind === 'curse' ? 'A' : '.');

  // Gear: the quest's key gear sits early enough to find, the rest spread out.
  const gearSpots = { lantern: 2, axe: 3, crampons: 4, rope: 5, shield: 7 };
  const items = [];
  for (const [kind, region] of Object.entries(gearSpots)) {
    // The clue names a region, so the gear must truly be in that region:
    // prefer a side alcove there, else a trail tile there — never elsewhere.
    const spots = alcoves.filter(a => a.region === region);
    if (spots.length) {
      const spot = rng.pick(spots);
      items.push({ kind, x: spot.x, y: spot.y, taken: false });
    } else {
      const tiles = inRegion(region);
      const t = tiles.length ? rng.pick(tiles) : [centres[region - 1].x, centres[region - 1].y];
      items.push({ kind, x: t[0], y: t[1], taken: false });
    }
  }
  for (let i = 0; i < 6; i++) {
    const spot = rng.pick(alcoves);
    items.push({ kind: 'herbs', x: spot.x + rng.range(-1, 1), y: spot.y, taken: false });
  }
  for (let i = 0; i < 5; i++) { // loose stones to throw
    const [x, y] = rng.pick(pathTiles);
    items.push({ kind: 'stones', x, y, taken: false });
  }

  // Enemies scale with altitude; kinds teach different tactical answers.
  const kindsByRegion = [
    [], ['c'], ['g'], ['g', 'c'], ['w', 'g'], ['w', 'O'], ['w', 'w'], ['O', 'c'], ['O', 'w'],
  ];
  const enemies = [];
  let id = 1;
  for (let region = 2; region <= 9; region++) {
    const tiles = rng.shuffle(inRegion(region));
    const kinds = kindsByRegion[region - 1];
    kinds.forEach((kind, i) => {
      const t = tiles[(i * 7 + 3) % Math.max(1, tiles.length)] || [centres[region - 1].x, centres[region - 1].y];
      enemies.push(makeEnemy(id++, kind, t[0], t[1], region));
    });
  }
  if (questKind === 'beast') enemies.push(makeEnemy(id++, 'B', summit.x, summit.y, 9));

  return {
    seed, questKind, grid, centres, start, summit, decoys, items, enemies,
    bridgeTiles, iceTiles, cliffs, rng,
  };
}

export function makeEnemy(id, kind, x, y, region) {
  const table = {
    c: { name: 'Thief Crow', hp: 4, dmg: 1, xp: 1 },
    g: { name: 'Charge Goat', hp: 7, dmg: 3, xp: 2 },
    w: { name: 'Pass Wolf', hp: 8, dmg: 2, xp: 2 },
    O: { name: 'Crag Ogre', hp: 15, dmg: 4, xp: 4 },
    B: { name: 'THE PASS BEAST', hp: 30, dmg: 5, xp: 10 },
  };
  const base = table[kind];
  const bonus = Math.floor((region - 1) / 3);
  return {
    id, kind, x, y, region, name: base.name, glyph: kind,
    hp: base.hp + bonus * 2, maxHp: base.hp + bonus * 2,
    dmg: base.dmg + (kind === 'B' ? 0 : bonus), xp: base.xp,
    intent: 'prowl', intentTiles: [], awake: kind === 'B',
  };
}

// The return journey: the storm rewrites the pass. Snow buries the trail,
// the rope bridge snaps (ford the stream instead), wind shoves you west,
// and fresh wolves come down to meet whoever is carrying the quest home.
export function stormPass(world) {
  const { grid, rng } = world;
  let buried = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (grid[y][x] === '.' && rng.chance(0.34)) { grid[y][x] = '*'; buried++; }
    if (grid[y][x] === ',' && rng.chance(0.5)) grid[y][x] = '%';
  }
  for (const [x, y] of world.bridgeTiles) grid[y][x] = 'x'; // snapped bridge
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (grid[y][x] === '~' && rng.chance(0.6)) grid[y][x] = '%'; // stream freezes thin
  }
  set2(grid, world.start.x, world.start.y, '<');
  return buried;
}
function set2(grid, x, y, c) { grid[y][x] = c; }
