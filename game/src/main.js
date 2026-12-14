// main.js — game state and keyboard turns. You are @. Climb nine regions,
// finish the seed's one quest at the summit, then survive the changed pass
// on the way back down. Death ends the run and reports its outcome.

import { makeWorld, stormPass, makeEnemy, regionAt, GEAR } from './world.js';
import { enemyPhase, planIntents, damageEnemy, hurtPlayer, tileAt, passable, hazardDamage, adjacent, dist } from './combat.js';
import { render, showEnd } from './render.js';
import { Rng } from './rng.js';

const els = {
  map: document.getElementById('map'), phase: document.getElementById('phase'),
  seedline: document.getElementById('seedline'), quest: document.getElementById('questcard'),
  stats: document.getElementById('statcard'), choice: document.getElementById('choice'),
  log: document.getElementById('log'), overlay: document.getElementById('overlay'),
  panel: document.getElementById('panel'),
};
const params = new URLSearchParams(location.search);
let state;

function newRun(seed) {
  const world = makeWorld(seed);
  state = {
    world, seed, rng: new Rng(seed + ':play'), turn: 0, kills: 0,
    phase: 'climb', over: null, deathBy: '', logs: [], lastAttacker: null,
    questProgress: 'Not yet — the summit (region 9) holds the answer.',
    player: {
      x: world.start.x, y: world.start.y, hp: 24, maxHp: 24, stamina: 6, maxStamina: 6,
      dmg: 3, level: 1, xp: 0, herbs: 1, stones: 3, gear: new Set(), guarding: false,
    },
    log(msg) { this.logs.unshift(msg); this.logs = this.logs.slice(0, 30); },
    questDone(msg) {
      if (this.phase === 'return') return;
      this.phase = 'return';
      this.questProgress = 'DONE — now return to <.';
      const buried = stormPass(this.world);
      let id = 900;
      for (const region of [7, 5, 3]) {
        const c = this.world.centres[region - 1];
        const wolf = makeEnemy(id++, 'w', c.x + 2, c.y, region);
        wolf.awake = true;
        this.world.enemies.push(wolf);
      }
      this.log(msg);
      this.log(`🌨 STORM! ${buried} trail tiles buried in snow *, the rope bridge has SNAPPED (x) — ford or freeze-cross the stream. Wind shoves you west. Fresh wolves descend.`);
    },
  };
  state.log('The mountain calls. One quest, one true clue, nine regions up — and the way back will not be the way you came.');
  planIntents(state);
  els.overlay.classList.remove('on');
  draw();
}

function draw() {
  render(state, els);
  if (state.over) showEnd(state, els);
}

function endTurn() {
  if (state.over) { draw(); return; }
  state.turn++;
  enemyPhase(state);
  const p = state.player;
  p.stamina = Math.min(p.maxStamina, p.stamina + 1);
  if (state.phase === 'return' && state.turn % 4 === 0 && !state.over) {
    if (passable(state.world, p.x - 1, p.y, p.gear) && !enemyAt(p.x - 1, p.y)) {
      p.x--; state.log('🌬 A gust shoves you one tile west.');
    } else state.log('🌬 Wind howls; you brace against the rock.');
  }
  p.guarding = false;
  draw();
}

const enemyAt = (x, y) => state.world.enemies.find(e => e.hp > 0 && e.x === x && e.y === y);

function strike(e) {
  const p = state.player;
  let dmg = p.dmg + (p.gear.has('axe') ? 2 : 0);
  const notes = [];
  if (tileAt(state.world, p.x, p.y) === '^') { dmg += 2; notes.push('high ground +2'); }
  if (e.kind === 'B' && p.gear.has('axe')) { dmg += 2; notes.push('axe bites the Beast +2'); }
  if (tileAt(state.world, e.x, e.y) === ',') { dmg += 1; notes.push('foe on scree +1'); }
  damageEnemy(state, e, dmg, `You strike${notes.length ? ' (' + notes.join(', ') + ')' : ''}`);
}

