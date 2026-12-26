#!/usr/bin/env node
/**
 * 10,000-game statistical simulation per board size (2×2–5×5) for Dead End Deck.
 * Reports:
 * - Tile occurrence % and avg count per board grouped by rarity tier
 * - Raw solvability (win rate), percolation (AvgSafe %), shortest path, and Guar(50)
 * - Key combo co-occurrence % and actual rule activation %
 */
'use strict';

const fs = require('fs');
const path = require('path');

const deck = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'deck.json'), 'utf8'));
const Engine = require('../engine.js');
const { legend } = deck;

const GAMES_PER_SIZE = 10000;
const SIZES = [2, 3, 4, 5];

const RARITY_TIERS = [
  { name: 'Core Terrain', ids: ['WALL', 'RUBBLE'] },
  {
    name: 'Common (62–66)',
    ids: ['SHADOW', 'WOLF', 'ORC', 'DWARF', 'VAMPIRE', 'MINOTAUR', 'WITCH', 'CYCLOPS', 'GOBLIN', 'RAT', 'SKELETON', 'GHOST', 'SLIME', 'GARGOYLE']
  },
  {
    name: 'Uncommon (44–48)',
    ids: ['TORCH', 'MEDUSA', 'MIRROR', 'UNICORN', 'KNIGHT', 'PALADIN', 'BARD', 'DRUID', 'CLERIC', 'SPORES', 'MIMIC']
  },
  { name: 'Rare Bosses (30–31)', ids: ['DRAGON', 'ROGUE', 'MIND_FLAYER'] }
];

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

const deckCounts = {};
for (const c of deck.cards) {
  for (const row of c.tiles) {
    for (const raw of row) {
      const id = Engine.parseTileSpec(raw).type;
      deckCounts[id] = (deckCounts[id] || 0) + 1;
    }
  }
}

const COMBOS = [
  { key: 'TORCH_SHADOW_VAMP', label: 'Torch + Shadow/Vampire' },
  { key: 'MIRROR_MEDUSA', label: 'Mirror + Medusa' },
  { key: 'MIRROR_GHOST', label: 'Mirror + Ghost' },
  { key: 'MEDUSA_PETRIFY', label: 'Medusa petrifying monster' },
  { key: 'SPORES_RUBBLE', label: 'Spores + Rubble' },
  { key: 'BARD_SPORE_RUBBLE', label: 'Bard blocked by Spore-Rubble' },
  { key: 'SLIME_HEAT', label: 'Torch/Dragon + Slime' },
  { key: 'ORC_DWARF', label: 'Orc + Dwarf' },
  { key: 'CYCLOPS_BEAM', label: 'Cyclops beam (2+ in line)' },
  { key: 'SKELETON_UNDEAD', label: 'Skeleton + Shadow/Vampire' },
  { key: 'VAMPIRE_SHADOW', label: 'Vampire + Shadow' },
  { key: 'GHOST_WALL', label: 'Ghost + Wall' },
  { key: 'KNIGHT_FOES', label: 'Knight + low-tier foes' },
  { key: 'UNICORN_HEAL', label: 'Unicorn healing deadly tile' },
  { key: 'CLERIC_3', label: 'Cleric 3+ pacify' }
];

const results = {};

