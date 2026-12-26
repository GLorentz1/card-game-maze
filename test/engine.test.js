#!/usr/bin/env node
/**
 * Unit test suite, percolation benchmark & full 30-rule activation matrix (2×2–5×5) for Dead End Deck (v7.2).
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const deckJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'deck.json'), 'utf8'));
const deckJs = require('../deck-data.js');
const Engine = require('../engine.js');
const { legend } = deckJson;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(err.stack || err.message);
    process.exitCode = 1;
  }
}

function makeBoardCards(size = 2, fill = 'FLOOR', overrides = {}) {
  const cards = [];
  for (let cr = 0; cr < size; cr++) {
    for (let cc = 0; cc < size; cc++) {
      const tiles = [];
      for (let lr = 0; lr < 3; lr++) {
        const row = [];
        for (let lc = 0; lc < 3; lc++) {
          const r = cr * 3 + lr;
          const c = cc * 3 + lc;
          const key = `${r},${c}`;
          row.push(overrides[key] !== undefined ? overrides[key] : fill);
        }
        tiles.push(row);
      }
      cards.push({ id: `T${cr}${cc}`, name: `Test ${cr},${cc}`, tiles });
    }
  }
  return cards;
}

function resolve(overrides = {}, fill = 'FLOOR', size = 2) {
  return Engine.resolveBoard(makeBoardCards(size, fill, overrides), size, legend);
}

console.log('\n=== 1. Deck Integrity & Ordering Tests ===');

test('deck.json and deck-data.js match identically', () => {
  assert.deepStrictEqual(deckJs, deckJson);
});

test('30 legend entries (with directional Unicorn #24 and Mimic last #30) in strict order', () => {
  const entries = Object.values(legend);
  assert.strictEqual(entries.length, 30);
  const byCat = { TERRAIN: 0, ITEM: 0, HERO: 0, CREATURE: 0 };
  for (const e of entries) {
    byCat[e.category] = (byCat[e.category] || 0) + 1;
  }
  assert.strictEqual(byCat.TERRAIN, 4);
  assert.strictEqual(byCat.ITEM, 2);
  assert.strictEqual(byCat.HERO, 5);
  assert.strictEqual(byCat.CREATURE, 19);

  assert.ok(!legend.LAVA && !legend.BRIDGE && !legend.PIRATE_SHIP, 'LAVA, BRIDGE, and PIRATE_SHIP must be removed');
  assert.ok(legend.SPORES && legend.ROGUE && legend.UNICORN, 'SPORES, ROGUE, and UNICORN must be present');

  const orders = entries.map((e) => e.resolveOrder).sort((a, b) => a - b);
  assert.deepStrictEqual(orders, Array.from({ length: 30 }, (_, i) => i + 1));

  assert.strictEqual(legend.UNICORN.resolveOrder, 24);
  assert.strictEqual(legend.MIMIC.resolveOrder, 30);
  assert.strictEqual(legend.MIMIC.stepGroup, 6);
  assert.strictEqual(legend.CLERIC.resolveOrder, 29);

  // Dependency order assertions
  assert.ok(legend.SHADOW.resolveOrder < legend.TORCH.resolveOrder, 'Shadow before Torch');
  assert.ok(legend.VAMPIRE.resolveOrder < legend.TORCH.resolveOrder, 'Vampire before Torch');
  assert.ok(legend.RUBBLE.resolveOrder < legend.SPORES.resolveOrder, 'Rubble before Spores');
  assert.ok(legend.MEDUSA.resolveOrder < legend.MIRROR.resolveOrder, 'Medusa before Mirror');
  assert.ok(legend.GHOST.resolveOrder < legend.MIRROR.resolveOrder, 'Ghost before Mirror');
  assert.ok(legend.GOBLIN.resolveOrder < legend.KNIGHT.resolveOrder, 'Goblin before Knight');
  assert.ok(legend.RAT.resolveOrder < legend.KNIGHT.resolveOrder, 'Rat before Knight');
  assert.ok(legend.SKELETON.resolveOrder < legend.KNIGHT.resolveOrder, 'Skeleton before Knight');
  assert.ok(legend.SLIME.resolveOrder < legend.KNIGHT.resolveOrder, 'Slime before Knight');
  for (const h of ['KNIGHT', 'PALADIN', 'BARD', 'DRUID', 'CLERIC']) {
    assert.ok(legend.SPORES.resolveOrder < legend[h].resolveOrder, `Spores before ${h}`);
    assert.ok(legend.ROGUE.resolveOrder < legend[h].resolveOrder, `Rogue before ${h}`);
    assert.ok(legend.DRAGON.resolveOrder < legend[h].resolveOrder, `Dragon before ${h}`);
    assert.ok(legend.CYCLOPS.resolveOrder < legend[h].resolveOrder, `Cyclops before ${h}`);
    assert.ok(legend.MIND_FLAYER.resolveOrder < legend[h].resolveOrder, `Mind Flayer before ${h}`);
    assert.ok(legend[h].resolveOrder < legend.MIMIC.resolveOrder, `${h} before Mimic`);
  }
});

test('200 unique card faces (100 double-sided pairs), all 30 types, sparse Rubble, all 4 Medusa & Unicorn dirs, >=60% unpaired Orc/Dwarf', () => {
  const ids = new Set();
  const sigs = new Set();
  const names = new Set();
  const pairSides = new Map();
  const seen = new Set();
  const medDirs = { N: 0, E: 0, S: 0, W: 0 };
  const uniDirs = { N: 0, E: 0, S: 0, W: 0 };
  let rubble = 0;
  let totalOrc = 0, pairedOrc = 0, totalDwarf = 0, pairedDwarf = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  assert.strictEqual(deckJson.cards.length, 200, 'Expected 200 card faces');
  for (const card of deckJson.cards) {
    assert.ok(!ids.has(card.id), `Duplicate card id ${card.id}`);
    ids.add(card.id);
    assert.ok(!names.has(card.name), `Duplicate card name ${card.name}`);
    names.add(card.name);
    const sig = card.tiles.flat().join(',');
    assert.ok(!sigs.has(sig), `Duplicate card layout on ${card.id} (${card.name})`);
    sigs.add(sig);
    assert.ok(card.pairId >= 1 && card.pairId <= 100, `Invalid pairId on ${card.id}: ${card.pairId}`);
    assert.ok(card.side === 'A' || card.side === 'B', `Invalid side on ${card.id}: ${card.side}`);
    if (!pairSides.has(card.pairId)) pairSides.set(card.pairId, new Set());
    pairSides.get(card.pairId).add(card.side);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const parsed = Engine.parseTileSpec(card.tiles[r][c]);
        assert.ok(legend[parsed.type], `Unknown ${parsed.type}`);
        seen.add(parsed.type);
        if (parsed.type === 'RUBBLE') rubble++;
        if (parsed.type === 'MEDUSA') medDirs[parsed.dir]++;
        if (parsed.type === 'UNICORN') uniDirs[parsed.dir]++;
        if (parsed.type === 'ORC') {
          totalOrc++;
          if (dirs.some(([dr, dc]) => card.tiles[r + dr]?.[c + dc] === 'DWARF')) pairedOrc++;
        }
        if (parsed.type === 'DWARF') {
          totalDwarf++;
          if (dirs.some(([dr, dc]) => card.tiles[r + dr]?.[c + dc] === 'ORC')) pairedDwarf++;
        }
      }
    }
  }
  assert.strictEqual(ids.size, 200);
  assert.strictEqual(sigs.size, 200);
  assert.strictEqual(pairSides.size, 100);
  for (const [pid, sides] of pairSides.entries()) {
    assert.ok(sides.has('A') && sides.has('B') && sides.size === 2, `pairId ${pid} missing A/B sides`);
  }
  assert.strictEqual(seen.size, 30);
  assert.ok(rubble <= 180, `Expected sparse Rubble <=180 (10%), got ${rubble}`);
  assert.ok(medDirs.N > 0 && medDirs.E > 0 && medDirs.S > 0 && medDirs.W > 0, `Medusa dirs: ${JSON.stringify(medDirs)}`);
  assert.ok(uniDirs.N > 0 && uniDirs.E > 0 && uniDirs.S > 0 && uniDirs.W > 0, `Unicorn dirs: ${JSON.stringify(uniDirs)}`);
  assert.ok(((totalOrc - pairedOrc) / totalOrc) >= 0.6, `Orc unpaired below 60%`);
  assert.ok(((totalDwarf - pairedDwarf) / totalDwarf) >= 0.6, `Dwarf unpaired below 60%`);
});

test('All 200 card faces are valid as Start and Exit cards (no Mind Flayer at (0,1)/(0,2))', () => {
  const floorCard = {
    id: 'FL',
    name: 'Floor',
    tiles: [['FLOOR', 'FLOOR', 'FLOOR'], ['FLOOR', 'FLOOR', 'FLOOR'], ['FLOOR', 'FLOOR', 'FLOOR']]
  };
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const card of deckJson.cards) {
    assert.notStrictEqual(Engine.parseTileSpec(card.tiles[0][1]).type, 'MIND_FLAYER');
    assert.notStrictEqual(Engine.parseTileSpec(card.tiles[0][2]).type, 'MIND_FLAYER');

    const startRes = Engine.resolveBoard([card, floorCard, floorCard, floorCard], 2, legend);
    const sVis = new Set(['0,0']);
    const sQ = [[0, 0]];
    let sOk = false;
    while (sQ.length) {
      const [r, c] = sQ.shift();
      if (r === 2 || c === 2) { sOk = true; break; }
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
        const k = `${nr},${nc}`;
        if (sVis.has(k) || !Engine.isWalkable(startRes.grid[nr][nc])) continue;
        sVis.add(k); sQ.push([nr, nc]);
      }
    }
    assert.ok(sOk, `${card.id} (${card.name}) invalid as Start card`);

    const exitRes = Engine.resolveBoard([floorCard, floorCard, floorCard, card], 2, legend);
    const eVis = new Set(['5,5']);
    const eQ = [[5, 5]];
    let eOk = false;
    while (eQ.length) {
      const [r, c] = eQ.shift();
      if (r === 3 || c === 3) { eOk = true; break; }
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr < 3 || nr > 5 || nc < 3 || nc > 5) continue;
        const k = `${nr},${nc}`;
        if (eVis.has(k) || !Engine.isWalkable(exitRes.grid[nr][nc])) continue;
        eVis.add(k); eQ.push([nr, nc]);
      }
    }
    assert.ok(eOk, `${card.id} (${card.name}) invalid as Exit card`);
  }
});

console.log('\n=== 2. Core, Scaling, Spores, Rogue & Mimic-Last Tests (v7.2) ===');

test('ROGUE ambush strikes up to 2 tiles along all 4 diagonals (stopped by Wall, ignores Always-SAFE & Mimic)', () => {
  const res = resolve({
    '2,2': 'ROGUE',
    '1,1': 'RUBBLE',
    '1,3': 'WALL',
    '0,4': 'RUBBLE', // blocked by Wall at (1,3)
    '3,3': 'RUBBLE',
    '4,4': 'RUBBLE',
    '3,1': 'TORCH',  // Always-SAFE
    '4,0': 'MIMIC',  // dormant Mimic -> ignored by Rogue in Step 3
    '4,1': 'FLOOR'   // safe right neighbor? No, col 0 copies col 1 (FLOOR safe)
  });
  assert.strictEqual(res.grid[2][2].safe, false, 'Rogue is DEADLY');
  assert.strictEqual(res.grid[1][1].safe, false, 'NW1 struck by Rogue');
  assert.strictEqual(res.grid[1][1].rogueStrike, true);
  assert.strictEqual(res.grid[0][4].safe, true, 'Wall blocks NE2 ambush');
  assert.strictEqual(res.grid[3][3].safe, false, 'SE1 struck by Rogue');
  assert.strictEqual(res.grid[4][4].safe, false, 'SE2 struck by Rogue');
  assert.strictEqual(res.grid[3][1].safe, true, 'Torch stays Always-SAFE');
  assert.strictEqual(res.grid[4][0].rogueStrike, false, 'Dormant Mimic not marked rogueStrike');
});

test('SPORES spreads orthogonally through connected Rubble chains, stops at non-Rubble, Paladin/Bard ignore Spores tile, Druid purifies both', () => {
  const res = resolve({
    '1,1': 'SPORES',
    '1,2': 'RUBBLE', // ortho 1 (cleansed by Paladin!)
    '2,2': 'RUBBLE', // ortho 2 (L-shape chain!)
    '3,2': 'RUBBLE', // ortho 3 (chain end — out of Paladin reach!)
    '0,2': 'RUBBLE', // branch off (1,2)
    '2,0': 'RUBBLE', // diagonal from (1,1) — must NOT infect!
    '4,4': 'RUBBLE', // disconnected Rubble — must NOT infect!
    '1,3': 'PALADIN' // ortho to (1,2) -> cleanses (1,2)
  });
  assert.strictEqual(res.grid[1][1].safe, false, 'Spores stays DEADLY');
  assert.strictEqual(res.grid[2][2].safe, false, 'Connected Rubble (2,2) infected');
  assert.strictEqual(res.grid[2][2].sporeInfected, true);
  assert.strictEqual(res.grid[3][2].safe, false, 'Chain end Rubble (3,2) infected');
  assert.strictEqual(res.grid[0][2].safe, false, 'Branch Rubble (0,2) infected');
  assert.strictEqual(res.grid[1][2].safe, true, 'Paladin cleanses infected Rubble (1,2)');
  assert.strictEqual(res.grid[1][2].paladinBlessed, true);
  assert.strictEqual(res.grid[2][0].safe, true, 'Diagonal Rubble NOT infected');
  assert.strictEqual(res.grid[4][4].safe, true, 'Disconnected Rubble NOT infected');

  // Paladin & Bard ignore SPORES tile itself; Druid purifies BOTH Spores and infected Rubble!
  const heroRes = resolve({
    '2,2': 'SPORES',
    '2,3': 'RUBBLE',
    '1,2': 'PALADIN', // ortho to Spores -> must NOT purify Spores
    '3,3': 'BARD',    // diag to Spores -> must NOT purify Spores
    '2,1': 'DRUID'    // ortho to Spores -> DOES purify Spores!
  });
  assert.strictEqual(heroRes.grid[2][2].safe, true, 'Druid purifies Spores');
  assert.strictEqual(heroRes.grid[2][2].druidPurified, true);
  assert.strictEqual(heroRes.grid[2][2].paladinBlessed, false, 'Paladin ignores Spores');
  assert.strictEqual(heroRes.grid[2][2].bardCharmed, false, 'Bard ignores Spores');
});

test('SLIME deadly alone, safe when Torch or Dragon is in 3x3 (including diagonal)', () => {
  const res = resolve({
    '1,1': 'SLIME',
    '0,0': 'FLOOR',
    '2,2': 'TORCH',  // diagonal Torch!
    '3,4': 'SLIME',
    '4,5': 'DRAGON', // diagonal Dragon!
    '5,0': 'SLIME'   // isolated
  });
  assert.strictEqual(res.grid[1][1].safe, true, 'Slime dried by diagonal Torch');
  assert.strictEqual(res.grid[3][4].safe, true, 'Slime dried by diagonal Dragon');
  assert.strictEqual(res.grid[5][0].safe, false, 'Isolated Slime stays DEADLY');
});

test('Scaling thresholds for RAT and WITCH across 2x2..5x5 boards', () => {
  assert.strictEqual(Engine.getRatThreshold(2), 2);
  assert.strictEqual(Engine.getRatThreshold(3), 3);
  assert.strictEqual(Engine.getRatThreshold(4), 5);
  assert.strictEqual(Engine.getRatThreshold(5), 7);

  assert.strictEqual(Engine.getWitchLineThreshold(2), 2);
  assert.strictEqual(Engine.getWitchLineThreshold(3), 2);
  assert.strictEqual(Engine.getWitchLineThreshold(4), 3);
  assert.strictEqual(Engine.getWitchLineThreshold(5), 3);

  const b2 = resolve({
    '1,1': 'RAT',
    '4,4': 'RAT',
    '2,1': 'WITCH',
    '2,4': 'WITCH'
  }, 'FLOOR', 2);
  assert.strictEqual(b2.ratThreshold, 2);
  assert.strictEqual(b2.grid[1][1].safe, false, '2 Rats turn DEADLY on 2x2');
  assert.strictEqual(b2.witchLineThreshold, 2);
  assert.strictEqual(b2.witchTriggered, true);
  assert.strictEqual(b2.grid[2][1].safe, false, '2 Witches in row turn DEADLY on 2x2');

  const b4 = resolve({
    '1,1': 'RAT', '1,5': 'RAT', '5,1': 'RAT', '5,5': 'RAT',
    '2,1': 'WITCH', '2,4': 'WITCH'
  }, 'FLOOR', 4);
  assert.strictEqual(b4.ratThreshold, 5);
  assert.strictEqual(b4.grid[1][1].safe, true, '4 Rats stay SAFE on 4x4');
  assert.strictEqual(b4.witchLineThreshold, 3);
  assert.strictEqual(b4.witchTriggered, false);
  assert.strictEqual(b4.grid[2][1].safe, true, '2 Witches in row stay SAFE on 4x4');
});

test('MIMIC resolves last (#30), becomes its left neighbor (or right on left edge/next to Entrance), and runs its rule', () => {
  // Next to Entrance (0,1): copies right neighbor (0,2)
  const entRes = resolve({
    '0,1': 'MIMIC',
    '0,2': 'PALADIN',
    '1,1': 'ORC' // blessed by Mimic-Paladin in Step 6!
  });
  assert.strictEqual(entRes.grid[0][1].mimicCopiedType, 'PALADIN');
  assert.strictEqual(entRes.grid[0][1].effectiveType, 'PALADIN');
  assert.strictEqual(entRes.grid[0][1].safe, true);
  assert.strictEqual(entRes.grid[1][1].safe, true, 'Mimic-Paladin blesses Orc at (1,1)');
  assert.strictEqual(entRes.grid[1][1].paladinBlessed, true);

  // Left edge (4,0): copies right neighbor (4,1); Wall (3,1) becomes impassable Wall
  const res = resolve({
    '3,1': 'WALL',
    '3,2': 'MIMIC',
    '4,0': 'MIMIC',
    '4,1': 'ORC',
    '5,0': 'MEDUSA:E',
    '5,1': 'MIMIC',
    '5,2': 'ORC'
  });
  assert.strictEqual(res.grid[3][2].safe, false);
  assert.strictEqual(res.grid[3][2].mimicCopiedType, 'WALL');
  assert.strictEqual(Engine.isWallTile(res.grid[3][2]), true, 'Mimic-Wall is impassable');

  assert.strictEqual(res.grid[4][0].safe, false);
  assert.strictEqual(res.grid[4][0].mimicCopiedType, 'ORC');

  // Mimic becomes MEDUSA:E and petrifies Orc at (5,2) SAFE in Step 6
  assert.strictEqual(res.grid[5][1].mimicCopiedType, 'MEDUSA');
  assert.strictEqual(res.grid[5][1].effectiveDir, 'E');
  assert.strictEqual(res.grid[5][2].safe, true, 'Mimic-Medusa petrifies Orc SAFE');
  assert.strictEqual(res.grid[5][2].medusaPetrified, true);

  // Mimic becomes DRAGON (Always Deadly) in Step 6 and overrides earlier Step 5 Paladin heal
  const dragRes = resolve({
    '2,1': 'DRAGON',
    '2,2': 'MIMIC',
    '2,3': 'RUBBLE',
    '2,4': 'PALADIN'
  });
  assert.strictEqual(dragRes.grid[2][2].safe, false, 'Mimic-Dragon is Always Deadly');
  assert.strictEqual(dragRes.grid[2][3].safe, false, 'Mimic-Dragon scorches Rubble DEADLY in Step 6');
  assert.strictEqual(dragRes.grid[2][3].dragonScorch, true);

  // Dormant Mimic must NOT trigger Cleric during Step 5
  const clericRes = resolve({
    '1,3': 'CLERIC',
    '1,4': 'ORC',
    '2,4': 'ORC',
    '1,5': 'MIMIC'
  });
  assert.strictEqual(clericRes.grid[1][3].clericActive, false, 'Dormant Mimic must not trigger Cleric');
  assert.strictEqual(clericRes.grid[1][5].safe, false, 'Mimic becomes deadly Orc in Step 6');
  assert.strictEqual(clericRes.grid[1][5].pacified, false, 'Dormant Mimic not pacified by Cleric');
});

test('UNICORN (#24) faces N/E/S/W, heals up to 3 tiles in that direction (stopped by Wall), skips Always-Deadly; Mimic can become Unicorn', () => {
  const res = resolve({
    '2,1': 'UNICORN:E',
    '2,2': 'ORC',         // dist 1 -> healed SAFE
    '2,3': 'SHADOW',      // dist 2 -> healed SAFE
    '2,4': 'SPORES',      // dist 3 -> healed SAFE
    '2,5': 'ORC',         // dist 4 -> OUT OF RANGE, stays DEADLY
    '2,0': 'ORC',         // behind -> NOT healed
    '1,1': 'ORC',         // sideways -> NOT healed
    '4,1': 'UNICORN:E',
    '4,2': 'WALL',        // blocks beam
    '4,3': 'ORC'          // blocked -> stays DEADLY
  });
  assert.strictEqual(res.grid[2][1].safe, true);
  assert.strictEqual(res.grid[2][2].safe, true);
  assert.strictEqual(res.grid[2][2].unicornHealed, true);
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[2][4].safe, true);
  assert.strictEqual(res.grid[2][5].safe, false, 'Distance 4 not healed');
  assert.strictEqual(res.grid[2][0].safe, false, 'Behind Unicorn not healed');
  assert.strictEqual(res.grid[1][1].safe, false, 'Sideways not healed');
  assert.strictEqual(res.grid[4][3].safe, false, 'Wall stops Unicorn beam');

  const adRes = resolve({
    '0,1': 'UNICORN:E',
    '0,2': 'DRAGON',      // Always Deadly -> stays DEADLY
    '0,3': 'ROGUE'        // Always Deadly -> stays DEADLY
  });
  assert.strictEqual(adRes.grid[0][2].safe, false, 'Dragon stays Always Deadly vs Unicorn');
  assert.strictEqual(adRes.grid[0][3].safe, false, 'Rogue stays Always Deadly vs Unicorn');

  // Unicorn Starts Safe (can be scorched DEADLY by Dragon)
  const scorched = resolve({ '1,1': 'UNICORN:E', '1,2': 'DRAGON' });
  assert.strictEqual(scorched.grid[1][1].safe, false, 'Unicorn can be scorched DEADLY by Dragon');

  // Mimic becomes UNICORN:E and heals 3 tiles east in Step 6
  const mUni = resolve({
    '2,0': 'UNICORN:E',
    '2,1': 'MIMIC',
    '2,2': 'ORC',
    '2,3': 'SHADOW',
    '2,4': 'SPORES',
    '2,5': 'ORC'
  });
  assert.strictEqual(mUni.grid[2][1].mimicCopiedType, 'UNICORN');
  assert.strictEqual(mUni.grid[2][1].effectiveDir, 'E');
  assert.strictEqual(mUni.grid[2][2].safe, true);
  assert.strictEqual(mUni.grid[2][3].safe, true);
  assert.strictEqual(mUni.grid[2][4].safe, true);
  assert.strictEqual(mUni.grid[2][5].safe, false);
});

test('MINOTAUR checks all 8 surrounding tiles for 2+ Walls', () => {
  const res = resolve({
    '2,2': 'MINOTAUR',
    '1,1': 'WALL',
    '3,3': 'WALL',
    '2,4': 'MINOTAUR'
  });
  assert.strictEqual(res.grid[2][2].safe, false, '2 diagonal walls turn Minotaur DEADLY');
  assert.strictEqual(res.grid[2][4].safe, true, '1 surrounding wall keeps Minotaur SAFE');
});

test('WOLF touching another Dire Wolf orthogonally turns both DEADLY', () => {
  const res = resolve({
    '1,1': 'WOLF',
    '1,2': 'WOLF',
    '3,3': 'WOLF',
    '4,4': 'WOLF'
  });
  assert.strictEqual(res.grid[1][1].safe, false);
  assert.strictEqual(res.grid[1][2].safe, false);
  assert.strictEqual(res.grid[3][3].safe, true);
  assert.strictEqual(res.grid[4][4].safe, true);
});

test('SKELETON safe alone, deadly touching Shadow or Vampire orthogonally', () => {
  const res = resolve({
    '1,1': 'SKELETON',
    '1,2': 'SHADOW',
    '3,1': 'SKELETON',
    '3,2': 'VAMPIRE',
    '4,4': 'SKELETON'
  });
  assert.strictEqual(res.grid[1][1].safe, false);
  assert.strictEqual(res.grid[3][1].safe, false);
  assert.strictEqual(res.grid[4][4].safe, true);
});

test('GARGOYLE deadly on outer edge, safe in interior', () => {
  const res = resolve({
    '0,2': 'GARGOYLE',
    '5,2': 'GARGOYLE',
    '2,0': 'GARGOYLE',
    '2,5': 'GARGOYLE',
    '2,2': 'GARGOYLE'
  });
  assert.strictEqual(res.grid[0][2].safe, false);
  assert.strictEqual(res.grid[5][2].safe, false);
  assert.strictEqual(res.grid[2][0].safe, false);
  assert.strictEqual(res.grid[2][5].safe, false);
  assert.strictEqual(res.grid[2][2].safe, true);
});

test('Directional MEDUSA petrifies deadly monsters SAFE (stopped by Wall/Mirror) & MIRROR reflects Medusa SAFE and banishes Ghosts', () => {
  const res = resolve({
    '2,2': 'MIRROR',
    '0,2': 'MEDUSA:S',
    '2,4': 'MEDUSA:W',
    '4,2': 'MEDUSA:N',
    '2,0': 'MEDUSA:E',
    '4,5': 'MEDUSA:N',
    '3,5': 'ORC',       // in Medusa:N line -> petrified SAFE!
    '2,5': 'SHADOW',    // Terrain (not a monster) -> stays DEADLY
    '1,5': 'SPORES',    // Terrain (not a monster) -> stays DEADLY
    '0,5': 'DRAGON',    // Always Deadly -> stays DEADLY despite Medusa:N (and away from (2,4))
    '1,2': 'GHOST',
    '1,3': 'WALL',
    '2,3': 'GHOST',
    '3,3': 'GHOST',
    '3,4': 'WALL'
  });
  assert.strictEqual(res.grid[0][2].safe, true, 'Medusa reflected by Mirror turns SAFE');
  assert.strictEqual(res.grid[2][4].safe, true);
  assert.strictEqual(res.grid[4][2].safe, true);
  assert.strictEqual(res.grid[2][0].safe, true);
  assert.strictEqual(res.grid[1][2].safe, true);
  assert.strictEqual(res.grid[1][2].medusaPetrified, true, 'Ghost in Medusa line is petrified SAFE at #17 before Mirror #18');
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[3][3].safe, false);
  assert.strictEqual(res.grid[4][5].safe, false, 'Unreflected Medusa stays DEADLY');
  assert.strictEqual(res.grid[3][5].safe, true, 'Deadly Orc petrified SAFE by Medusa');
  assert.strictEqual(res.grid[3][5].medusaPetrified, true);
  assert.strictEqual(res.grid[2][5].safe, false, 'Shadow is not a monster');
  assert.strictEqual(res.grid[1][5].safe, false, 'Spores is not a monster');
  assert.strictEqual(res.grid[0][5].safe, false, 'Always-Deadly Dragon stays DEADLY');

  // Mirror directly banishes a deadly Ghost with no Medusa in between
  const banish = resolve({
    '2,2': 'MIRROR',
    '2,4': 'GHOST',
    '1,4': 'WALL'
  });
  assert.strictEqual(banish.grid[2][4].safe, true);
  assert.strictEqual(banish.grid[2][4].ghostBanished, true);

  const blocked = resolve({
    '2,2': 'MIRROR',
    '2,3': 'WALL',
    '2,4': 'GHOST'
  });
  assert.strictEqual(blocked.grid[2][4].safe, false);
});

test('KNIGHT charges row/col (stopped by Wall) and slays Goblin/Rat/Skeleton/Slime only', () => {
  const res = resolve({
    '2,1': 'KNIGHT',
    '2,3': 'GOBLIN',
    '1,3': 'ORC',
    '3,3': 'ORC',
    '2,4': 'WALL',
    '2,5': 'GOBLIN',
    '1,5': 'ORC',
    '3,5': 'ORC',
    '1,1': 'SLIME',
    '0,1': 'SKELETON',
    '0,2': 'SHADOW',
    '3,1': 'DRAGON',
    '4,1': 'ORC',
    '2,2': 'RAT',
    '0,4': 'RAT'
  });
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[2][3].knightSlain, true);
  assert.strictEqual(res.grid[2][5].safe, false);
  assert.strictEqual(res.grid[1][1].safe, true);
  assert.strictEqual(res.grid[0][1].safe, true);
  assert.strictEqual(res.grid[2][2].safe, true);
  assert.strictEqual(res.grid[0][4].safe, false);
  assert.strictEqual(res.grid[3][1].safe, false);
  assert.strictEqual(res.grid[4][1].safe, false);
});

test('BARD charms up to 2 tiles diagonally (stopped by Wall), ignores Spores, Spore-infected Rubble & dark Shadow', () => {
  const res = resolve({
    '2,2': 'BARD',
    '1,1': 'ORC',
    '1,3': 'WALL',
    '0,4': 'ORC',
    '3,3': 'SHADOW',
    '4,4': 'SPORES',
    '4,0': 'ORC'
  });
  assert.strictEqual(res.grid[1][1].safe, true);
  assert.strictEqual(res.grid[1][1].bardCharmed, true);
  assert.strictEqual(res.grid[0][4].safe, false);
  assert.strictEqual(res.grid[3][3].safe, false, 'Bard ignores dark Shadow');
  assert.strictEqual(res.grid[4][4].safe, false, 'Bard ignores Spores');
  assert.strictEqual(res.grid[4][0].safe, true);
  assert.strictEqual(res.grid[4][0].bardCharmed, true);

  // Bard CANNOT clear Rubble infected by Spores; Paladin and Druid CAN
  const spRes = resolve({
    '1,0': 'SPORES',
    '1,1': 'RUBBLE',    // infected by Spores
    '2,2': 'BARD',      // diagonal to (1,1) -> must NOT clear!
    '3,3': 'SPORES',
    '3,4': 'RUBBLE',    // infected by Spores
    '2,4': 'PALADIN',   // ortho to (3,4) -> CAN clear!
    '4,0': 'SPORES',
    '4,1': 'RUBBLE',    // infected by Spores
    '5,1': 'DRUID'      // ortho to (4,1) -> CAN clear!
  });
  assert.strictEqual(spRes.grid[1][1].sporeInfected, true);
  assert.strictEqual(spRes.grid[1][1].safe, false, 'Bard must NOT clear Spore-infected Rubble');
  assert.strictEqual(spRes.grid[1][1].bardCharmed, false);
  assert.strictEqual(spRes.grid[3][4].safe, true, 'Paladin clears Spore-infected Rubble');
  assert.strictEqual(spRes.grid[3][4].paladinBlessed, true);
  assert.strictEqual(spRes.grid[4][1].safe, true, 'Druid clears Spore-infected Rubble');
  assert.strictEqual(spRes.grid[4][1].druidPurified, true);
});

test('DRUID purifies all 4 orthogonal neighbors including Spores & Shadow, ignores Wall', () => {
  const res = resolve({
    '2,2': 'DRUID',
    '1,2': 'SPORES',
    '3,2': 'SHADOW',
    '2,1': 'ORC',
    '2,3': 'WALL',
    '1,1': 'ORC'
  });
  assert.strictEqual(res.grid[1][2].safe, true, 'Druid purifies Spores');
  assert.strictEqual(res.grid[1][2].druidPurified, true);
  assert.strictEqual(res.grid[3][2].safe, true, 'Druid purifies Shadow');
  assert.strictEqual(res.grid[2][1].safe, true, 'Druid purifies Orc');
  assert.strictEqual(res.grid[2][3].safe, false, 'Druid ignores Wall');
  assert.strictEqual(res.grid[1][1].safe, false, 'Diagonal Orc not purified by Druid');
});

test('Reworked DRAGON is ALWAYS DEADLY, scorches 3x3 area, and is evaluated before Heroes', () => {
  const res = resolve({
    '2,2': 'DRAGON',
    '1,1': 'RUBBLE',
    '2,3': 'RUBBLE',
    '2,4': 'PALADIN',
    '1,2': 'TORCH',
    '3,2': 'SPORES',
    '3,3': 'WALL'
  });
  assert.strictEqual(res.grid[1][1].safe, false);
  assert.strictEqual(res.grid[1][1].dragonScorch, true);
  assert.strictEqual(res.grid[1][2].safe, true);
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[2][2].safe, false, 'Dragon stays ALWAYS DEADLY despite Paladin');
  assert.strictEqual(res.grid[3][2].safe, false, 'Spores stays deadly');
  assert.strictEqual(res.grid[3][3].safe, false, 'Wall stays impassable');
});

test('CYCLOPS deadly corridor beam turns tiles strictly between 2+ Cyclopes DEADLY (stopped by Wall; ignores Always-Safe & Mimic)', () => {
  const alone = resolve({ '1,1': 'CYCLOPS', '1,2': 'RUBBLE' });
  assert.strictEqual(alone.grid[1][1].safe, false, 'Cyclops starts DEADLY');
  assert.strictEqual(alone.grid[1][2].safe, true, 'Lone Cyclops does not fire beam');

  const pair = resolve({
    '1,0': 'CYCLOPS',
    '1,2': 'RUBBLE',
    '1,3': 'TORCH',     // Always-Safe -> stays SAFE
    '1,4': 'CYCLOPS',
    '3,1': 'CYCLOPS',
    '3,2': 'RUBBLE',
    '3,3': 'WALL',      // blocks beam
    '3,4': 'RUBBLE',
    '3,5': 'CYCLOPS'
  });
  assert.strictEqual(pair.grid[1][2].safe, false, 'Rubble in Cyclops beam turns DEADLY');
  assert.strictEqual(pair.grid[1][2].cyclopsBeam, true);
  assert.strictEqual(pair.grid[1][3].safe, true, 'Always-Safe Torch survives Cyclops beam');
  assert.strictEqual(pair.grid[3][2].safe, true, 'Wall stops Cyclops beam');
  assert.strictEqual(pair.grid[3][4].safe, true, 'Wall stops Cyclops beam');

  // Vertical beam + Hero healing
  const vert = resolve({
    '0,2': 'CYCLOPS',
    '2,2': 'RUBBLE',
    '2,3': 'PALADIN',   // heals (2,2) in Step 5
    '4,2': 'CYCLOPS'
  });
  assert.strictEqual(vert.grid[2][2].cyclopsBeam, true);
  assert.strictEqual(vert.grid[2][2].safe, true, 'Paladin heals tile hit by Cyclops beam');
});

test('Always-SAFE tiles (all 5 Heroes & 2 Relics) survive Rogue, Mind Flayer, Dragon, and Cyclops beam', () => {
  const res = resolve({
    '0,3': 'MIND_FLAYER',
    '2,3': 'CLERIC',
    '2,4': 'PALADIN',
    '2,2': 'BARD',
    '1,3': 'DRUID',
    '1,2': 'KNIGHT',
    '0,2': 'TORCH',
    '2,1': 'MIRROR',
    '1,4': 'ROGUE',
    '2,0': 'CYCLOPS',
    '2,5': 'CYCLOPS'
  });
  for (const [r, c] of [[2,3],[2,4],[2,2],[1,3],[1,2],[0,2],[2,1]]) {
    assert.strictEqual(res.grid[r][c].safe, true, `Always-SAFE tile at (${r},${c}) must survive`);
  }
});

test('Always-DEADLY monsters (Dragon, Rogue, Mind Flayer) stay DEADLY vs Medusa gaze and all Heroes; Cyclops is Starts Deadly and can be healed by Heroes', () => {
  const heroRes = resolve({
    '2,2': 'CLERIC',
    '1,2': 'DRAGON',
    '2,1': 'CYCLOPS',
    '2,3': 'ROGUE',
    '3,2': 'MIND_FLAYER',
    '1,1': 'ORC',       // adjacent to Cleric -> SHOULD be pacified!
    '0,2': 'PALADIN',
    '3,3': 'BARD',
    '2,4': 'DRUID',
    '1,3': 'MIMIC'      // left neighbor is DRAGON -> copies DEADLY
  });
  assert.strictEqual(heroRes.grid[2][2].clericActive, true, 'Always-DEADLY monsters trigger Cleric');
  assert.strictEqual(heroRes.grid[1][1].safe, true, 'Non-Always-DEADLY Orc pacified by Cleric');
  assert.strictEqual(heroRes.grid[1][2].safe, false, 'Dragon stays ALWAYS DEADLY');
  assert.strictEqual(heroRes.grid[2][1].safe, true, 'Cyclops (Starts Deadly) pacified by Cleric');
  assert.strictEqual(heroRes.grid[2][3].safe, false, 'Rogue stays ALWAYS DEADLY');
  assert.strictEqual(heroRes.grid[3][2].safe, false, 'Mind Flayer stays ALWAYS DEADLY');
  assert.strictEqual(heroRes.grid[1][3].safe, false, 'Mimic copies DEADLY from Dragon');

  const medRes = resolve({
    '2,0': 'MEDUSA:E',
    '2,1': 'DRAGON',
    '2,2': 'ROGUE',
    '2,3': 'MIND_FLAYER',
    '2,4': 'CYCLOPS'
  });
  assert.strictEqual(medRes.grid[2][1].safe, false, 'Dragon stays DEADLY vs Medusa');
  assert.strictEqual(medRes.grid[2][2].safe, false, 'Rogue stays DEADLY vs Medusa');
  assert.strictEqual(medRes.grid[2][3].safe, false, 'Mind Flayer stays DEADLY vs Medusa');
  assert.strictEqual(medRes.grid[2][4].safe, true, 'Cyclops (Starts Deadly) petrified SAFE by Medusa');
});

test('Step 1 opening monster rules: Goblin, Vampire, and Ghost', () => {
  const gobRes = resolve({
    '1,1': 'GOBLIN',
    '1,0': 'ORC',
    '1,2': 'MIMIC',     // dormant Mimic must NOT count as a monster
    '3,3': 'GOBLIN',
    '2,3': 'ORC',
    '3,4': 'DWARF'
  });
  assert.strictEqual(gobRes.grid[1][1].safe, true, 'Goblin touching 1 monster + dormant Mimic stays SAFE');
  assert.strictEqual(gobRes.grid[3][3].safe, false, 'Goblin touching 2 monsters turns DEADLY');

  const vampRes = resolve({
    '1,1': 'VAMPIRE',
    '2,2': 'SHADOW',    // diagonal surrounding Shadow -> turns Vampire DEADLY
    '1,4': 'VAMPIRE',   // no surrounding Shadow -> stays SAFE
    '3,1': 'VAMPIRE',
    '4,2': 'SHADOW',
    '3,4': 'TORCH'      // clears haunted Vampire at (3,1)
  });
  assert.strictEqual(vampRes.grid[1][1].safe, false, 'Vampire with surrounding Shadow turns DEADLY');
  assert.strictEqual(vampRes.grid[1][4].safe, true, 'Vampire without Shadow stays SAFE');
  assert.strictEqual(vampRes.grid[3][1].safe, true, 'Torch clears deadly Vampire');

  const ghostRes = resolve({
    '1,1': 'GHOST',
    '1,2': 'WALL',      // touching Wall -> DEADLY
    '0,3': 'GHOST',     // diagonal Wall at (1,2) -> DEADLY
    '3,0': 'GHOST',     // no surrounding Wall -> SAFE
    '4,4': 'GHOST',
    '4,5': 'WALL',      // touching Wall -> DEADLY
    '4,2': 'MIRROR'     // banishes Ghost at (4,4)
  });
  assert.strictEqual(ghostRes.grid[1][1].safe, false, 'Ghost touching Wall turns DEADLY');
  assert.strictEqual(ghostRes.grid[0][3].safe, false, 'Ghost with diagonal surrounding Wall turns DEADLY');
  assert.strictEqual(ghostRes.grid[3][0].safe, true, 'Ghost with no surrounding Wall stays SAFE');
  assert.strictEqual(ghostRes.grid[4][4].safe, true, 'Mirror banishes deadly Ghost');
  assert.strictEqual(ghostRes.grid[4][4].ghostBanished, true);
});

test('Copy hygiene: plain-English rules and valid safetyType on all 30 legend entries', () => {
  const validSafety = new Set(['STARTS_SAFE', 'STARTS_DEADLY', 'ALWAYS_SAFE', 'ALWAYS_DEADLY', 'IMPASSABLE', 'COPIES']);
  for (const entry of Object.values(legend)) {
    assert.ok(validSafety.has(entry.safetyType), `${entry.id} has invalid safetyType: ${entry.safetyType}`);
    assert.ok(!/\borthogonal(ly)?\b/i.test(entry.rule), `${entry.id} rule contains orthogonal: ${entry.rule}`);
    assert.ok(!/\bcardinal\b/i.test(entry.rule), `${entry.id} rule contains cardinal: ${entry.rule}`);
    assert.ok(!/\b(NW|NE|SE|SW)\b/.test(entry.rule), `${entry.id} rule contains compass abbrev: ${entry.rule}`);
  }
});

test('No duplicate card faces or front/back pairs on the same dealt board (2x2..5x5)', () => {
  for (const sz of [2, 3, 4, 5]) {
    const rng = createSeededRng(4200 + sz);
    for (let i = 0; i < 50; i++) {
      const dealt = Engine.dealBoard(deckJson, sz, { guaranteeSolvable: false, rng });
      const ids = new Set();
      const sigs = new Set();
      const pairIds = new Set();
      assert.strictEqual(dealt.dealtCards.length, sz * sz);
      for (const c of dealt.dealtCards) {
        assert.ok(!ids.has(c.id), `Duplicate card id ${c.id} in ${sz}x${sz} deal`);
        const sig = c.tiles.flat().join(',');
        assert.ok(!sigs.has(sig), `Duplicate card layout ${c.name} in ${sz}x${sz} deal`);
        assert.ok(!pairIds.has(c.pairId), `Both sides of physical card pairId=${c.pairId} dealt in ${sz}x${sz} deal`);
        ids.add(c.id);
        sigs.add(sig);
        pairIds.add(c.pairId);
      }
    }
  }
});

test('Current-state Cleric: earlier Step 5 Hero heal can prevent Cleric trigger', () => {
  // Cleric at (2,2) surrounded by 3 deadly Orcs at (1,2), (2,3), (3,2).
  // Paladin (#26) at (0,2) blesses Orc at (1,2) BEFORE Cleric (#29) evaluates.
  const denied = resolve({
    '2,2': 'CLERIC',
    '1,2': 'ORC',
    '2,3': 'ORC',
    '3,2': 'ORC',
    '0,2': 'PALADIN'
  });
  assert.strictEqual(denied.grid[1][2].safe, true, 'Paladin heals Orc at (1,2) first');
  assert.strictEqual(denied.grid[2][2].clericThreatCount, 2, 'Cleric sees only 2 currently deadly monsters');
  assert.strictEqual(denied.grid[2][2].clericActive, false, 'Cleric does NOT trigger');
  assert.strictEqual(denied.grid[2][3].safe, false, 'Remaining Orc (2,3) stays DEADLY');
  assert.strictEqual(denied.grid[3][2].safe, false, 'Remaining Orc (3,2) stays DEADLY');

  // With 3 monsters still deadly when Cleric runs (no earlier Hero heals them), Cleric triggers.
  const active = resolve({
    '2,2': 'CLERIC',
    '1,2': 'ORC',
    '2,3': 'ORC',
    '3,2': 'ORC'
  });
  assert.strictEqual(active.grid[2][2].clericThreatCount, 3);
  assert.strictEqual(active.grid[2][2].clericActive, true);
  assert.strictEqual(active.grid[1][2].safe, true);
  assert.strictEqual(active.grid[2][3].safe, true);
  assert.strictEqual(active.grid[3][2].safe, true);
});

console.log('\n=== 3. Percolation & Deal Experience Summary (500 deals per size) ===');

function createSeededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEALS_PER_SIZE = 500;
const matrix = {};
const sizes = [2, 3, 4, 5];

for (const size of sizes) {
  const rng = createSeededRng(7200 + size);
  let rawSolvable = 0;
  let guarOk = 0;
  let safeSum = 0;
  let pathLenSum = 0;
  const attemptsList = [];

  const stats = {};
  const init = (k) => {
    if (!stats[k]) stats[k] = { tiles: 0, act: 0, bdPres: 0, bdAct: 0, safeCopy: 0, deadlyCopy: 0 };
  };
  const extractCoord = (msg) => {
    const m = msg.match(/\((\d+),(\d+)\)/);
    return m ? `${m[1]},${m[2]}` : null;
  };

  for (let i = 0; i < DEALS_PER_SIZE; i++) {
    const raw = Engine.dealBoard(deckJson, size, { guaranteeSolvable: false, rng });
    if (raw.solvable) rawSolvable++;

    const guar = Engine.dealBoard(deckJson, size, { guaranteeSolvable: true, maxAttempts: 50, rng });
    if (guar.solvable) {
      guarOk++;
      pathLenSum += guar.bfsPath.length;
    }
    attemptsList.push(guar.attempts);

    let safe = 0;
    const seenBd = new Set();
    const actBd = new Set();
    const torchHit = new Set(), mirrorGhostHit = new Set(), mirrorMedHit = new Set();
    const medusaHitSrc = new Set(), rogueHitSrc = new Set(), mfHitSrc = new Set();
    const sporeHitSrc = new Set(), dragonHitSrc = new Set();
    const uniHitSrc = new Set(), knightHitSrc = new Set(), palHitSrc = new Set(), bardHitSrc = new Set(), druidHitSrc = new Set();

    for (let r = 0; r < raw.rows; r++) {
      for (let c = 0; c < raw.cols; c++) {
        const t = raw.grid[r][c];
        if (Engine.isWalkable(t)) safe++;
        for (const msg of t.effectsLog) {
          const src = extractCoord(msg);
          if (!src) continue;
          if (msg.includes('lit by')) torchHit.add(src);
          if (msg.includes('banished by')) mirrorGhostHit.add(src);
          if (msg.includes('reflected by')) mirrorMedHit.add(src);
          if (msg.includes('petrified by')) medusaHitSrc.add(src);
          if (msg.includes('ambushed by')) rogueHitSrc.add(src);
          if (msg.includes('blasted by')) mfHitSrc.add(src);
          if (msg.includes('infected by')) sporeHitSrc.add(src);
          if (msg.includes('scorched by')) dragonHitSrc.add(src);
          if (msg.includes('healed by')) uniHitSrc.add(src);
          if (msg.includes('slain by')) knightHitSrc.add(src);
          if (msg.includes('blessed by')) palHitSrc.add(src);
          if (msg.includes('charmed by')) bardHitSrc.add(src);
          if (msg.includes('purified by')) druidHitSrc.add(src);
        }
      }
    }
    safeSum += safe / (raw.rows * raw.cols);

    for (let r = 0; r < raw.rows; r++) {
      for (let c = 0; c < raw.cols; c++) {
        const t = raw.grid[r][c];
        const id = t.currentType;
        if (id === 'ENTRANCE' || id === 'EXIT' || id === 'RUBBLE' || id === 'WALL') continue;
        init(id);
        stats[id].tiles++;
        seenBd.add(id);
        const k = `${r},${c}`;
        let act = false;
        if (id === 'RAT') act = raw.ratCount >= raw.ratThreshold;
        else if (id === 'WOLF') act = t.effectsLog.some((m) => m.includes('touching another Dire Wolf'));
        else if (id === 'ORC') act = t.effectsLog.some((m) => m.includes('touching a Dwarf'));
        else if (id === 'DWARF') act = t.effectsLog.some((m) => m.includes('touching an Orc'));
        else if (id === 'MINOTAUR') act = t.effectsLog.some((m) => m.startsWith('DEADLY') && m.includes('surrounding Walls'));
        else if (id === 'WITCH') act = t.effectsLog.some((m) => m.includes('Witches in line'));
        else if (id === 'SKELETON') act = t.effectsLog.some((m) => m.includes('touching Shadow or Vampire'));
        else if (id === 'SLIME') act = t.effectsLog.some((m) => m.includes('dried by nearby'));
        else if (id === 'GARGOYLE') act = t.effectsLog.some((m) => m.includes('outer edge'));
        else if (id === 'TORCH') act = torchHit.has(k);
        else if (id === 'MEDUSA') act = medusaHitSrc.has(k) || t.medusaReflected;
        else if (id === 'MIRROR') act = mirrorGhostHit.has(k) || mirrorMedHit.has(k);
        else if (id === 'ROGUE') act = rogueHitSrc.has(k);
        else if (id === 'MIND_FLAYER') act = mfHitSrc.has(k);
        else if (id === 'SPORES') act = sporeHitSrc.has(k);
        else if (id === 'DRAGON') act = dragonHitSrc.has(k);
        else if (id === 'CYCLOPS') act = raw.cyclopsCorridors.some((co) => (co.from.r === r && co.from.c === c) || (co.to.r === r && co.to.c === c));
        else if (id === 'UNICORN') act = uniHitSrc.has(k);
        else if (id === 'KNIGHT') act = knightHitSrc.has(k);
        else if (id === 'PALADIN') act = palHitSrc.has(k);
        else if (id === 'BARD') act = bardHitSrc.has(k);
        else if (id === 'DRUID') act = druidHitSrc.has(k);
        else if (id === 'CLERIC') act = t.clericActive;
        else if (id === 'SHADOW') act = t.lit || t.druidPurified || t.pacified;
        else if (id === 'VAMPIRE') act = t.effectsLog.some((m) => m.includes('Shadow in surrounding tiles'));
        else if (id === 'GHOST') act = t.effectsLog.some((m) => m.startsWith('DEADLY') && m.includes('Wall in surrounding tiles'));
        else if (id === 'GOBLIN') act = t.effectsLog.some((m) => m.startsWith('DEADLY') && m.includes('touching '));
        else if (id === 'MIMIC') {
          act = t.mimicSource !== null;
          if (t.safe) stats[id].safeCopy++;
          else stats[id].deadlyCopy++;
        }
        if (act) { stats[id].act++; actBd.add(id); }
      }
    }
    for (const id of seenBd) stats[id].bdPres++;
    for (const id of actBd) stats[id].bdAct++;
  }

  matrix[size] = stats;

  attemptsList.sort((a, b) => a - b);
  const avgAttempts = attemptsList.reduce((a, b) => a + b, 0) / DEALS_PER_SIZE;
  const p95 = attemptsList[Math.floor(DEALS_PER_SIZE * 0.95) - 1];
  const maxAttempts = attemptsList[attemptsList.length - 1];
  const dealGe10 = (attemptsList.filter((a) => a >= 10).length / DEALS_PER_SIZE) * 100;
  const dealGe20 = (attemptsList.filter((a) => a >= 20).length / DEALS_PER_SIZE) * 100;
  const rawPct = (rawSolvable / DEALS_PER_SIZE) * 100;
  const guarPct = (guarOk / DEALS_PER_SIZE) * 100;
  const avgSafePct = (safeSum / DEALS_PER_SIZE) * 100;
  const avgPath = guarOk ? (pathLenSum / guarOk).toFixed(1) : '-';

  console.log(
    `  ${size}×${size} (Rat ${Engine.getRatThreshold(size)}+, Witch ${Engine.getWitchLineThreshold(size)}+): Solvable=${rawPct.toFixed(1)}% | Guar(50)=${guarPct.toFixed(1)}% | AvgAtt=${avgAttempts.toFixed(2)} | P95=${p95} | Max=${maxAttempts} | >=10:${dealGe10.toFixed(1)}% | >=20:${dealGe20.toFixed(2)}% | AvgSafe=${avgSafePct.toFixed(1)}% | Path=${avgPath}`
  );
  assert.ok(guarPct >= 99, `Expected >=99% guarantee(50) on ${size}x${size}`);
}

console.log('\n=== 4. Full 30-Rule Activation Matrix (whenPresent% | allBoards%, 500 raw deals/size) ===');
const orderedIds = Object.values(legend)
  .sort((a, b) => a.resolveOrder - b.resolveOrder)
  .map((e) => e.id)
  .filter((id) => id !== 'RUBBLE' && id !== 'WALL');

console.log('  #  Rule         |      2×2      |      3×3      |      4×4      |      5×5');
console.log('  ----------------+---------------+---------------+---------------+--------------');
for (const id of orderedIds) {
  const num = String(legend[id].resolveOrder).padStart(2, ' ');
  const cols = sizes.map((sz) => {
    const s = matrix[sz][id] || { tiles: 0, act: 0, bdPres: 0, bdAct: 0, safeCopy: 0, deadlyCopy: 0 };
    const wp = s.bdPres ? ((s.bdAct / s.bdPres) * 100).toFixed(0).padStart(3, ' ') : '  0';
    const all = ((s.bdAct / DEALS_PER_SIZE) * 100).toFixed(0).padStart(3, ' ');
    return `${wp}% | ${all}%`;
  });
  console.log(`  ${num} ${id.padEnd(12)} | ${cols.join(' | ')}`);
}

console.log('\n  Mimic SAFE/DEADLY copy split:');
for (const sz of sizes) {
  const s = matrix[sz].MIMIC;
  const tot = s.safeCopy + s.deadlyCopy;
  console.log(`    ${sz}×${sz}: SAFE=${((s.safeCopy / tot) * 100).toFixed(1)}% | DEADLY=${((s.deadlyCopy / tot) * 100).toFixed(1)}% (${tot} Mimics)`);
}

console.log(`\nTotal passed: ${passed} tests.`);
