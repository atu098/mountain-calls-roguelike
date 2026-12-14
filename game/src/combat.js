// combat.js — turn-based fighting where an ordinary encounter is a real
// choice. Every enemy telegraphs its intent one turn ahead, so the player
// answers with positioning, Guard, Shove, a thrown stone, or plain steel:
//   g Charge Goat — winds up, then charges in a straight line (step aside,
//                   or shove it onto scree / ice / into the stream).
//   w Pass Wolf   — circles to flank; +2 damage if a packmate is adjacent
//                   (kill one fast, or back against rock so it cannot flank).
//   c Thief Crow  — dives to steal a herb bundle, then flees (throw a stone).
//   O Crag Ogre   — raises both fists over a 3x3 slam (leave the marked tiles,
//                   or Guard behind the Kite Shield and counter).
//   B Pass Beast  — alternates charge and slam; the Ice Axe and ^ high
//                   ground are the true clue's answer.

import { BLOCKED, W, H } from './world.js';

export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const adjacent = (a, b) => dist(a, b) <= 1 && (a.x !== b.x || a.y !== b.y);

export function tileAt(world, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return '#';
  return world.grid[y][x];
}

export function passable(world, x, y, gear) {
  const t = tileAt(world, x, y);
  if (t === 'C') return gear.has('rope');       // cliff: rope or nothing
  return !BLOCKED.has(t);
}

// Damage the ground itself deals when a creature is shoved or slides onto it.
export function hazardDamage(tile, gear) {
  if (tile === '~') return 3;                    // icy stream
  if (tile === '%') return gear && gear.has('crampons') ? 0 : 2;
  if (tile === ',') return 1;                    // scree tumble
  if (tile === 'x') return 4;                    // snapped bridge drop
  return 0;
}

// Decide (and telegraph) what each awake enemy will do next turn.
export function planIntents(state) {
  const { world, player } = state;
  for (const e of world.enemies) {
    e.intentTiles = [];
    if (e.hp <= 0) { e.intent = 'dead'; continue; }
    const d = dist(e, player);
    if (!e.awake && d <= 6) e.awake = true;
    if (!e.awake) { e.intent = 'prowl'; continue; }
    if (e.kind === 'g' || (e.kind === 'B' && state.turn % 2 === 0)) {
      const dx = Math.sign(player.x - e.x), dy = Math.sign(player.y - e.y);
      const aligned = (dx === 0 || dy === 0) && d >= 2 && d <= 5;
      if (aligned && e.intent !== 'charge') {
        e.intent = 'windup';
        for (let s = 1; s <= d; s++) e.intentTiles.push([e.x + dx * s, e.y + dy * s]);
        e.chargeDir = [dx, dy];
      } else if (e.intent === 'windup') e.intent = 'charge';
      else e.intent = adjacent(e, player) ? 'bite' : 'prowl';
    } else if (e.kind === 'O' || e.kind === 'B') {
      if (d <= 2 && e.intent !== 'slam') {
        e.intent = 'raise';
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
          e.intentTiles.push([player.x + dx, player.y + dy]);
        e.slamAt = { x: player.x, y: player.y };
      } else if (e.intent === 'raise') e.intent = 'slam';
      else e.intent = adjacent(e, player) ? 'bite' : 'prowl';
    } else if (e.kind === 'c') {
      e.intent = player.herbs > 0 && d <= 4 ? 'steal' : 'prowl';
    } else if (e.kind === 'w') {
      const pack = world.enemies.some(o => o !== e && o.kind === 'w' && o.hp > 0 && adjacent(o, player));
      e.intent = adjacent(e, player) ? (pack ? 'flank-bite' : 'bite') : 'circle';
    }
  }
}

function stepToward(state, e, tx, ty) {
  const { world, player } = state;
  const options = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const x = e.x + dx, y = e.y + dy;
    if (!passable(world, x, y, new Set())) continue;
    if (x === player.x && y === player.y) continue;
    if (world.enemies.some(o => o !== e && o.hp > 0 && o.x === x && o.y === y)) continue;
    options.push({ x, y, score: Math.max(Math.abs(tx - x), Math.abs(ty - y)) + state.rng.next() * 0.4 });
  }
  options.sort((a, b) => a.score - b.score);
  if (options.length) { e.x = options[0].x; e.y = options[0].y; }
}

export function hurtPlayer(state, amount, source) {
  const { player } = state;
  let dmg = amount;
  if (player.guarding) {
    dmg = player.gear.has('shield') ? 0 : Math.max(0, Math.ceil(amount / 2) - 1);
    state.log(`${source} hits your guard — ${dmg} damage gets through.`);
    if (player.gear.has('shield') && state.lastAttacker) {
      damageEnemy(state, state.lastAttacker, 3, 'Shield counter');
    }
  } else {
    state.log(`${source} hits you for ${dmg}.`);
  }
  player.hp -= dmg;
  if (player.hp <= 0) { player.hp = 0; state.over = 'dead'; state.deathBy = source; }
  return dmg;
}

