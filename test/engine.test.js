#!/usr/bin/env node
/**
 * Unit test suite & percolation benchmark for Dead End Deck (v6).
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

function makeBoardCards(fill = 'RUBBLE', overrides = {}) {
  const cards = [];
  for (let cr = 0; cr < 2; cr++) {
    for (let cc = 0; cc < 2; cc++) {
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

function resolve(overrides = {}, fill = 'RUBBLE') {
  return Engine.resolveBoard(makeBoardCards(fill, overrides), 2, legend);
}

console.log('\n=== 1. Deck Integrity & Ordering Tests ===');

test('deck.json and deck-data.js match identically', () => {
  assert.deepStrictEqual(deckJs, deckJson);
});

test('23 legend entries in strict top-to-bottom dependency order', () => {
  const entries = Object.values(legend);
  assert.strictEqual(entries.length, 23);
  assert.ok(legend.PIRATE_SHIP && !legend.LICH, 'PIRATE_SHIP replaces LICH');
  assert.ok(legend.SHADOW.resolveOrder < legend.TORCH.resolveOrder, 'Shadow before Torch');
  assert.ok(legend.VAMPIRE.resolveOrder < legend.TORCH.resolveOrder, 'Vampire before Torch');
  assert.ok(legend.LAVA.resolveOrder < legend.BRIDGE.resolveOrder, 'Lava before Bridge');
  assert.ok(legend.MEDUSA.resolveOrder < legend.MIRROR.resolveOrder, 'Medusa before Mirror');
  assert.ok(legend.DRAGON.resolveOrder < legend.PALADIN.resolveOrder, 'Dragon before Paladin');
  assert.ok(legend.PIRATE_SHIP.resolveOrder < legend.PALADIN.resolveOrder, 'Pirate Ship before Paladin');
  assert.ok(legend.CYCLOPS.resolveOrder < legend.PALADIN.resolveOrder, 'Cyclops before Paladin');
  assert.ok(legend.MIND_FLAYER.resolveOrder < legend.PALADIN.resolveOrder, 'Mind Flayer before Paladin');
  assert.ok(legend.DRAGON.resolveOrder < legend.CLERIC.resolveOrder, 'Dragon before Cleric');
});

test('100 unique cards, sparse Rubble, all 4 Medusa directions present, >=60% unpaired Orc/Dwarf', () => {
  const sigs = new Set();
  const names = new Set();
  const seen = new Set();
  const medDirs = { N: 0, E: 0, S: 0, W: 0 };
  let rubble = 0;
  let totalOrc = 0, pairedOrc = 0, totalDwarf = 0, pairedDwarf = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (const card of deckJson.cards) {
    assert.ok(!names.has(card.name));
    names.add(card.name);
    sigs.add(card.tiles.flat().join(','));
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const parsed = Engine.parseTileSpec(card.tiles[r][c]);
        assert.ok(legend[parsed.type], `Unknown ${parsed.type}`);
        seen.add(parsed.type);
        if (parsed.type === 'RUBBLE') rubble++;
        if (parsed.type === 'MEDUSA') medDirs[parsed.dir]++;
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
  assert.strictEqual(sigs.size, 100);
  assert.strictEqual(seen.size, 23);
  assert.ok(rubble <= 120);
  assert.ok(medDirs.N > 0 && medDirs.E > 0 && medDirs.S > 0 && medDirs.W > 0, `Medusa dirs: ${JSON.stringify(medDirs)}`);
  assert.ok(((totalOrc - pairedOrc) / totalOrc) >= 0.6);
  assert.ok(((totalDwarf - pairedDwarf) / totalDwarf) >= 0.6);
});

test('All 100 cards are valid as Start and Exit cards (no Mind Flayer at (0,1)/(0,2))', () => {
  const rubbleCard = {
    id: 'RB',
    name: 'Rubble',
    tiles: [['RUBBLE', 'RUBBLE', 'RUBBLE'], ['RUBBLE', 'RUBBLE', 'RUBBLE'], ['RUBBLE', 'RUBBLE', 'RUBBLE']]
  };
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const card of deckJson.cards) {
    assert.notStrictEqual(Engine.parseTileSpec(card.tiles[0][1]).type, 'MIND_FLAYER');
    assert.notStrictEqual(Engine.parseTileSpec(card.tiles[0][2]).type, 'MIND_FLAYER');

    const startRes = Engine.resolveBoard([card, rubbleCard, rubbleCard, rubbleCard], 2, legend);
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
    assert.ok(sOk, `${card.id} invalid as Start card`);

    const exitRes = Engine.resolveBoard([rubbleCard, rubbleCard, rubbleCard, card], 2, legend);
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
    assert.ok(eOk, `${card.id} invalid as Exit card`);
  }
});

console.log('\n=== 2. Reworked Mechanics Tests ===');

test('Directional MEDUSA shoots N/E/S/W & omni-directional MIRROR reflects multiple Medusas at once', () => {
  // Single Mirror at (2,2) hit by Medusas from N (0,2), E (2,4), S (4,2), W (2,0)
  const res = resolve({
    '2,2': 'MIRROR',
    '0,2': 'MEDUSA:S',
    '2,4': 'MEDUSA:W',
    '4,2': 'MEDUSA:N',
    '2,0': 'MEDUSA:E',
    // Unreflected Medusa shooting N from (4,5) (distinct column from (2,4))
    '4,5': 'MEDUSA:N'
  });
  assert.strictEqual(res.grid[0][2].safe, true);
  assert.strictEqual(res.grid[2][4].safe, true);
  assert.strictEqual(res.grid[4][2].safe, true);
  assert.strictEqual(res.grid[2][0].safe, true);
  assert.strictEqual(res.grid[1][2].safe, true);
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[3][2].safe, true);
  assert.strictEqual(res.grid[2][1].safe, true);
  assert.strictEqual(res.grid[4][5].safe, false, 'Unreflected Medusa stays deadly');
  assert.strictEqual(res.grid[3][5].safe, false, 'Tile North of unreflected Medusa turns deadly');
});

test('MIMIC copies MEDUSA direction and logs clearly as Mimic (Paladin)', () => {
  const res = resolve({
    '1,1': 'MEDUSA:S',
    '1,2': 'MIMIC',
    '3,1': 'PALADIN',
    '3,2': 'MIMIC',
    '4,2': 'GOBLIN'
  });
  assert.strictEqual(res.grid[1][2].effectiveType, 'MEDUSA');
  assert.strictEqual(res.grid[1][2].effectiveDir, 'S');
  assert.strictEqual(res.grid[3][2].safe, true);
  assert.strictEqual(res.grid[4][2].safe, true);
  assert.ok(
    res.grid[4][2].effectsLog.some((m) => m.includes('Mimic (Paladin)')),
    'Expected Mimic (Paladin) label in inspector log'
  );
});

test('Reworked DRAGON is DEADLY, scorches 3x3 area, and is evaluated before PALADIN', () => {
  const res = resolve({
    '2,2': 'DRAGON',
    '1,1': 'RUBBLE',
    '2,3': 'RUBBLE',
    '2,4': 'PALADIN', // Paladin reaches (2,3) and (2,2)!
    '1,2': 'TORCH',   // Always SAFE
    '3,2': 'LAVA',
    '3,3': 'WALL'
  });
  assert.strictEqual(res.grid[1][1].safe, false, 'Dragon scorches diagonal neighbor');
  assert.strictEqual(res.grid[1][1].dragonScorch, true);
  assert.strictEqual(res.grid[1][2].safe, true, 'Torch stays Always-SAFE');
  assert.strictEqual(res.grid[2][3].safe, true, 'Paladin heals Dragon-scorched tile');
  assert.strictEqual(res.grid[2][2].safe, true, 'Paladin neutralizes Dragon itself');
  assert.strictEqual(res.grid[3][2].safe, false, 'Lava stays deadly');
  assert.strictEqual(res.grid[3][3].safe, false, 'Wall stays impassable');
});

test('PIRATE_SHIP safe alone; paired ships fire crossfire; outer pair wins vs CYCLOPS', () => {
  const alone = resolve({ '1,1': 'PIRATE_SHIP' });
  assert.strictEqual(alone.grid[1][1].safe, true);

  const pair = resolve({
    '1,0': 'PIRATE_SHIP',
    '1,2': 'RUBBLE',
    '1,4': 'PIRATE_SHIP',
    '3,1': 'PIRATE_SHIP',
    '3,3': 'WALL',
    '3,5': 'PIRATE_SHIP'
  });
  assert.strictEqual(pair.grid[1][0].safe, false);
  assert.strictEqual(pair.grid[1][2].safe, false);
  assert.strictEqual(pair.grid[1][2].pirateFire, true);
  assert.strictEqual(pair.grid[3][1].safe, true, 'Wall blocks Pirate Ship firing');

  const cyWins = resolve({
    '2,0': 'CYCLOPS',
    '2,1': 'PIRATE_SHIP',
    '2,2': 'GOBLIN',
    '2,3': 'PIRATE_SHIP',
    '2,4': 'CYCLOPS'
  });
  assert.strictEqual(cyWins.grid[2][1].safe, true, 'Outer Cyclops neutralizes inner Pirate Ships');
  assert.strictEqual(cyWins.grid[2][2].safe, true);

  const psWins = resolve({
    '2,0': 'PIRATE_SHIP',
    '2,1': 'CYCLOPS',
    '2,2': 'RUBBLE',
    '2,3': 'CYCLOPS',
    '2,4': 'PIRATE_SHIP'
  });
  assert.strictEqual(psWins.grid[2][1].safe, false, 'Outer Pirate Ships scorch inner Cyclopes');
  assert.strictEqual(psWins.grid[2][2].safe, false);
});

test('Always-SAFE tiles survive Mind Flayer, Medusa, and Pirate Ship', () => {
  const res = resolve({
    '0,3': 'MIND_FLAYER',
    '2,3': 'CLERIC',
    '2,4': 'PALADIN',
    '1,3': 'TORCH',
    '2,2': 'BRIDGE'
  });
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[2][4].safe, true);
  assert.strictEqual(res.grid[1][3].safe, true);
  assert.strictEqual(res.grid[2][2].safe, true);
});

console.log('\n=== 3. Percolation Summary (100 deals per size) ===');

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

for (const size of [2, 3, 4, 5]) {
  const rng = createSeededRng(6000 + size);
  let rawSolvable = 0, guarOk = 0, attempts = 0, safeSum = 0;
  for (let i = 0; i < 100; i++) {
    const raw = Engine.dealBoard(deckJson, size, { guaranteeSolvable: false, rng });
    if (raw.solvable) rawSolvable++;
    const guar = Engine.dealBoard(deckJson, size, { guaranteeSolvable: true, maxAttempts: 50, rng });
    if (guar.solvable) guarOk++;
    attempts += guar.attempts;
    let safe = 0;
    for (let r = 0; r < guar.rows; r++) {
      for (let c = 0; c < guar.cols; c++) if (Engine.isWalkable(guar.grid[r][c])) safe++;
    }
    safeSum += safe / (guar.rows * guar.cols);
  }
  console.log(
    `  ${size}×${size}: raw=${rawSolvable}% | guarantee(50)=${guarOk}% | avgAttempts=${(attempts / 100).toFixed(2)} | avgSafe=${((safeSum / 100) * 100).toFixed(1)}%`
  );
  assert.ok(guarOk >= 95);
}

console.log(`\nTotal passed: ${passed} tests.`);
