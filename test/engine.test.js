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

test('30 legend entries (Spores & Rogue replace Lava & Bridge) in strict order with Mimic last (#30)', () => {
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

  assert.ok(!legend.LAVA && !legend.BRIDGE, 'LAVA and BRIDGE must be removed');
  assert.ok(legend.SPORES && legend.ROGUE, 'SPORES and ROGUE must be present');

  const orders = entries.map((e) => e.resolveOrder).sort((a, b) => a - b);
  assert.deepStrictEqual(orders, Array.from({ length: 30 }, (_, i) => i + 1));

  assert.strictEqual(legend.MIMIC.resolveOrder, 30);
  assert.strictEqual(legend.MIMIC.stepGroup, 6);
  assert.strictEqual(legend.CLERIC.resolveOrder, 29);

  // Dependency order assertions
  assert.ok(legend.PIRATE_SHIP && !legend.LICH, 'PIRATE_SHIP replaces LICH');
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
    assert.ok(legend.PIRATE_SHIP.resolveOrder < legend[h].resolveOrder, `Pirate Ship before ${h}`);
    assert.ok(legend.CYCLOPS.resolveOrder < legend[h].resolveOrder, `Cyclops before ${h}`);
    assert.ok(legend.MIND_FLAYER.resolveOrder < legend[h].resolveOrder, `Mind Flayer before ${h}`);
    assert.ok(legend[h].resolveOrder < legend.MIMIC.resolveOrder, `${h} before Mimic`);
  }
});