for (const sz of SIZES) {
  const rng = createSeededRng(29000 + sz);
  const pres = {};
  const tileSum = {};
  const actBoards = {};
  const comboCoOcc = {};
  const comboAct = {};
  for (const id of Object.keys(legend)) {
    pres[id] = 0;
    tileSum[id] = 0;
    actBoards[id] = 0;
  }
  for (const cb of COMBOS) {
    comboCoOcc[cb.key] = 0;
    comboAct[cb.key] = 0;
  }

  let solvable = 0;
  let safeSum = 0;
  let pathSum = 0;
  let maxGuarAtt = 0;
  let guarAttSum = 0;
  let guarFail = 0;

  // Estimate Guar(50) accurately on first 1,000 deals (and raw solvability/stats on all 10,000!)
  const GUAR_SAMPLES = 1000;
  const guarRng = createSeededRng(88000 + sz);
  for (let i = 0; i < GUAR_SAMPLES; i++) {
    const g = Engine.dealBoard(deck, sz, { guaranteeSolvable: true, maxAttempts: 50, rng: guarRng });
    if (!g.solvable) guarFail++;
    guarAttSum += g.attempts;
    if (g.attempts > maxGuarAtt) maxGuarAtt = g.attempts;
  }

  for (let i = 0; i < GAMES_PER_SIZE; i++) {
    const b = Engine.dealBoard(deck, sz, { guaranteeSolvable: false, rng });
    const { grid, rows, cols } = b;
    if (b.solvable) {
      solvable++;
      pathSum += b.bfsPath.length;
    }

    const seen = new Set();
    const act = new Set();
    let safeTiles = 0;
    let bardBlockedBySporeRubble = false;
    let medusaPetrifiedAny = false;
    let mirrorReflectedAny = false;
    let mirrorBanishedAny = false;
    let torchLitAny = false;
    let sporesInfectedAny = false;
    let knightSlainAny = false;
    let unicornHealedAny = false;
    let clericActiveAny = false;
    let orcDwarfActive = false;
    let slimeHeatActive = false;
    let skelUndeadActive = false;
    let vampShadowActive = false;
    let ghostWallActive = false;

    const extractCoord = (msg) => {
      const m = msg.match(/\((\d+),(\d+)\)/);
      return m ? `${m[1]},${m[2]}` : null;
    };
    const actCoords = {
      TORCH: new Set(),
      MEDUSA: new Set(),
      MIRROR: new Set(),
      ROGUE: new Set(),
      MIND_FLAYER: new Set(),
      SPORES: new Set(),
      DRAGON: new Set(),
      UNICORN: new Set(),
      KNIGHT: new Set(),
      PALADIN: new Set(),
      BARD: new Set(),
      DRUID: new Set()
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (Engine.isWalkable(t)) safeTiles++;
        const id = t.currentType;
        if (id === 'ENTRANCE' || id === 'EXIT') continue;
        seen.add(id);
        tileSum[id]++;

        if (t.medusaPetrified) medusaPetrifiedAny = true;
        if (t.medusaReflected) mirrorReflectedAny = true;
        if (t.ghostBanished) mirrorBanishedAny = true;
        if (t.sporeInfected) sporesInfectedAny = true;
        if (t.knightSlain) knightSlainAny = true;
        if (t.unicornHealed) unicornHealedAny = true;
        if (t.clericActive) clericActiveAny = true;

        if (id === 'BARD' && t.effectiveType === 'BARD') {
          for (const d of Engine.DIAG_LIST) {
            for (let step = 1; step <= 2; step++) {
              const nr = r + d.dr * step;
              const nc = c + d.dc * step;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
              const n = grid[nr][nc];
              if (n.effectiveType === 'WALL') break;
              if (n.sporeInfected && n.effectiveType === 'RUBBLE') {
                bardBlockedBySporeRubble = true;
              }
            }
          }
        }

        for (const msg of t.effectsLog) {
          const src = extractCoord(msg);
          if (msg.includes('lit by')) { torchLitAny = true; if (src) actCoords.TORCH.add(src); }
          if (msg.includes('banished by') && src) actCoords.MIRROR.add(src);
          if (msg.includes('reflected by') && src) actCoords.MIRROR.add(src);
          if (msg.includes('petrified by') && src) actCoords.MEDUSA.add(src);
          if (msg.includes('ambushed by') && src) actCoords.ROGUE.add(src);
          if (msg.includes('blasted by') && src) actCoords.MIND_FLAYER.add(src);
          if (msg.includes('infected by') && src) actCoords.SPORES.add(src);
          if (msg.includes('scorched by') && src) actCoords.DRAGON.add(src);
          if (msg.includes('healed by') && src) actCoords.UNICORN.add(src);
          if (msg.includes('slain by') && src) actCoords.KNIGHT.add(src);
          if (msg.includes('blessed by') && src) actCoords.PALADIN.add(src);
          if (msg.includes('charmed by') && src) actCoords.BARD.add(src);
          if (msg.includes('purified by') && src) actCoords.DRUID.add(src);
        }

        if (id === 'GOBLIN' && t.effectsLog.some((m) => m.startsWith('DEADLY') && m.includes('touching '))) act.add('GOBLIN');
        if (id === 'VAMPIRE' && t.effectsLog.some((m) => m.includes('Shadow in surrounding tiles'))) { act.add('VAMPIRE'); vampShadowActive = true; }
        if (id === 'GHOST' && t.effectsLog.some((m) => m.startsWith('DEADLY') && m.includes('Wall in surrounding tiles'))) { act.add('GHOST'); ghostWallActive = true; }
        if (id === 'RAT' && b.ratCount >= b.ratThreshold) act.add('RAT');
        if (id === 'WOLF' && t.effectsLog.some((m) => m.includes('touching another Dire Wolf'))) act.add('WOLF');
        if (id === 'ORC' && t.effectsLog.some((m) => m.includes('touching a Dwarf'))) { act.add('ORC'); orcDwarfActive = true; }
        if (id === 'DWARF' && t.effectsLog.some((m) => m.includes('touching an Orc'))) { act.add('DWARF'); orcDwarfActive = true; }
        if (id === 'MINOTAUR' && t.effectsLog.some((m) => m.startsWith('DEADLY') && m.includes('surrounding Walls'))) act.add('MINOTAUR');
        if (id === 'WITCH' && t.effectsLog.some((m) => m.includes('Witches in line'))) act.add('WITCH');
        if (id === 'SKELETON' && t.effectsLog.some((m) => m.includes('touching Shadow or Vampire'))) { act.add('SKELETON'); skelUndeadActive = true; }
        if (id === 'SLIME' && t.effectsLog.some((m) => m.includes('dried by nearby'))) { act.add('SLIME'); slimeHeatActive = true; }
        if (id === 'GARGOYLE' && t.effectsLog.some((m) => m.includes('outer edge'))) act.add('GARGOYLE');
        if (id === 'SHADOW' && (t.lit || t.druidPurified || t.pacified)) act.add('SHADOW');
        if (id === 'MIMIC' && t.mimicSource !== null) act.add('MIMIC');
        if (id === 'CLERIC' && t.clericActive) act.add('CLERIC');
        if (id === 'MEDUSA' && t.medusaReflected) act.add('MEDUSA');
      }
    }

    for (const key of ['TORCH', 'MEDUSA', 'MIRROR', 'ROGUE', 'MIND_FLAYER', 'SPORES', 'DRAGON', 'UNICORN', 'KNIGHT', 'PALADIN', 'BARD', 'DRUID']) {
      if (actCoords[key].size > 0) act.add(key);
    }
    if (b.cyclopsCorridors.length > 0) act.add('CYCLOPS');

    safeSum += safeTiles / (rows * cols);
    for (const id of seen) pres[id]++;
    for (const id of act) actBoards[id]++;

    // Combo co-occurrences & activations
    const has = (x) => seen.has(x);
    if (has('TORCH') && (has('SHADOW') || has('VAMPIRE'))) comboCoOcc.TORCH_SHADOW_VAMP++;
    if (torchLitAny) comboAct.TORCH_SHADOW_VAMP++;

    if (has('MIRROR') && has('MEDUSA')) comboCoOcc.MIRROR_MEDUSA++;
    if (mirrorReflectedAny) comboAct.MIRROR_MEDUSA++;

    if (has('MIRROR') && has('GHOST')) comboCoOcc.MIRROR_GHOST++;
    if (mirrorBanishedAny) comboAct.MIRROR_GHOST++;

    if (has('MEDUSA')) comboCoOcc.MEDUSA_PETRIFY++;
    if (medusaPetrifiedAny) comboAct.MEDUSA_PETRIFY++;

    if (has('SPORES') && has('RUBBLE')) comboCoOcc.SPORES_RUBBLE++;
    if (sporesInfectedAny) comboAct.SPORES_RUBBLE++;

    if (has('BARD') && has('SPORES') && has('RUBBLE')) comboCoOcc.BARD_SPORE_RUBBLE++;
    if (bardBlockedBySporeRubble) comboAct.BARD_SPORE_RUBBLE++;

    if (has('SLIME') && (has('TORCH') || has('DRAGON'))) comboCoOcc.SLIME_HEAT++;
    if (slimeHeatActive) comboAct.SLIME_HEAT++;

    if (has('ORC') && has('DWARF')) comboCoOcc.ORC_DWARF++;
    if (orcDwarfActive) comboAct.ORC_DWARF++;

    if (has('CYCLOPS')) comboCoOcc.CYCLOPS_BEAM++;
    if (b.cyclopsCorridors.length > 0) comboAct.CYCLOPS_BEAM++;

    if (has('SKELETON') && (has('SHADOW') || has('VAMPIRE'))) comboCoOcc.SKELETON_UNDEAD++;
    if (skelUndeadActive) comboAct.SKELETON_UNDEAD++;

    if (has('VAMPIRE') && has('SHADOW')) comboCoOcc.VAMPIRE_SHADOW++;
    if (vampShadowActive) comboAct.VAMPIRE_SHADOW++;

    if (has('GHOST') && has('WALL')) comboCoOcc.GHOST_WALL++;
    if (ghostWallActive) comboAct.GHOST_WALL++;

    if (has('KNIGHT') && (has('GOBLIN') || has('RAT') || has('SKELETON') || has('SLIME'))) comboCoOcc.KNIGHT_FOES++;
    if (knightSlainAny) comboAct.KNIGHT_FOES++;

    if (has('UNICORN')) comboCoOcc.UNICORN_HEAL++;
    if (unicornHealedAny) comboAct.UNICORN_HEAL++;

    if (has('CLERIC')) comboCoOcc.CLERIC_3++;
    if (clericActiveAny) comboAct.CLERIC_3++;
  }

  results[sz] = {
    solvPct: (solvable / GAMES_PER_SIZE) * 100,
    avgSafePct: (safeSum / GAMES_PER_SIZE) * 100,
    avgPath: solvable ? pathSum / solvable : 0,
    guarPct: ((GUAR_SAMPLES - guarFail) / GUAR_SAMPLES) * 100,
    guarAvgAtt: guarAttSum / GUAR_SAMPLES,
    guarMaxAtt: maxGuarAtt,
    pres,
    tileSum,
    actBoards,
    comboCoOcc,
    comboAct
  };
}

