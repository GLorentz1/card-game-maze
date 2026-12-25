/**
 * Dead End Deck — Classic D&D Pen-and-Paper Resolution Engine (v6).
 * Features:
 * - Strict top-to-bottom algorithm order matching the Field Guide (#1 -> #23)
 * - Directional Medusa (N/E/S/W) & omni-directional Mirror (reflects all directions)
 * - Reworked Dragon (DEADLY, 3x3 scorch evaluated before Paladin & Cleric)
 * - Pirate Ship vs. Cyclops enveloping corridors (outer pair wins!)
 * - Mimic copies both effectiveType and effectiveDir (and logs clearly as "Mimic (X)")
 * - Always-SAFE invariant for Entrance, Exit, Torch, Bridge, Mirror, Paladin, Cleric
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeadEndEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIRS = {
    N: { dr: -1, dc: 0 },
    E: { dr: 0, dc: 1 },
    S: { dr: 1, dc: 0 },
    W: { dr: 0, dc: -1 }
  };
  const ORTHO_LIST = ['N', 'E', 'S', 'W'];
  const RAT_THRESHOLD = 5;
  const WITCH_LINE_THRESHOLD = 3;
  const MINOTAUR_WALL_THRESHOLD = 2;
  const CLERIC_THRESHOLD = 3;
  const ALWAYS_SAFE_TYPES = new Set([
    'ENTRANCE',
    'EXIT',
    'TORCH',
    'BRIDGE',
    'MIRROR',
    'PALADIN',
    'CLERIC'
  ]);

  function parseTileSpec(raw) {
    if (typeof raw === 'string' && raw.includes(':')) {
      const [type, dir] = raw.split(':');
      return { type, dir: DIRS[dir] ? dir : 'E' };
    }
    return { type: raw, dir: raw === 'MEDUSA' ? 'E' : null };
  }

  function inBounds(r, c, rows, cols) {
    return r >= 0 && r < rows && c >= 0 && c < cols;
  }

  function isEndpoint(tile) {
    return tile.isEntrance || tile.isExit;
  }

  function isAlwaysSafe(tile) {
    return isEndpoint(tile) || ALWAYS_SAFE_TYPES.has(tile.effectiveType);
  }

  function isMonsterType(type, legend) {
    const def = legend[type];
    return Boolean(def && def.category === 'CREATURE');
  }

  function isWallTile(tile) {
    return tile.currentType === 'WALL' || tile.effectiveType === 'WALL';
  }

  function isWalkable(tile) {
    return tile.safe === true && !isWallTile(tile);
  }

  function sourceLabel(tile, typeName) {
    return tile.currentType === 'MIMIC' ? `Mimic (${typeName})` : typeName;
  }

  function createGridFromCards(cards, boardCardsPerSide, legend) {
    const cardSize = 3;
    const rows = boardCardsPerSide * cardSize;
    const cols = boardCardsPerSide * cardSize;
    const grid = Array.from({ length: rows }, () => new Array(cols));

    for (let cr = 0; cr < boardCardsPerSide; cr++) {
      for (let cc = 0; cc < boardCardsPerSide; cc++) {
        const cardIndex = cr * boardCardsPerSide + cc;
        const card = cards[cardIndex];
        for (let lr = 0; lr < cardSize; lr++) {
          for (let lc = 0; lc < cardSize; lc++) {
            const r = cr * cardSize + lr;
            const c = cc * cardSize + lc;
            const parsed = parseTileSpec(card.tiles[lr][lc]);
            const def = legend[parsed.type];
            grid[r][c] = {
              row: r,
              col: c,
              cardRow: cr,
              cardCol: cc,
              cardIndex,
              cardId: card.id,
              cardName: card.name,
              isEntrance: false,
              isExit: false,
              baseType: parsed.type,
              baseDir: parsed.dir,
              currentType: parsed.type,
              currentDir: parsed.dir,
              effectiveType: parsed.type,
              effectiveDir: parsed.dir,
              safe: def ? Boolean(def.defaultSafe) : false,
              lit: false,
              bridged: false,
              mimicSource: null,
              medusaReflected: false,
              medusaHit: false,
              mindBlast: false,
              dragonScorch: false,
              pirateFire: false,
              cyclopsCleared: false,
              paladinBlessed: false,
              pacified: false,
              clericActive: false,
              clericThreatCount: 0,
              effectsLog: []
            };
          }
        }
      }
    }

    const entrance = grid[0][0];
    entrance.isEntrance = true;
    entrance.currentType = 'ENTRANCE';
    entrance.effectiveType = 'ENTRANCE';
    entrance.currentDir = null;
    entrance.effectiveDir = null;
    entrance.safe = true;
    entrance.effectsLog.push('Entrance (always SAFE)');

    const exit = grid[rows - 1][cols - 1];
    exit.isExit = true;
    exit.currentType = 'EXIT';
    exit.effectiveType = 'EXIT';
    exit.currentDir = null;
    exit.effectiveDir = null;
    exit.safe = true;
    exit.effectsLog.push('Exit (always SAFE)');

    return grid;
  }

  function resolveFromGrid(grid, legend) {
    const rows = grid.length;
    const cols = grid[0].length;

    const torchRays = [];
    const bridgeRays = [];
    const medusaRays = [];
    const mindBlasts = [];
    const pirateCorridors = [];
    const cyclopsCorridors = [];
    const paladinCrosses = [];

    function countOrthoEffective(r, c, targetType) {
      let count = 0;
      for (const dirName of ORTHO_LIST) {
        const d = DIRS[dirName];
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (!inBounds(nr, nc, rows, cols)) continue;
        if (grid[nr][nc].effectiveType === targetType) count++;
      }
      return count;
    }

    // =========================================================================
    // STEP 1 — Base Tiles & Mimic Copy (left neighbor; right on left edge)
    // =========================================================================
    function resolveMimic(r, c) {
      const visited = new Set([`${r},${c}`]);
      let cr = r;
      let cc = c;
      while (true) {
        const nextC = cc === 0 ? cc + 1 : cc - 1;
        if (!inBounds(cr, nextC, rows, cols)) {
          return { type: 'RUBBLE', dir: null, src: null, note: 'nothing to copy (safe Rubble)' };
        }
        const key = `${cr},${nextC}`;
        if (visited.has(key)) {
          return { type: 'RUBBLE', dir: null, src: null, note: 'copy loop (safe Rubble)' };
        }
        visited.add(key);
        const neighbor = grid[cr][nextC];
        if (neighbor.currentType === 'MIMIC') {
          cc = nextC;
          continue;
        }
        if (isEndpoint(neighbor)) {
          return { type: 'RUBBLE', dir: null, src: { r: cr, c: nextC }, note: 'copied safe floor' };
        }
        const name = legend[neighbor.currentType] ? legend[neighbor.currentType].name : neighbor.currentType;
        return {
          type: neighbor.currentType,
          dir: neighbor.currentDir,
          src: { r: cr, c: nextC },
          note: `copied ${name} from (${cr},${nextC})`
        };
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.currentType !== 'MIMIC') continue;
        const copied = resolveMimic(r, c);
        t.effectiveType = copied.type;
        t.effectiveDir = copied.dir;
        t.mimicSource = copied.src;
        t.effectsLog.push(`Mimic ${copied.note}`);
      }
    }

    // Set base SAFE/DEADLY values (Step 1)
    let ratCount = 0;
    const witchRowCount = new Array(rows).fill(0);
    const witchColCount = new Array(cols).fill(0);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        const type = t.effectiveType;
        if (type === 'RAT') ratCount++;
        if (type === 'WITCH') {
          witchRowCount[r]++;
          witchColCount[c]++;
        }
        if (
          type === 'ENTRANCE' ||
          type === 'EXIT' ||
          type === 'RUBBLE' ||
          type === 'TORCH' ||
          type === 'BRIDGE' ||
          type === 'MIRROR' ||
          type === 'PALADIN' ||
          type === 'CLERIC' ||
          type === 'PIRATE_SHIP'
        ) {
          t.safe = true;
        } else {
          t.safe = false;
        }
      }
    }

    // =========================================================================
    // STEP 2 — Local & Count Rules (Rat, Wolf, Orc, Dwarf, Minotaur, Witch)
    // =========================================================================
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        const type = t.effectiveType;

        if (type === 'RAT') {
          t.safe = ratCount < RAT_THRESHOLD;
          t.effectsLog.push(
            t.safe
              ? `SAFE (${ratCount}/${RAT_THRESHOLD} Rats)`
              : `DEADLY (${ratCount}/${RAT_THRESHOLD} Rats on board)`
          );
        } else if (type === 'WOLF') {
          const touchingWolf = countOrthoEffective(r, c, 'WOLF') > 0;
          t.safe = !touchingWolf;
          t.effectsLog.push(touchingWolf ? 'DEADLY (touching another Dire Wolf)' : 'SAFE (alone)');
        } else if (type === 'ORC') {
          const fighting = countOrthoEffective(r, c, 'DWARF') > 0;
          t.safe = fighting;
          t.effectsLog.push(fighting ? 'SAFE (touching a Dwarf)' : 'DEADLY (no adjacent Dwarf)');
        } else if (type === 'DWARF') {
          const fighting = countOrthoEffective(r, c, 'ORC') > 0;
          t.safe = fighting;
          t.effectsLog.push(fighting ? 'SAFE (touching an Orc)' : 'DEADLY (no adjacent Orc)');
        } else if (type === 'MINOTAUR') {
          const walls = countOrthoEffective(r, c, 'WALL');
          t.safe = walls < MINOTAUR_WALL_THRESHOLD;
          t.effectsLog.push(
            t.safe
              ? `SAFE (${walls}/${MINOTAUR_WALL_THRESHOLD} Walls)`
              : `DEADLY (touching ${walls} Walls)`
          );
        } else if (type === 'WITCH') {
          const rCnt = witchRowCount[r];
          const cCnt = witchColCount[c];
          t.safe = rCnt < WITCH_LINE_THRESHOLD && cCnt < WITCH_LINE_THRESHOLD;
          t.effectsLog.push(
            t.safe
              ? `SAFE (row=${rCnt}, col=${cCnt})`
              : `DEADLY (3+ Witches in line: row=${rCnt}, col=${cCnt})`
          );
        }
      }
    }

    // =========================================================================
    // STEP 3 — Rays & Directional (Torch, Bridge, Medusa+Mirror, Mind Flayer)
    // =========================================================================
    function castRay(originR, originC, dirName, onTile, recordArr) {
      const d = DIRS[dirName];
      let nr = originR + d.dr;
      let nc = originC + d.dc;
      let lastR = originR;
      let lastC = originC;
      while (inBounds(nr, nc, rows, cols)) {
        const target = grid[nr][nc];
        if (target.effectiveType === 'WALL') break;
        onTile(target);
        lastR = nr;
        lastC = nc;
        nr += d.dr;
        nc += d.dc;
      }
      if (lastR !== originR || lastC !== originC) {
        recordArr.push({ from: { r: originR, c: originC }, to: { r: lastR, c: lastC } });
      }
    }

    // Torch rays: turn Shadows and Vampires SAFE (stopped by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'TORCH') continue;
        const src = sourceLabel(t, 'Torch');
        t.lit = true;
        for (const dirName of ORTHO_LIST) {
          castRay(r, c, dirName, (target) => {
            target.lit = true;
            if (target.effectiveType === 'SHADOW' || target.effectiveType === 'VAMPIRE') {
              target.safe = true;
              target.effectsLog.push(`SAFE (lit by ${src} (${r},${c}))`);
            }
          }, torchRays);
        }
      }
    }

    // Bridge rays: turn Lava SAFE (stopped by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'BRIDGE') continue;
        const src = sourceLabel(t, 'Bridge');
        for (const dirName of ORTHO_LIST) {
          castRay(r, c, dirName, (target) => {
            if (target.effectiveType === 'LAVA') {
              target.bridged = true;
              target.safe = true;
              target.effectsLog.push(`SAFE (bridged by ${src} (${r},${c}))`);
            }
          }, bridgeRays);
        }
      }
    }

    // Directional Medusa (N/E/S/W) + Omni-Directional Mirror
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'MEDUSA') continue;
        const dirName = t.effectiveDir && DIRS[t.effectiveDir] ? t.effectiveDir : 'E';
        const d = DIRS[dirName];
        const src = sourceLabel(t, 'Medusa');

        let hitMirror = false;
        let mirrorPos = null;
        const targets = [];
        let lastR = r;
        let lastC = c;
        let nr = r + d.dr;
        let nc = c + d.dc;

        while (inBounds(nr, nc, rows, cols)) {
          const target = grid[nr][nc];
          if (target.effectiveType === 'WALL') break;
          lastR = nr;
          lastC = nc;
          if (target.effectiveType === 'MIRROR') {
            hitMirror = true;
            mirrorPos = { r: nr, c: nc };
            break;
          }
          targets.push(target);
          nr += d.dr;
          nc += d.dc;
        }

        if (hitMirror) {
          t.safe = true;
          t.medusaReflected = true;
          const mLabel = sourceLabel(grid[mirrorPos.r][mirrorPos.c], 'Mirror');
          t.effectsLog.push(`SAFE (reflected by ${mLabel} (${mirrorPos.r},${mirrorPos.c}))`);
          medusaRays.push({ from: { r, c }, to: mirrorPos, dir: dirName, reflected: true });
        } else {
          t.safe = false;
          t.effectsLog.push(`DEADLY (looking ${dirName})`);
          if (lastR !== r || lastC !== c) {
            medusaRays.push({ from: { r, c }, to: { r: lastR, c: lastC }, dir: dirName, reflected: false });
          }
          for (const target of targets) {
            if (isAlwaysSafe(target) || target.effectiveType === 'WALL' || target.effectiveType === 'LAVA') continue;
            target.safe = false;
            target.medusaHit = true;
            target.effectsLog.push(`DEADLY (hit by ${src} (${r},${c}))`);
          }
        }
      }
    }

    // Mind Flayer T-shape blast: 1 down (stem), then 3 across below that (blocked by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'MIND_FLAYER') continue;
        if (!inBounds(r + 1, c, rows, cols)) continue;
        if (grid[r + 1][c].effectiveType === 'WALL') continue;
        const src = sourceLabel(t, 'Mind Flayer');

        const candidates = [
          { r: r + 1, c },
          { r: r + 2, c: c - 1 },
          { r: r + 2, c },
          { r: r + 2, c: c + 1 }
        ];
        const hitPoints = [];
        for (const pt of candidates) {
          if (!inBounds(pt.r, pt.c, rows, cols)) continue;
          const target = grid[pt.r][pt.c];
          if (target.effectiveType === 'WALL') continue;
          hitPoints.push(pt);
          if (isAlwaysSafe(target) || target.effectiveType === 'LAVA') continue;
          target.safe = false;
          target.mindBlast = true;
          target.effectsLog.push(`DEADLY (blasted by ${src} (${r},${c}))`);
        }
        if (hitPoints.length) {
          mindBlasts.push({ origin: { r, c }, tiles: hitPoints });
        }
      }
    }

    // =========================================================================
    // STEP 4 — Area & Corridor Powers (Dragon 3x3, Pirate Ship vs. Cyclops)
    // =========================================================================
    // Reworked Dragon: DEADLY and scorches all 8 surrounding tiles (3x3)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'DRAGON') continue;
        const src = sourceLabel(t, 'Dragon');
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(nr, nc, rows, cols)) continue;
            const n = grid[nr][nc];
            if (isAlwaysSafe(n) || n.effectiveType === 'WALL' || n.effectiveType === 'LAVA') continue;
            n.safe = false;
            n.dragonScorch = true;
            n.effectsLog.push(`DEADLY (scorched by ${src} (${r},${c}))`);
          }
        }
      }
    }

    // Pirate Ship vs. Cyclops enveloping corridors (Outer Pair Wins!)
    const allCorridors = [];

    function processWallFreeRun(coords) {
      if (coords.length < 2) return;
      const pirateIdx = [];
      const cyclopsIdx = [];
      for (let i = 0; i < coords.length; i++) {
        const pt = coords[i];
        const type = grid[pt.r][pt.c].effectiveType;
        if (type === 'PIRATE_SHIP') pirateIdx.push(i);
        if (type === 'CYCLOPS') cyclopsIdx.push(i);
      }

      let pCorr = null;
      let cCorr = null;
      if (pirateIdx.length >= 2) {
        const first = pirateIdx[0];
        const last = pirateIdx[pirateIdx.length - 1];
        pCorr = { kind: 'PIRATE_SHIP', coords, first, last, span: last - first, suppressed: false };
      }
      if (cyclopsIdx.length >= 2) {
        const first = cyclopsIdx[0];
        const last = cyclopsIdx[cyclopsIdx.length - 1];
        cCorr = { kind: 'CYCLOPS', coords, first, last, span: last - first, suppressed: false };
      }

      if (pCorr && cCorr) {
        if (cCorr.first < pCorr.first && pCorr.last < cCorr.last) {
          pCorr.suppressed = true;
          for (const idx of pirateIdx) {
            const pt = coords[idx];
            grid[pt.r][pt.c].effectsLog.push('Enveloped by outer Cyclops pair — neutralized!');
          }
        } else if (pCorr.first < cCorr.first && cCorr.last < pCorr.last) {
          cCorr.suppressed = true;
          for (const idx of cyclopsIdx) {
            const pt = coords[idx];
            grid[pt.r][pt.c].effectsLog.push('Enveloped by outer Pirate Ship pair — cannon fire wins!');
          }
        }
      }

      if (cCorr && !cCorr.suppressed) allCorridors.push(cCorr);
      if (pCorr && !pCorr.suppressed) allCorridors.push(pCorr);
    }

    for (let r = 0; r < rows; r++) {
      let run = [];
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'WALL') {
          processWallFreeRun(run);
          run = [];
        } else {
          run.push({ r, c });
        }
      }
      processWallFreeRun(run);
    }

    for (let c = 0; c < cols; c++) {
      let run = [];
      for (let r = 0; r < rows; r++) {
        if (grid[r][c].effectiveType === 'WALL') {
          processWallFreeRun(run);
          run = [];
        } else {
          run.push({ r, c });
        }
      }
      processWallFreeRun(run);
    }

    // Sort by span ascending so wider outer pairs override narrower inner pairs.
    allCorridors.sort((a, b) => {
      if (a.span !== b.span) return a.span - b.span;
      if (a.kind === b.kind) return 0;
      return a.kind === 'CYCLOPS' ? -1 : 1;
    });

    for (const corr of allCorridors) {
      const fromPt = corr.coords[corr.first];
      const toPt = corr.coords[corr.last];
      if (corr.kind === 'CYCLOPS') {
        cyclopsCorridors.push({ from: fromPt, to: toPt });
        for (let i = corr.first + 1; i < corr.last; i++) {
          const pt = corr.coords[i];
          const t = grid[pt.r][pt.c];
          if (isAlwaysSafe(t)) continue;
          if (isMonsterType(t.effectiveType, legend)) {
            t.safe = true;
            t.cyclopsCleared = true;
            t.pirateFire = false;
            t.dragonScorch = false;
            t.mindBlast = false;
            t.medusaHit = false;
            t.effectsLog.push(`SAFE (Cyclops beam (${fromPt.r},${fromPt.c})–(${toPt.r},${toPt.c}))`);
          }
        }
      } else {
        pirateCorridors.push({ from: fromPt, to: toPt });
        for (let i = corr.first; i <= corr.last; i++) {
          const pt = corr.coords[i];
          const t = grid[pt.r][pt.c];
          if (isAlwaysSafe(t) || t.effectiveType === 'WALL') continue;
          t.safe = false;
          t.pirateFire = true;
          t.cyclopsCleared = false;
          t.effectsLog.push(`DEADLY (Pirate Ship crossfire (${fromPt.r},${fromPt.c})–(${toPt.r},${toPt.c}))`);
        }
      }
    }

    // =========================================================================
    // STEP 5 — Final Holy Overrides (Paladin 2-Tile Cross & Cleric 3x3 Pacify)
    // =========================================================================
    const deadlyMonsterSnap = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => {
        const t = grid[r][c];
        return isMonsterType(t.effectiveType, legend) && !t.safe;
      })
    );

    // Paladin 2-tile holy cross (+) stopped by Wall
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'PALADIN') continue;
        const src = sourceLabel(t, 'Paladin');
        for (const dirName of ORTHO_LIST) {
          const d = DIRS[dirName];
          let lastR = r;
          let lastC = c;
          for (let step = 1; step <= 2; step++) {
            const nr = r + d.dr * step;
            const nc = c + d.dc * step;
            if (!inBounds(nr, nc, rows, cols)) break;
            const n = grid[nr][nc];
            if (n.effectiveType === 'WALL') break;
            lastR = nr;
            lastC = nc;
            if (n.effectiveType === 'LAVA') continue;
            const isCursed = n.dragonScorch || n.pirateFire || n.mindBlast || n.medusaHit;
            if (deadlyMonsterSnap[nr][nc] || isCursed) {
              n.safe = true;
              n.paladinBlessed = true;
              n.effectsLog.push(`SAFE (blessed by ${src} (${r},${c}))`);
            }
          }
          if (lastR !== r || lastC !== c) {
            paladinCrosses.push({ from: { r, c }, to: { r: lastR, c: lastC } });
          }
        }
      }
    }

    // Cleric 3x3 pacify aura when 3+ deadly monsters surround them
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType !== 'CLERIC') continue;
        const src = sourceLabel(t, 'Cleric');
        let threats = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (inBounds(nr, nc, rows, cols) && deadlyMonsterSnap[nr][nc]) {
              threats++;
            }
          }
        }
        t.clericThreatCount = threats;
        if (threats >= CLERIC_THRESHOLD) {
          t.clericActive = true;
          t.effectsLog.push(`Pacifying 8 neighbors (${threats} deadly monsters nearby)`);
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr;
              const nc = c + dc;
              if (!inBounds(nr, nc, rows, cols)) continue;
              const n = grid[nr][nc];
              if (n.effectiveType === 'WALL' || n.effectiveType === 'LAVA') continue;
              n.safe = true;
              n.pacified = true;
              n.effectsLog.push(`SAFE (pacified by ${src} (${r},${c}))`);
            }
          }
        } else {
          t.effectsLog.push(`Quiet (${threats}/${CLERIC_THRESHOLD} deadly monsters nearby)`);
        }
      }
    }

    // Final Always-SAFE invariant
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (isAlwaysSafe(grid[r][c])) {
          grid[r][c].safe = true;
        }
      }
    }

    const bfsPath = findShortestPath(grid);

    return {
      grid,
      rows,
      cols,
      torchRays,
      bridgeRays,
      medusaRays,
      mindBlasts,
      pirateCorridors,
      cyclopsCorridors,
      paladinCrosses,
      bfsPath,
      solvable: bfsPath !== null,
      ratCount,
      ratThreshold: RAT_THRESHOLD
    };
  }

  function resolveBoard(cards, boardCardsPerSide, legend) {
    const grid = createGridFromCards(cards, boardCardsPerSide, legend);
    const resolved = resolveFromGrid(grid, legend);
    return {
      ...resolved,
      boardCardsPerSide
    };
  }

  function findShortestPath(grid) {
    const rows = grid.length;
    const cols = grid[0].length;
    const goalR = rows - 1;
    const goalC = cols - 1;

    if (!isWalkable(grid[0][0]) || !isWalkable(grid[goalR][goalC])) {
      return null;
    }

    const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
    const parent = Array.from({ length: rows }, () => new Array(cols).fill(null));
    const queue = [{ r: 0, c: 0 }];
    visited[0][0] = true;
    let head = 0;

    while (head < queue.length) {
      const cur = queue[head++];
      if (cur.r === goalR && cur.c === goalC) {
        const path = [];
        let node = cur;
        while (node) {
          path.push({ r: node.r, c: node.c });
          node = parent[node.r][node.c];
        }
        path.reverse();
        return path;
      }
      for (const dirName of ORTHO_LIST) {
        const d = DIRS[dirName];
        const nr = cur.r + d.dr;
        const nc = cur.c + d.dc;
        if (!inBounds(nr, nc, rows, cols) || visited[nr][nc]) continue;
        if (!isWalkable(grid[nr][nc])) continue;
        visited[nr][nc] = true;
        parent[nr][nc] = cur;
        queue.push({ r: nr, c: nc });
      }
    }

    return null;
  }

  function shuffleDeck(cards, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const copy = cards.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function dealBoard(deck, boardCardsPerSide, options = {}) {
    const guaranteeSolvable = options.guaranteeSolvable !== false;
    const maxAttempts = typeof options.maxAttempts === 'number' ? options.maxAttempts : 50;
    const neededCards = boardCardsPerSide * boardCardsPerSide;
    const rng = options.rng || Math.random;

    let lastResult = null;
    let lastDealt = null;
    let attempts = 0;

    for (let i = 1; i <= (guaranteeSolvable ? maxAttempts : 1); i++) {
      attempts = i;
      const shuffled = shuffleDeck(deck.cards, rng);
      const dealtCards = shuffled.slice(0, neededCards);
      const resolved = resolveBoard(dealtCards, boardCardsPerSide, deck.legend);
      lastResult = resolved;
      lastDealt = dealtCards;
      if (resolved.solvable || !guaranteeSolvable) {
        break;
      }
    }

    return {
      ...lastResult,
      dealtCards: lastDealt,
      attempts,
      guaranteeSolvable
    };
  }

  return {
    DIRS,
    ORTHO_LIST,
    RAT_THRESHOLD,
    WITCH_LINE_THRESHOLD,
    MINOTAUR_WALL_THRESHOLD,
    CLERIC_THRESHOLD,
    ALWAYS_SAFE_TYPES,
    parseTileSpec,
    isEndpoint,
    isAlwaysSafe,
    isMonsterType,
    isWallTile,
    isWalkable,
    createGridFromCards,
    resolveFromGrid,
    resolveBoard,
    findShortestPath,
    shuffleDeck,
    dealBoard
  };
});
