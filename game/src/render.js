// render.js — draws the pass as coloured ASCII and keeps the quest, the
// true clue, the gear and the threat readable at a glance. Region numbers
// sit in each region's corner so the nine-region climb reads instantly.

import { W, H, REGION_NAMES, GEAR, QUESTS, regionAt, key } from './world.js';
import { threatSummary } from './combat.js';

const TILE_STYLE = {
  '#': ['#', '#2b3d52'], 'T': ['T', '#2f7d4f'], '.': ['.', '#c8d6e2'],
  ',': [',', '#c2a15c'], '^': ['^', '#e8c97a'], '~': ['~', '#4db6e2'],
  '=': ['=', '#c98d4b'], '%': ['%', '#bfe8ff'], 'd': ['d', '#5b4a7a'],
  '*': ['*', '#ffffff'], 'C': ['C', '#d98a4b'], 'x': ['x', '#d9534f'],
  '<': ['<', '#9fd3a8'], '&': ['&', '#ffd700'], 'A': ['A', '#c792ff'],
};
const ENEMY_STYLE = { c: '#d7d7d7', g: '#f0ad4e', w: '#ff7b72', O: '#ff9e64', B: '#ff3860' };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function render(state, els) {
  const { world, player } = state;
  const intentTiles = new Set();
  for (const e of world.enemies) if (e.hp > 0) for (const [x, y] of e.intentTiles) intentTiles.add(key(x, y));
  const dark = !player.gear.has('lantern');
  const itemAt = new Map(world.items.filter(i => !i.taken).map(i => [key(i.x, i.y), i]));
  const enemyAt = new Map(world.enemies.filter(e => e.hp > 0).map(e => [key(e.x, e.y), e]));
  const regionCorners = new Map();
  for (let r = 1; r <= 9; r++) {
    const c = world.centres[r - 1];
    regionCorners.set(key(c.x - 7, c.y - 4), String(r));
  }

  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = key(x, y);
      const tile = world.grid[y][x];
      if (x === player.x && y === player.y) {
        html += `<span style="color:#ffe600;background:#5a4a00;font-weight:bold">@</span>`;
        continue;
      }
      const enemy = enemyAt.get(k);
      const hiddenInDark = tile === 'd' && dark && Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) > 2;
      if (enemy && !hiddenInDark) {
        const bg = intentTiles.has(k) ? 'background:#6e1423;' : '';
        html += `<span style="color:${ENEMY_STYLE[enemy.kind]};${bg}font-weight:bold">${enemy.glyph}</span>`;
        continue;
      }
      if (intentTiles.has(k)) {
        html += `<span style="color:#fff;background:#a11d33;font-weight:bold">!</span>`;
        continue;
      }
      const item = itemAt.get(k);
      if (item && !hiddenInDark) {
        const glyph = item.kind === 'stones' ? 'o' : GEAR[item.kind].glyph;
        html += `<span style="color:#7CFC98;font-weight:bold">${esc(glyph)}</span>`;
        continue;
      }
      if (regionCorners.has(k) && (tile === '#' || tile === 'T')) {
        html += `<span style="color:#6ea8d8;font-weight:bold">${regionCorners.get(k)}</span>`;
        continue;
      }
      if (hiddenInDark) { html += `<span style="color:#2c2438">?</span>`; continue; }
      const [glyph, color] = TILE_STYLE[tile] || [tile, '#fff'];
      const dim = state.phase === 'return' && tile === '*' ? ';opacity:.85' : '';
      html += `<span style="color:${color}${dim}">${esc(glyph)}</span>`;
    }
    html += '\n';
  }
  els.map.innerHTML = html;

  const region = regionAt(player.x, player.y);
  const quest = QUESTS[world.questKind];
  els.phase.textContent = state.over ? 'RUN OVER'
    : state.phase === 'return' ? '🌨 THE RETURN — STORM!'
    : 'THE CLIMB — regions 1 → 9';
  els.seedline.innerHTML = `Seed <b>${esc(String(world.seed))}</b> · Turn ${state.turn}`;
  els.quest.innerHTML =
    `<h2>REGION ${region} OF 9 — ${REGION_NAMES[region - 1].toUpperCase()}</h2>` +
    `<div class="quest">${quest.title}</div><div>${quest.goal}</div>` +
    `<div class="clue">${quest.clue}</div>` +
    (state.phase === 'return'
      ? `<div style="color:#ffd479"><b>Quest done!</b> Get back to the trailhead &lt; in region 1 — the pass has changed.</div>`
      : `<div>Progress: ${state.questProgress}</div>`);
  const gearChips = Object.entries(GEAR).map(([kind, g]) => {
    const have = kind === 'herbs' ? player.herbs > 0 : player.gear.has(kind);
    const label = kind === 'herbs' ? `${g.glyph} ${g.name} ×${player.herbs}` : `${g.glyph} ${g.name}`;
    return `<span class="${have ? '' : 'miss'}" title="${g.note}">${esc(label)}</span>`;
  }).join('');
  els.stats.innerHTML =
    `<h2>@ ADVENTURER — LEVEL ${player.level}</h2>` +
    `HP ${player.hp}/${player.maxHp}` +
    `<div class="bar"><i id="hpbar" style="width:${100 * player.hp / player.maxHp}%"></i></div>` +
    `Stamina ${player.stamina}/${player.maxStamina} · Stones o ×${player.stones} · XP ${player.xp}` +
    `<div class="bar"><i id="stbar" style="width:${100 * player.stamina / player.maxStamina}%"></i></div>` +
    `<div class="gear">${gearChips}</div>` +
    `<div style="color:#8fb6d9">Legend: @ you · g goat · w wolf · c crow · O ogre · ^ high · % ice · d dark · C cliff · = bridge</div>`;
  els.choice.innerHTML = threatSummary(state);
  els.log.innerHTML = '<h2>LOG</h2>' + state.logs.slice(0, 5).map(l => `<div>${esc(l)}</div>`).join('');
}

export function showEnd(state, els) {
  const won = state.over === 'won';
  const quest = QUESTS[state.world.questKind];
  els.overlay.classList.add('on');
  els.panel.innerHTML =
    `<h2>${won ? '🏆 THE MOUNTAIN LETS YOU GO' : '💀 THE MOUNTAIN KEEPS YOU'}</h2>` +
    `<p>${won
      ? `You completed “${quest.title}” and walked back down through the storm to the trailhead.`
      : `Death ends the run: ${esc(state.deathBy || 'the pass')} finished you in region ${regionAt(state.player.x, state.player.y)} (${REGION_NAMES[regionAt(state.player.x, state.player.y) - 1]}).`}</p>` +
    `<div class="stats">Outcome: ${won ? 'QUEST COMPLETE — RETURNED ALIVE' : 'DIED ON THE PASS'}\n` +
    `Seed ${esc(String(state.world.seed))} · Quest: ${quest.title}\n` +
    `Turns ${state.turn} · Level ${state.player.level} · Foes down ${state.kills}\n` +
    `Gear carried: ${[...state.player.gear].map(g => GEAR[g].name).join(', ') || 'none'}</div>` +
    `<p class="hint">Press <b>N</b> for a new seed — a new pass, a new quest — or <b>R</b> to retry this seed.</p>`;
}