console.log(`\n=== 1. Win Rate & Percolation (${GAMES_PER_SIZE.toLocaleString()} raw deals/size; 1,000 Guar(50) deals/size) ===`);
console.log('  Board | Raw Solvable | Avg Safe | Avg Path | Guar(50) | Avg Att | Max Att');
console.log('  ------+--------------+----------+----------+----------+---------+--------');
for (const sz of SIZES) {
  const r = results[sz];
  console.log(
    `  ${sz}×${sz}   | ${r.solvPct.toFixed(2).padStart(11)}% | ${r.avgSafePct.toFixed(2).padStart(7)}% | ${r.avgPath.toFixed(1).padStart(8)} | ${r.guarPct.toFixed(1).padStart(7)}% | ${r.guarAvgAtt.toFixed(2).padStart(7)} | ${String(r.guarMaxAtt).padStart(7)}`
  );
}

console.log(`\n=== 2. Tile Occurrence % (avg count/board) by Rarity Tier (${GAMES_PER_SIZE.toLocaleString()} games/size) ===`);
for (const tier of RARITY_TIERS) {
  console.log(`\n  [${tier.name}]`);
  console.log('  Tile         | Deck |      2×2       |      3×3       |      4×4       |      5×5');
  console.log('  -------------+------+----------------+----------------+----------------+---------------');
  for (const id of tier.ids) {
    const cols = SIZES.map((sz) => {
      const pct = ((results[sz].pres[id] / GAMES_PER_SIZE) * 100).toFixed(1).padStart(5);
      const avg = (results[sz].tileSum[id] / GAMES_PER_SIZE).toFixed(2).padStart(5);
      return `${pct}% (${avg})`;
    });
    console.log(`  ${id.padEnd(12)} | ${String(deckCounts[id] || 0).padStart(4)} | ${cols.join(' | ')}`);
  }
}