function tryMove(dx, dy) {
  if (state.over) return;
  const p = state.player;
  const nx = p.x + dx, ny = p.y + dy;
  const foe = enemyAt(nx, ny);
  if (foe) { strike(foe); endTurn(); return; }
  const tile = tileAt(state.world, nx, ny);
  if (tile === 'C' && !p.gear.has('rope')) {
    state.log('A sheer cliff C. Without climbing rope (region 5) there is no way up.');
    draw(); return;
  }
  if (!passable(state.world, nx, ny, p.gear)) {
    state.log(tile === 'x' ? 'The snapped bridge x hangs over the gorge. Find the ford.'
      : tile === 'T' ? 'Pines T block the way — the trail winds around.' : 'Rock #. The pass goes another way.');
    draw(); return;
  }
  p.x = nx; p.y = ny;
  // Gear gates danger, in the open:
  if (tile === '%' && !p.gear.has('crampons')) {
    hurtPlayer(state, 2, 'Bare boots on ice % (crampons, region 4, would prevent this)');
    if (passable(state.world, nx + dx, ny + dy, p.gear) && !enemyAt(nx + dx, ny + dy)) {
      p.x += dx; p.y += dy; state.log('You slide one tile further on the ice!');
    }
  } else if (tile === '%' ) state.log('Crampons bite the ice %. Safe footing.');
  if (tile === 'd' && !p.gear.has('lantern')) {
    if (state.rng.chance(0.5)) hurtPlayer(state, 1, 'Stumbling in the dark cave d (a lantern, region 2, would light it)');
    else state.log('Pitch dark d. Things move beyond arm’s reach…');
  }
  if (tile === '~') hurtPlayer(state, 1, 'The freezing stream ~ (the bridge = was kinder)');
  if (tile === '*') { p.stamina = Math.max(0, p.stamina - 1); }
  if (tile === '^') state.log('High ground ^: +2 damage from here, and charges must come uphill.');
  pickUp();
  questTile(tile);
  if (tile === '<' && state.phase === 'return' && !state.over) {
    state.over = 'won';
    state.log('Trailhead. You made it back down.');
  }
  endTurn();
}

function pickUp() {
  const p = state.player;
  for (const item of state.world.items) {
    if (item.taken || item.x !== p.x || item.y !== p.y) continue;
    item.taken = true;
    if (item.kind === 'herbs') { p.herbs++; state.log(`Picked up a Herb Bundle ! (Q heals 8; you carry ${p.herbs}).`); }
    else if (item.kind === 'stones') { p.stones += 2; state.log(`Pocketed loose stones o (T throws; you carry ${p.stones}).`); }
    else {
      p.gear.add(item.kind);
      state.log(`★ GEAR: ${GEAR[item.kind].name} ${GEAR[item.kind].glyph} — ${GEAR[item.kind].note}.`);
      if (item.kind === 'lantern') state.log('Lantern-light: the Dark Cave d is visible, and false altars cast no shadow.');
    }
  }
}

function questTile(tile) {
  const p = state.player;
  if (tile === '&' && state.world.questKind === 'relic' && state.phase === 'climb') {
    state.world.grid[p.y][p.x] = '.';
    state.questDone('★ You take the Sun Relic & from the shrine. It is warm as a held coal.');
  }
  if (tile === 'A' && state.world.questKind === 'curse' && state.phase === 'climb') {
    const isDecoy = state.world.decoys.some(d => d.x === p.x && d.y === p.y);
    if (isDecoy && p.gear.has('lantern')) {
      state.log('This altar casts NO shadow in lantern-light — a decoy, exactly as the clue said. The true altar is the centre one.');
    } else if (isDecoy) {
      hurtPlayer(state, 4, 'The decoy altar’s curse backlash (the clue warned: bring a lantern)');
      state.log('A decoy! The curse lashes out. The true altar still stands.');
    } else {
      state.world.grid[p.y][p.x] = '.';
      state.questDone('★ You smash the true curse altar A. The shadow it cast tears like cloth.');
    }
  }
}