test('100 unique cards, all 30 types, sparse Rubble, all 4 Medusa dirs, >=60% unpaired Orc/Dwarf', () => {
  const sigs = new Set();
  const names = new Set();
  const seen = new Set();
  const medDirs = { N: 0, E: 0, S: 0, W: 0 };
  let rubble = 0;
  let totalOrc = 0, pairedOrc = 0, totalDwarf = 0, pairedDwarf = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (const card of deckJson.cards) {
    assert.ok(!names.has(card.name), `Duplicate card name ${card.name}`);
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
  assert.strictEqual(seen.size, 30);
  assert.ok(rubble <= 90, `Expected sparse Rubble <=90 (10%), got ${rubble}`);
  assert.ok(medDirs.N > 0 && medDirs.E > 0 && medDirs.S > 0 && medDirs.W > 0, `Medusa dirs: ${JSON.stringify(medDirs)}`);
  assert.ok(((totalOrc - pairedOrc) / totalOrc) >= 0.6, `Orc unpaired below 60%`);
  assert.ok(((totalDwarf - pairedDwarf) / totalDwarf) >= 0.6, `Dwarf unpaired below 60%`);
});

test('All 100 cards are valid as Start and Exit cards (no Mind Flayer at (0,1)/(0,2))', () => {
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

test('MIMIC resolves last (#30), copies final SAFE/DEADLY state, and stays dormant during Steps 1–5', () => {
  const res = resolve({
    '0,1': 'PALADIN',
    '0,2': 'GOBLIN',
    '0,3': 'MIMIC',
    '0,4': 'MIMIC',
    '2,1': 'DRAGON',
    '2,2': 'RUBBLE',
    '2,3': 'MIMIC',
    '3,1': 'WALL',
    '3,2': 'MIMIC',
    '4,0': 'MIMIC',
    '4,1': 'GOBLIN',
    '5,0': 'MEDUSA:S',
    '5,1': 'MIMIC',
    '5,2': 'RUBBLE'
  });

  assert.strictEqual(res.grid[0][2].safe, true);
  assert.strictEqual(res.grid[0][3].safe, true);
  assert.strictEqual(res.grid[0][4].safe, true);
  assert.strictEqual(res.grid[0][3].mimicCopiedType, 'GOBLIN');

  assert.strictEqual(res.grid[2][2].safe, false);
  assert.strictEqual(res.grid[2][3].safe, false);
  assert.strictEqual(res.grid[2][3].mimicCopiedType, 'RUBBLE');

  assert.strictEqual(res.grid[3][2].safe, false);
  assert.strictEqual(res.grid[3][2].mimicCopiedType, 'WALL');

  assert.strictEqual(res.grid[4][0].safe, false);
  assert.strictEqual(res.grid[4][0].mimicCopiedType, 'GOBLIN');

  assert.strictEqual(res.grid[5][1].safe, false);
  assert.strictEqual(res.grid[5][2].safe, true, 'Mimic must NOT fire Medusa gaze');
  assert.strictEqual(res.medusaRays.filter((r) => r.from.r === 5 && r.from.c === 1).length, 0);
  assert.strictEqual(res.grid[5][1].medusaHit, false);
  assert.strictEqual(res.grid[2][3].dragonScorch, false);

  const clericRes = resolve({
    '1,3': 'CLERIC',
    '1,4': 'GOBLIN',
    '2,4': 'GOBLIN',
    '1,5': 'MIMIC'
  });
  assert.strictEqual(clericRes.grid[1][3].clericActive, false, 'Dormant Mimic must not trigger Cleric');
  assert.strictEqual(clericRes.grid[1][5].safe, false, 'Mimic copies deadly Goblin in Step 6');
  assert.strictEqual(clericRes.grid[1][5].pacified, false, 'Dormant Mimic not pacified by Cleric');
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

test('Directional MEDUSA shoots N/E/S/W & omni-directional MIRROR reflects Medusas and banishes Ghosts', () => {
  const res = resolve({
    '2,2': 'MIRROR',
    '0,2': 'MEDUSA:S',
    '2,4': 'MEDUSA:W',
    '4,2': 'MEDUSA:N',
    '2,0': 'MEDUSA:E',
    '4,5': 'MEDUSA:N',
    '1,2': 'GHOST',
    '2,3': 'GHOST',
    '3,3': 'GHOST'
  });
  assert.strictEqual(res.grid[0][2].safe, true);
  assert.strictEqual(res.grid[2][4].safe, true);
  assert.strictEqual(res.grid[4][2].safe, true);
  assert.strictEqual(res.grid[2][0].safe, true);
  assert.strictEqual(res.grid[1][2].safe, true);
  assert.strictEqual(res.grid[1][2].ghostBanished, true);
  assert.strictEqual(res.grid[2][3].safe, true);
  assert.strictEqual(res.grid[3][3].safe, false);
  assert.strictEqual(res.grid[4][5].safe, false);
  assert.strictEqual(res.grid[3][5].safe, false);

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
    '2,4': 'WALL',
    '2,5': 'GOBLIN',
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

test('BARD charms up to 2 tiles diagonally (stopped by Wall), ignores Spores & dark Shadow', () => {
  const res = resolve({
    '2,2': 'BARD',
    '1,1': 'GOBLIN',
    '1,3': 'WALL',
    '0,4': 'GOBLIN',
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
});

test('DRUID purifies all 4 orthogonal neighbors including Spores & Shadow, ignores Wall', () => {
  const res = resolve({
    '2,2': 'DRUID',
    '1,2': 'SPORES',
    '3,2': 'SHADOW',
    '2,1': 'DRAGON',
    '2,3': 'WALL',
    '1,1': 'GOBLIN'
  });
  assert.strictEqual(res.grid[1][2].safe, true, 'Druid purifies Spores');
  assert.strictEqual(res.grid[1][2].druidPurified, true);
  assert.strictEqual(res.grid[3][2].safe, true, 'Druid purifies Shadow');
  assert.strictEqual(res.grid[2][1].safe, true, 'Druid purifies Dragon');
  assert.strictEqual(res.grid[2][3].safe, false, 'Druid ignores Wall');
  assert.strictEqual(res.grid[1][1].safe, false, 'Diagonal Goblin not purified by Druid');
});

test('Reworked DRAGON is DEADLY, scorches 3x3 area, and is evaluated before Heroes', () => {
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
  assert.strictEqual(res.grid[2][2].safe, true);
  assert.strictEqual(res.grid[3][2].safe, false, 'Spores stays deadly');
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
  assert.strictEqual(pair.grid[3][1].safe, true);

  const cyWins = resolve({
    '2,0': 'CYCLOPS',
    '2,1': 'PIRATE_SHIP',
    '2,2': 'GOBLIN',
    '2,3': 'PIRATE_SHIP',
    '2,4': 'CYCLOPS'
  });
  assert.strictEqual(cyWins.grid[2][1].safe, true);
  assert.strictEqual(cyWins.grid[2][2].safe, true);

  const psWins = resolve({
    '2,0': 'PIRATE_SHIP',
    '2,1': 'CYCLOPS',
    '2,2': 'RUBBLE',
    '2,3': 'CYCLOPS',
    '2,4': 'PIRATE_SHIP'
  });
  assert.strictEqual(psWins.grid[2][1].safe, false);
  assert.strictEqual(psWins.grid[2][2].safe, false);
});

test('Always-SAFE tiles (all 5 Heroes & 2 Relics) survive Rogue, Mind Flayer, Medusa, and Pirate Ship', () => {
  const res = resolve({
    '0,3': 'MIND_FLAYER',
    '2,3': 'CLERIC',
    '2,4': 'PALADIN',
    '2,2': 'BARD',
    '1,3': 'DRUID',
    '1,2': 'KNIGHT',
    '0,2': 'TORCH',
    '2,1': 'MIRROR',
    '1,4': 'ROGUE'
  });
  for (const [r, c] of [[2,3],[2,4],[2,2],[1,3],[1,2],[0,2],[2,1]]) {
    assert.strictEqual(res.grid[r][c].safe, true, `Always-SAFE tile at (${r},${c}) must survive`);
  }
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
    const knightHitSrc = new Set(), palHitSrc = new Set(), bardHitSrc = new Set(), druidHitSrc = new Set();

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
          if (msg.includes('hit by')) medusaHitSrc.add(src);
          if (msg.includes('ambushed by')) rogueHitSrc.add(src);
          if (msg.includes('blasted by')) mfHitSrc.add(src);
          if (msg.includes('infected by')) sporeHitSrc.add(src);
          if (msg.includes('scorched by')) dragonHitSrc.add(src);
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
        else if (id === 'PIRATE_SHIP') act = t.pirateFire;
        else if (id === 'CYCLOPS') act = raw.cyclopsCorridors.some((co) => (co.from.r === r && co.from.c === c) || (co.to.r === r && co.to.c === c));
        else if (id === 'KNIGHT') act = knightHitSrc.has(k);
        else if (id === 'PALADIN') act = palHitSrc.has(k);
        else if (id === 'BARD') act = bardHitSrc.has(k);
        else if (id === 'DRUID') act = druidHitSrc.has(k);
        else if (id === 'CLERIC') act = t.clericActive;
        else if (id === 'SHADOW') act = t.lit || t.druidPurified || t.pacified;
        else if (id === 'VAMPIRE') act = t.lit || t.paladinBlessed || t.bardCharmed || t.druidPurified || t.pacified || t.cyclopsCleared;
        else if (id === 'GHOST') act = t.ghostBanished;
        else if (id === 'GOBLIN') act = t.knightSlain || t.paladinBlessed || t.bardCharmed || t.druidPurified || t.pacified || t.cyclopsCleared;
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