console.log(`\n=== 3. Rule Activation When Present % (allBoards %) ===`);
console.log('  #  Rule         |      2×2      |      3×3      |      4×4      |      5×5');
console.log('  ----------------+---------------+---------------+---------------+--------------');
const ordered = Object.values(legend)
  .sort((a, b) => a.resolveOrder - b.resolveOrder)
  .map((e) => e.id)
  .filter((id) => id !== 'WALL' && id !== 'RUBBLE');
for (const id of ordered) {
  const num = String(legend[id].resolveOrder).padStart(2, ' ');
  const cols = SIZES.map((sz) => {
    const p = results[sz].pres[id];
    const a = results[sz].actBoards[id];
    const wp = p ? ((a / p) * 100).toFixed(0).padStart(3, ' ') : '  0';
    const all = ((a / GAMES_PER_SIZE) * 100).toFixed(0).padStart(3, ' ');
    return `${wp}% | ${all}%`;
  });
  console.log(`  ${num} ${id.padEnd(12)} | ${cols.join(' | ')}`);
}

console.log(`\n=== 4. Combo Co-Occurrence % | Trigger % (${GAMES_PER_SIZE.toLocaleString()} games/size) ===`);
console.log('  Combo                        |      2×2       |      3×3       |      4×4       |      5×5');
console.log('  -----------------------------+----------------+----------------+----------------+---------------');
for (const cb of COMBOS) {
  const cols = SIZES.map((sz) => {
    const co = ((results[sz].comboCoOcc[cb.key] / GAMES_PER_SIZE) * 100).toFixed(1).padStart(5);
    const ac = ((results[sz].comboAct[cb.key] / GAMES_PER_SIZE) * 100).toFixed(1).padStart(5);
    return `${co}% | ${ac}%`;
  });
  console.log(`  ${cb.label.padEnd(28)} | ${cols.join(' | ')}`);
}