function act(kind) {
  if (state.over) return;
  const p = state.player;
  const foes = state.world.enemies.filter(e => e.hp > 0 && adjacent(e, p));
  if (kind === 'guard') {
    p.guarding = true;
    state.log(p.gear.has('shield')
      ? 'You Guard behind the Kite Shield: no damage through, and attackers get countered.'
      : 'You Guard: incoming damage is halved. (A Kite Shield, region 7, would block it all.)');
  } else if (kind === 'shove') {
    if (!foes.length) { state.log('No foe adjacent to shove.'); draw(); return; }
    if (p.stamina < 2) { state.log('Too winded to shove (needs 2 stamina).'); draw(); return; }
    p.stamina -= 2;
    const e = foes[0];
    const dx = Math.sign(e.x - p.x), dy = Math.sign(e.y - p.y);
    const nx = e.x + dx, ny = e.y + dy;
    if (passable(state.world, nx, ny, new Set()) && !enemyAt(nx, ny)) {
      e.x = nx; e.y = ny;
      const hz = hazardDamage(tileAt(state.world, nx, ny), null);
      state.log(`You shove ${e.name} onto ${tileAt(state.world, nx, ny)}${hz ? ` — ${hz} hazard damage!` : '.'}`);
      if (hz) damageEnemy(state, e, hz, 'Bad ground');
      e.intent = 'prowl'; e.intentTiles = [];
    } else {
      damageEnemy(state, e, 2, `You slam ${e.name} into the rock behind it`);
    }
  } else if (kind === 'throw') {
    const targets = state.world.enemies.filter(e => e.hp > 0 && dist(e, p) <= 4)
      .sort((a, b) => dist(a, p) - dist(b, p));
    if (!targets.length) { state.log('No foe within stone range (4).'); draw(); return; }
    if (p.stones <= 0) { state.log('No stones left — pick up o on the trail.'); draw(); return; }
    p.stones--;
    damageEnemy(state, targets[0], 3, 'Thrown stone');
  } else if (kind === 'herb') {
    if (p.herbs <= 0) { state.log('No herb bundles left. Crows may have opinions.'); draw(); return; }
    p.herbs--;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    state.log(`You chew the bitter herbs: +8 HP (${p.hp}/${p.maxHp}).`);
  } else if (kind === 'wait') {
    state.log('You wait, breathing thin air, watching intents.');
    p.stamina = Math.min(p.maxStamina, p.stamina + 2);
  }
  endTurn();
}

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: null, l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: null,
};
document.addEventListener('keydown', (ev) => {
  const k = ev.key;
  if (k === 'N') { newRun(String(Math.floor(Math.random() * 900000) + 100000)); return; }
  if (k === 'R') { newRun(state.seed); return; }
  if (k === 'g' || k === 'G') return act('guard');
  if (k === 'H') return act('shove');
  if (k === 't' || k === 'T') return act('throw');
  if (k === 'q' || k === 'Q') return act('herb');
  if (k === '.' || k === ' ') { ev.preventDefault(); return act('wait'); }
  const dir = DIRS[k] ?? DIRS[k.toLowerCase()];
  if (k === 'h') return tryMove(-1, 0);
  if (dir) { ev.preventDefault(); tryMove(dir[0], dir[1]); }
});
els.map.addEventListener('click', (ev) => {
  const rect = els.map.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / (rect.width / 56));
  const y = Math.floor((ev.clientY - rect.top) / (rect.height / 31));
  const dx = Math.sign(x - state.player.x), dy = Math.sign(y - state.player.y);
  if (dx || dy) tryMove(dx, dy);
});

// Screenshot staging: ?shot=cover|encounter|return|end&seed=… puts the real
// game in that moment (same code, same rules) for honest renders.
function stage(shot) {
  const p = state.player;
  if (shot === 'encounter') {
    const goat = state.world.enemies.find(e => e.kind === 'g') || state.world.enemies[0];
    p.x = goat.x + 3; p.y = goat.y;
    p.gear.add('lantern'); p.gear.add('axe'); p.herbs = 2; p.stones = 4;
    goat.awake = true;
    const wolf = state.world.enemies.find(e => e.kind === 'w');
    if (wolf) { wolf.x = p.x - 2; wolf.y = p.y + 1; wolf.awake = true; }
    state.log('A Charge Goat paws the scree, lining up the ! charge lane. A wolf circles to flank.');
    state.log('Choice: step off the lane, Guard, shove the goat onto scree, or stone the wolf first.');
    planIntents(state);
  } else if (shot === 'return') {
    p.gear.add('crampons'); p.gear.add('lantern'); p.gear.add('axe'); p.gear.add('rope');
    p.hp = 15; p.level = 3; p.dmg = 5;
    const c = state.world.centres[5];
    p.x = c.x; p.y = c.y;
    state.questDone('★ The quest is done at the summit. Now the mountain answers.');
    state.log('The bridge you crossed is snapped (x); the stream froze to thin ice %; snow * buries the trail.');
  } else if (shot === 'end') {
    p.gear.add('crampons'); p.gear.add('lantern'); p.gear.add('axe'); p.gear.add('shield');
    p.level = 4; state.turn = 212; state.kills = 9; p.hp = 11;
    state.phase = 'return';
    state.over = 'won';
    state.log('Trailhead. You made it back down.');
  } else if (shot === 'cover') {
    const c = state.world.centres[2];
    p.x = c.x - 4; p.y = c.y;
    p.gear.add('lantern');
    state.log('Region 3: the rope bridge = over the freezing stream ~. Goats hold the far side.');
    for (const e of state.world.enemies) if (dist(e, p) <= 7) e.awake = true;
    planIntents(state);
  }
  draw();
}

newRun(params.get('seed') || '20261216');
if (params.get('shot')) stage(params.get('shot'));