export function damageEnemy(state, e, amount, how) {
  e.hp -= amount;
  e.awake = true;
  state.log(`${how}: ${e.name} takes ${amount} (${Math.max(0, e.hp)}/${e.maxHp} HP).`);
  if (e.hp <= 0) {
    state.kills++;
    state.player.xp += e.xp;
    state.log(`${e.name} is down. +${e.xp} XP.`);
    maybeLevelUp(state);
    if (e.kind === 'B') state.questDone('The Pass Beast is driven out — the pass is quiet.');
  }
}

export function maybeLevelUp(state) {
  const p = state.player;
  while (p.xp >= p.level * 6) {
    p.xp -= p.level * 6;
    p.level++;
    p.maxHp += 4;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    p.dmg += 1;
    state.log(`LEVEL UP! You are level ${p.level}: +4 max HP, +1 damage, wounds knit.`);
  }
}

// One full enemy phase, after the player has acted.
export function enemyPhase(state) {
  const { world, player } = state;
  for (const e of world.enemies) {
    if (e.hp <= 0 || state.over) continue;
    state.lastAttacker = e;
    const d = dist(e, player);
    if (!e.awake) {
      if (d <= 6) { e.awake = true; state.log(`${e.name} notices you!`); }
      continue;
    }
    if (e.intent === 'charge' && e.chargeDir) {
      const [dx, dy] = e.chargeDir;
      let hit = false;
      for (let s = 0; s < 5; s++) {
        const nx = e.x + dx, ny = e.y + dy;
        if (nx === player.x && ny === player.y) { hit = true; break; }
        if (!passable(world, nx, ny, new Set())) {
          damageEnemy(state, e, 3, `${e.name} crashes into rock`);
          break;
        }
        e.x = nx; e.y = ny;
        const hz = hazardDamage(tileAt(world, e.x, e.y), null);
        if (hz) { damageEnemy(state, e, hz, `${e.name} skids on bad ground`); break; }
      }
      if (hit) hurtPlayer(state, e.dmg + 2, `${e.name}'s charge`);
      else if (e.hp > 0) state.log(`${e.name} charges past — the telegraph saved you.`);
      e.intent = 'prowl';
    } else if (e.intent === 'slam' && e.slamAt) {
      if (Math.abs(player.x - e.slamAt.x) <= 1 && Math.abs(player.y - e.slamAt.y) <= 1) {
        hurtPlayer(state, e.dmg + 2, `${e.name}'s slam`);
      } else state.log(`${e.name} slams empty snow. You read the raised fists.`);
      e.intent = 'prowl';
    } else if (e.intent === 'steal') {
      if (adjacent(e, player) && player.herbs > 0) {
        player.herbs--;
        state.log(`Thief Crow snatches a herb bundle! (${player.herbs} left)`);
        stepToward(state, e, e.x + (e.x - player.x) * 3, e.y - 3);
      } else stepToward(state, e, player.x, player.y);
    } else if (adjacent(e, player)) {
      const flank = e.intent === 'flank-bite' ? 2 : 0;
      hurtPlayer(state, e.dmg + flank, e.name + (flank ? ' (flanking!)' : ''));
    } else {
      // Wolves circle toward the far side of the player to set up a flank.
      const tx = e.kind === 'w' ? player.x + Math.sign(e.x - player.x || 1) : player.x;
      const ty = e.kind === 'w' ? player.y + Math.sign(e.y - player.y || 1) : player.y;
      stepToward(state, e, tx, ty);
      if (adjacent(e, player) && e.kind !== 'c') {
        hurtPlayer(state, e.dmg, e.name);
      }
    }
  }
  planIntents(state);
}

// The choice panel text: what threatens you right now, and your real options.
export function threatSummary(state) {
  const { world, player } = state;
  const threats = world.enemies.filter(e => e.hp > 0 && e.awake && dist(e, player) <= 6);
  if (!threats.length) {
    return `<h2>THE WAY AHEAD</h2>Follow the trail <b>.</b> through regions 1→9. ` +
      `Gear gates danger: <b>%</b> ice wants crampons, <b>d</b> dark wants a lantern, ` +
      `<b>C</b> cliff wants rope. Enemies telegraph intent with <b>!</b> tiles.`;
  }
  const lines = threats.map(e => {
    const what = {
      windup: 'winds up a CHARGE along the ! line — step off it or shove it',
      raise: 'raises both fists over the ! tiles — leave, or Guard with shield',
      'flank-bite': 'FLANKS you (+2 dmg) — break the pack or hug rock',
      steal: 'dives for your herbs — throw a stone (T) or strike first',
      circle: 'circles to flank — back to a wall, or meet it on ^ high ground',
      bite: 'will bite — strike, Guard (G), or shove (H) it onto bad ground',
      prowl: 'closes in — take ^ high ground (+2 dmg) before it arrives',
      charge: 'CHARGES now!', slam: 'SLAMS now!',
    }[e.intent] || 'watches you';
    return `<b>${e.glyph} ${e.name}</b> (${e.hp} HP) ${what}.`;
  });
  return `<h2>⚔ ENCOUNTER — YOUR CHOICE</h2>` + lines.join('<br>') +
    `<br>Move into foe = strike · <b>G</b> guard · <b>H</b> shove · <b>T</b> stone (${player.stones}) · <b>Q</b> herb (${player.herbs})`;
}
