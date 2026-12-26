/**
 * Dead End Deck — Classic D&D Pen-and-Paper Resolution Engine (v7).
 * Features:
 * - Strict top-to-bottom algorithm order matching the Field Guide (#1 -> #30)
 * - Directional Medusa (N/E/S/W) & omni-directional Mirror (reflects Medusas + banishes Ghosts)
 * - Reworked Minotaur (checks all 8 surrounding tiles for 2+ Walls)
 * - Skeleton, Slime, Gargoyle, and Ghost local/board rules
 * - Reworked Dragon (DEADLY, 3x3 scorch evaluated before Heroes)
 * - Pirate Ship vs. Cyclops enveloping corridors (outer pair wins!)
 * - Mimic resolves last (#30), copying final SAFE/DEADLY state of its left neighbor (or right on left edge)
 * - Scaling Rat swarm (2/3/5/7) and Witch line (2/2/3/3) thresholds for 2x2..5x5 boards
 * - Always-SAFE invariant for Entrance, Exit, Torch, Mirror, and all 5 Heroes (Knight, Paladin, Bard, Druid, Cleric)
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
  const DIAG_LIST = [
    { dr: -1, dc: 1 },
    { dr: 1, dc: 1 },
    { dr: 1, dc: -1 },
    { dr: -1, dc: -1 }
  ];
  const KNIGHT_TARGETS = new Set(['GOBLIN', 'RAT', 'SKELETON', 'SLIME']);
  const RAT_THRESHOLD = 5;
  const WITCH_LINE_THRESHOLD = 3;
  const MINOTAUR_WALL_THRESHOLD = 2;
  const CLERIC_THRESHOLD = 3;

  function getRatThreshold(boardCardsPerSide) {
    return Math.max(2, Math.floor((boardCardsPerSide * boardCardsPerSide) / 4) + 1);
  }

  function getWitchLineThreshold(boardCardsPerSide) {
    return Math.max(2, Math.floor(boardCardsPerSide / 2) + 1);
  }
  const ALWAYS_SAFE_TYPES = new Set([
    'ENTRANCE',
    'EXIT',
    'TORCH',
    'MIRROR',
    'KNIGHT',
    'PALADIN',
    'BARD',
    'DRUID',
    'CLERIC'
  ]);
  const ALWAYS_DEADLY_TYPES = new Set([
    'ROGUE',
    'MIND_FLAYER',
    'DRAGON'
  ]);

  function parseTileSpec(raw) {
    if (typeof raw === 'string' && raw.includes(':')) {
      const [type, dir] = raw.split(':');
      return { type, dir: DIRS[dir] ? dir : 'E' };
    }
    return { type: raw, dir: raw === 'MEDUSA' || raw === 'UNICORN' ? 'E' : null };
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

  function isAlwaysDeadly(tile) {
    return ALWAYS_DEADLY_TYPES.has(tile.effectiveType);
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
              mimicSource: null,
              mimicCopiedType: null,
              medusaReflected: false,
              medusaPetrified: false,
              ghostBanished: false,
              rogueStrike: false,
              mindBlast: false,
              sporeInfected: false,
              dragonScorch: false,
              cyclopsBeam: false,
              unicornHealed: false,
              knightSlain: false,
              paladinBlessed: false,
              bardCharmed: false,
              druidPurified: false,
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
    const boardCardsPerSide = Math.max(1, Math.round(rows / 3));
    const ratThreshold = getRatThreshold(boardCardsPerSide);
    const witchLineThreshold = getWitchLineThreshold(boardCardsPerSide);
    let witchTriggered = false;

    const torchRays = [];
    const medusaRays = [];
    const mirrorRays = [];
    const rogueStrikes = [];
    const mindBlasts = [];
    const sporeSpreads = [];
    const cyclopsCorridors = [];
    const unicornRays = [];
    const knightRays = [];
    const paladinCrosses = [];
    const bardCrosses = [];
    const druidAuras = [];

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

    function count8Effective(r, c, targetType) {
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc, rows, cols)) continue;
          if (grid[nr][nc].effectiveType === targetType) count++;
        }
      }
      return count;
    }

    // =========================================================================
    // STEP 1 — Base Tiles & Terrain (Mimic stays dormant until Step 6 #30)
    // =========================================================================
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
          type === 'FLOOR' ||
          type === 'GOBLIN' ||
          type === 'VAMPIRE' ||
          type === 'GHOST' ||
          type === 'TORCH' ||
          type === 'MIRROR' ||
          type === 'UNICORN' ||
          type === 'KNIGHT' ||
          type === 'PALADIN' ||
          type === 'BARD' ||
          type === 'DRUID' ||
          type === 'CLERIC' ||
          type === 'MIMIC'
        ) {
          t.safe = true;
        } else {
          t.safe = false;
        }
      }
    }

    // =========================================================================
    // STEP 2 — Local & Count Rules (Rat, Wolf, Orc, Dwarf, Minotaur, Witch, Skeleton, Slime, Gargoyle)
    // =========================================================================
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        const type = t.effectiveType;

        if (type === 'GOBLIN') {
          let monsterCount = 0;
          for (const dirName of ORTHO_LIST) {
            const d = DIRS[dirName];
            const nr = r + d.dr;
            const nc = c + d.dc;
            if (!inBounds(nr, nc, rows, cols)) continue;
            const n = grid[nr][nc];
            if (n.effectiveType !== 'MIMIC' && isMonsterType(n.effectiveType, legend)) {
              monsterCount++;
            }
          }
          t.safe = monsterCount < 2;
          t.effectsLog.push(
            t.safe
              ? `SAFE (${monsterCount}/2 touching monsters)`
              : `DEADLY (touching ${monsterCount} monsters)`
          );
        } else if (type === 'VAMPIRE') {
          const shadowNearby = count8Effective(r, c, 'SHADOW') > 0;
          t.safe = !shadowNearby;
          t.effectsLog.push(
            shadowNearby ? 'DEADLY (Shadow in surrounding tiles)' : 'SAFE (no surrounding Shadow)'
          );
        } else if (type === 'GHOST') {
          const wallNearby = count8Effective(r, c, 'WALL') > 0;
          t.safe = !wallNearby;
          t.effectsLog.push(
            wallNearby ? 'DEADLY (Wall in surrounding tiles)' : 'SAFE (no surrounding Wall)'
          );
        } else if (type === 'RAT') {
          t.safe = ratCount < ratThreshold;
          t.effectsLog.push(
            t.safe
              ? `SAFE (${ratCount}/${ratThreshold} Rats)`
              : `DEADLY (${ratCount}/${ratThreshold} Rats on board)`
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
          const walls = count8Effective(r, c, 'WALL');
          t.safe = walls < MINOTAUR_WALL_THRESHOLD;
          t.effectsLog.push(
            t.safe
              ? `SAFE (${walls}/${MINOTAUR_WALL_THRESHOLD} surrounding Walls)`
              : `DEADLY (${walls} surrounding Walls)`
          );
        } else if (type === 'WITCH') {
          const rCnt = witchRowCount[r];
          const cCnt = witchColCount[c];
          t.safe = rCnt < witchLineThreshold && cCnt < witchLineThreshold;
          if (!t.safe) witchTriggered = true;
          t.effectsLog.push(
            t.safe
              ? `SAFE (row=${rCnt}/${witchLineThreshold}, col=${cCnt}/${witchLineThreshold})`
              : `DEADLY (${witchLineThreshold}+ Witches in line: row=${rCnt}, col=${cCnt})`
          );
        } else if (type === 'SKELETON') {
          const haunted = countOrthoEffective(r, c, 'SHADOW') > 0 || countOrthoEffective(r, c, 'VAMPIRE') > 0;
          t.safe = !haunted;
          t.effectsLog.push(
            haunted ? 'DEADLY (touching Shadow or Vampire)' : 'SAFE (away from Shadow & Vampire)'
          );
        } else if (type === 'SLIME') {
          const dried = count8Effective(r, c, 'TORCH') > 0 || count8Effective(r, c, 'DRAGON') > 0;
          t.safe = dried;
          t.effectsLog.push(
            dried ? 'SAFE (dried by nearby Torch or Dragon)' : 'DEADLY (no Torch or Dragon in 3×3)'
          );
        } else if (type === 'GARGOYLE') {
          const onEdge = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
          t.safe = !onEdge;
          t.effectsLog.push(onEdge ? 'DEADLY (on outer edge of board)' : 'SAFE (interior tile)');
        }
      }
    }

    // =========================================================================
    // STEP 3 — Rays & Directional (Torch, Medusa+Mirror, Rogue, Mind Flayer)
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

    // Shared effect helpers (used by Steps 3–5 and Step 6 Mimic transformation)
    function applyTorch(r, c, t) {
      const src = sourceLabel(t, 'Torch');
      t.lit = true;
      for (const dirName of ORTHO_LIST) {
        castRay(r, c, dirName, (target) => {
          target.lit = true;
          if ((target.effectiveType === 'SHADOW' || target.effectiveType === 'VAMPIRE') && !target.safe) {
            target.safe = true;
            target.effectsLog.push(`SAFE (lit by ${src} (${r},${c}))`);
          }
        }, torchRays);
      }
    }

    function applyMedusa(r, c, t) {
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
        if (!t.safe) {
          t.effectsLog.push(`DEADLY (looking ${dirName})`);
        }
        if (lastR !== r || lastC !== c) {
          medusaRays.push({ from: { r, c }, to: { r: lastR, c: lastC }, dir: dirName, reflected: false });
        }
      }
      for (const target of targets) {
        if (
          isMonsterType(target.effectiveType, legend) &&
          !isAlwaysSafe(target) &&
          !isAlwaysDeadly(target) &&
          target.effectiveType !== 'MIMIC' &&
          !target.safe
        ) {
          target.safe = true;
          target.medusaPetrified = true;
          target.effectsLog.push(`SAFE (petrified by ${src} (${r},${c}))`);
        }
      }
    }

    function applyMirror(r, c, t, reflectIncomingMedusas) {
      const src = sourceLabel(t, 'Mirror');
      for (const dirName of ORTHO_LIST) {
        castRay(r, c, dirName, (target) => {
          if (target.effectiveType === 'GHOST' && !target.safe) {
            target.safe = true;
            target.ghostBanished = true;
            target.effectsLog.push(`SAFE (banished by ${src} (${r},${c}))`);
          }
        }, mirrorRays);
      }
      if (reflectIncomingMedusas) {
        const oppDir = { N: 'S', S: 'N', E: 'W', W: 'E' };
        for (const dirName of ORTHO_LIST) {
          const d = DIRS[dirName];
          let nr = r + d.dr;
          let nc = c + d.dc;
          while (inBounds(nr, nc, rows, cols)) {
            const target = grid[nr][nc];
            if (target.effectiveType === 'WALL' || target.effectiveType === 'MIRROR') break;
            if (target.effectiveType === 'MEDUSA' && (target.effectiveDir || 'E') === oppDir[dirName]) {
              target.safe = true;
              target.medusaReflected = true;
              target.effectsLog.push(`SAFE (reflected by ${src} (${r},${c}))`);
              medusaRays.push({ from: { r: nr, c: nc }, to: { r, c }, dir: oppDir[dirName], reflected: true });
            }
            nr += d.dr;
            nc += d.dc;
          }
        }
      }
    }

    function applyRogue(r, c, t) {
      const src = sourceLabel(t, 'Rogue');
      for (const d of DIAG_LIST) {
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
          if (isAlwaysSafe(n) || n.effectiveType === 'MIMIC') continue;
          n.safe = false;
          n.rogueStrike = true;
          n.effectsLog.push(`DEADLY (ambushed by ${src} (${r},${c}))`);
        }
        if (lastR !== r || lastC !== c) {
          rogueStrikes.push({ from: { r, c }, to: { r: lastR, c: lastC } });
        }
      }
    }

    function applyMindFlayer(r, c, t) {
      if (!inBounds(r + 1, c, rows, cols)) return;
      if (grid[r + 1][c].effectiveType === 'WALL') return;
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
        if (isAlwaysSafe(target) || target.effectiveType === 'MIMIC') continue;
        target.safe = false;
        target.mindBlast = true;
        target.effectsLog.push(`DEADLY (blasted by ${src} (${r},${c}))`);
      }
      if (hitPoints.length) {
        mindBlasts.push({ origin: { r, c }, tiles: hitPoints });
      }
    }

    // Torch rays: turn Shadows and Vampires SAFE (stopped by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'TORCH') applyTorch(r, c, t);
      }
    }

    // Directional Medusa (N/E/S/W) + Omni-Directional Mirror
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'MEDUSA') applyMedusa(r, c, t);
      }
    }

    // Mirror rays: banish Ghosts in the same row or column (stopped by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'MIRROR') applyMirror(r, c, t, false);
      }
    }

    // Rogue (#19): Ambush strikes up to 2 tiles along all 4 diagonals (stopped by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'ROGUE') applyRogue(r, c, t);
      }
    }

    // Mind Flayer (#20) T-shape blast: 1 down (stem), then 3 across below that (blocked by Wall)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'MIND_FLAYER') applyMindFlayer(r, c, t);
      }
    }

    // =========================================================================
    // STEP 4 — Area, Spread & Corridor Powers (Spores, Dragon 3x3, Pirate Ship vs. Cyclops)
    // =========================================================================
    // Spores (#21): Spreads through touching Rubble tiles
    const visitedInfected = new Set();
    function applySpores(r, c, t) {
      const src = sourceLabel(t, 'Spores');
      const queue = [{ r, c }];
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        for (const dirName of ORTHO_LIST) {
          const d = DIRS[dirName];
          const nr = cur.r + d.dr;
          const nc = cur.c + d.dc;
          if (!inBounds(nr, nc, rows, cols)) continue;
          const key = `${nr},${nc}`;
          if (visitedInfected.has(key)) continue;
          const n = grid[nr][nc];
          if (n.effectiveType !== 'RUBBLE') continue;
          visitedInfected.add(key);
          n.safe = false;
          n.sporeInfected = true;
          sporeSpreads.push({ from: { r: cur.r, c: cur.c }, to: { r: nr, c: nc } });
          n.effectsLog.push(`DEADLY (infected by ${src} (${r},${c}))`);
          queue.push({ r: nr, c: nc });
        }
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'SPORES') applySpores(r, c, t);
      }
    }

    // Reworked Dragon (#22): DEADLY and scorches all 8 surrounding tiles (3x3)
    function applyDragon(r, c, t) {
      const src = sourceLabel(t, 'Dragon');
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc, rows, cols)) continue;
          const n = grid[nr][nc];
          if (isAlwaysSafe(n) || n.effectiveType === 'WALL' || n.effectiveType === 'MIMIC' || n.effectiveType === 'SLIME') continue;
          n.safe = false;
          n.dragonScorch = true;
          n.effectsLog.push(`DEADLY (scorched by ${src} (${r},${c}))`);
        }
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.effectiveType === 'DRAGON') applyDragon(r, c, t);
      }
    }

    // Cyclops (#23): If 2+ Cyclopes see each other in a row or column (stopped by Wall),
    // every tile strictly between them turns DEADLY.
    function processCyclopsRun(coords) {
      if (coords.length < 2) return;
      const cyclopsIdx = [];
      for (let i = 0; i < coords.length; i++) {
        const pt = coords[i];
        if (grid[pt.r][pt.c].effectiveType === 'CYCLOPS') cyclopsIdx.push(i);
      }
      if (cyclopsIdx.length < 2) return;

      const first = cyclopsIdx[0];
      const last = cyclopsIdx[cyclopsIdx.length - 1];
      const fromPt = coords[first];
      const toPt = coords[last];
      cyclopsCorridors.push({ from: fromPt, to: toPt });

      for (let i = first + 1; i < last; i++) {
        const pt = coords[i];
        const t = grid[pt.r][pt.c];
        if (isAlwaysSafe(t) || t.effectiveType === 'WALL' || t.effectiveType === 'MIMIC') continue;
        t.safe = false;
        t.cyclopsBeam = true;
        t.effectsLog.push(`DEADLY (Cyclops beam (${fromPt.r},${fromPt.c})–(${toPt.r},${toPt.c}))`);
      }
    }

    for (let r = 0; r < rows; r++) {
      let run = [];
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'WALL') {
          processCyclopsRun(run);
          run = [];
        } else {
          run.push({ r, c });
        }
      }
      processCyclopsRun(run);
    }

    for (let c = 0; c < cols; c++) {
      let run = [];
      for (let r = 0; r < rows; r++) {
        if (grid[r][c].effectiveType === 'WALL') {
          processCyclopsRun(run);
          run = [];
        } else {
          run.push({ r, c });
        }
      }
      processCyclopsRun(run);
    }

    // =========================================================================
    // STEP 5 — Healing, Unicorn & Heroes (Unicorn, Knight, Paladin, Bard, Druid, Cleric)
    // Strict current-state evaluation top-to-bottom (#24 -> #29)
    // =========================================================================
    function applyUnicorn(r, c, t) {
      const dirName = t.effectiveDir && DIRS[t.effectiveDir] ? t.effectiveDir : 'E';
      const d = DIRS[dirName];
      const src = sourceLabel(t, 'Unicorn');
      let lastR = r;
      let lastC = c;
      for (let step = 1; step <= 3; step++) {
        const nr = r + d.dr * step;
        const nc = c + d.dc * step;
        if (!inBounds(nr, nc, rows, cols)) break;
        const n = grid[nr][nc];
        if (n.effectiveType === 'WALL') break;
        lastR = nr;
        lastC = nc;
        if (isAlwaysDeadly(n) || n.effectiveType === 'MIMIC') continue;
        if (!n.safe) {
          n.safe = true;
          n.unicornHealed = true;
          n.effectsLog.push(`SAFE (healed by ${src} (${r},${c}))`);
        }
      }
      if (lastR !== r || lastC !== c) {
        unicornRays.push({ from: { r, c }, to: { r: lastR, c: lastC }, dir: dirName });
      }
    }

    function applyKnight(r, c, t) {
      const src = sourceLabel(t, 'Knight');
      for (const dirName of ORTHO_LIST) {
        castRay(r, c, dirName, (target) => {
          if (KNIGHT_TARGETS.has(target.effectiveType) && !target.safe) {
            target.safe = true;
            target.knightSlain = true;
            target.effectsLog.push(`SAFE (slain by ${src} (${r},${c}))`);
          }
        }, knightRays);
      }
    }

    function applyPaladin(r, c, t) {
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
          if (isAlwaysDeadly(n) || n.effectiveType === 'SPORES' || (n.effectiveType === 'SHADOW' && !n.lit) || n.effectiveType === 'MIMIC') continue;
          if (!n.safe) {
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

    function applyBard(r, c, t) {
      const src = sourceLabel(t, 'Bard');
      for (const d of DIAG_LIST) {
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
          if (isAlwaysDeadly(n) || n.effectiveType === 'SPORES' || n.sporeInfected || (n.effectiveType === 'SHADOW' && !n.lit) || n.effectiveType === 'MIMIC') continue;
          if (!n.safe) {
            n.safe = true;
            n.bardCharmed = true;
            n.effectsLog.push(`SAFE (charmed by ${src} (${r},${c}))`);
          }
        }
        if (lastR !== r || lastC !== c) {
          bardCrosses.push({ from: { r, c }, to: { r: lastR, c: lastC } });
        }
      }
    }

    function applyDruid(r, c, t) {
      const src = sourceLabel(t, 'Druid');
      for (const dirName of ORTHO_LIST) {
        const d = DIRS[dirName];
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (!inBounds(nr, nc, rows, cols)) continue;
        const n = grid[nr][nc];
        if (isAlwaysDeadly(n) || n.effectiveType === 'WALL' || n.effectiveType === 'MIMIC') continue;
        druidAuras.push({ from: { r, c }, to: { r: nr, c: nc } });
        if (!n.safe) {
          n.safe = true;
          n.druidPurified = true;
          n.effectsLog.push(`SAFE (purified by ${src} (${r},${c}))`);
        }
      }
    }

    function applyCleric(r, c, t) {
      const src = sourceLabel(t, 'Cleric');
      let threats = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (
            inBounds(nr, nc, rows, cols) &&
            grid[nr][nc].effectiveType !== 'MIMIC' &&
            isMonsterType(grid[nr][nc].effectiveType, legend) &&
            !grid[nr][nc].safe
          ) {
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
            if (isAlwaysDeadly(n) || n.effectiveType === 'WALL' || n.effectiveType === 'MIMIC') continue;
            if (!n.safe) {
              n.safe = true;
              n.pacified = true;
              n.effectsLog.push(`SAFE (pacified by ${src} (${r},${c}))`);
            }
          }
        }
      } else {
        t.effectsLog.push(`Quiet (${threats}/${CLERIC_THRESHOLD} deadly monsters nearby)`);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'UNICORN') applyUnicorn(r, c, grid[r][c]);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'KNIGHT') applyKnight(r, c, grid[r][c]);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'PALADIN') applyPaladin(r, c, grid[r][c]);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'BARD') applyBard(r, c, grid[r][c]);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'DRUID') applyDruid(r, c, grid[r][c]);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].effectiveType === 'CLERIC') applyCleric(r, c, grid[r][c]);
      }
    }

    // Always-SAFE & Always-DEADLY invariants before Step 6
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (isAlwaysSafe(grid[r][c])) grid[r][c].safe = true;
        if (isAlwaysDeadly(grid[r][c])) grid[r][c].safe = false;
      }
    }

    // =========================================================================
    // STEP 6 — Final Transformation (#30 Mimic becomes its left neighbor —
    // or right neighbor if on left edge or next to Entrance — and runs its rule)
    // =========================================================================
    const activeMimics = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c];
        if (t.currentType !== 'MIMIC') continue;
        const visited = new Set([`${r},${c}`]);
        let cc = c;
        let found = null;
        while (true) {
          const goRight = cc === 0 || grid[r][cc - 1].isEntrance;
          const nextC = goRight ? cc + 1 : cc - 1;
          if (!inBounds(r, nextC, rows, cols)) break;
          const key = `${r},${nextC}`;
          if (visited.has(key)) break;
          visited.add(key);
          const neighbor = grid[r][nextC];
          if (neighbor.isEntrance || neighbor.isExit) break;
          if (neighbor.currentType === 'MIMIC') {
            cc = nextC;
            continue;
          }
          found = neighbor;
          break;
        }
        if (!found) {
          t.safe = true;
          t.effectsLog.push('Mimic SAFE (dormant)');
          continue;
        }
        t.mimicSource = { r, c: found.col };
        t.mimicCopiedType = found.currentType;
        t.effectiveType = found.currentType;
        t.effectiveDir = found.currentDir || null;
        const def = legend[t.effectiveType];
        t.safe = def ? Boolean(def.defaultSafe) : true;
        const label = def ? def.name : t.effectiveType;
        t.effectsLog.push(`Became ${label} from (${r},${found.col})`);
        activeMimics.push(t);
      }
    }

    // Resolve activated Mimics in standard resolveOrder (#1 -> #29)
    activeMimics.sort((a, b) => {
      const oa = legend[a.effectiveType] ? legend[a.effectiveType].resolveOrder : 0;
      const ob = legend[b.effectiveType] ? legend[b.effectiveType].resolveOrder : 0;
      return oa - ob;
    });

    for (const t of activeMimics) {
      const r = t.row;
      const c = t.col;
      const type = t.effectiveType;
      if (type === 'RUBBLE' || type === 'FLOOR') {
        t.safe = true;
      } else if (type === 'WALL' || type === 'SHADOW') {
        t.safe = false;
      } else if (type === 'GOBLIN') {
        let monsterCount = 0;
        for (const dirName of ORTHO_LIST) {
          const d = DIRS[dirName];
          const nr = r + d.dr;
          const nc = c + d.dc;
          if (!inBounds(nr, nc, rows, cols)) continue;
          const n = grid[nr][nc];
          if (n.effectiveType !== 'MIMIC' && isMonsterType(n.effectiveType, legend)) monsterCount++;
        }
        t.safe = monsterCount < 2;
        t.effectsLog.push(
          t.safe ? `SAFE (${monsterCount}/2 touching monsters)` : `DEADLY (touching ${monsterCount} monsters)`
        );
      } else if (type === 'VAMPIRE') {
        const shadowNearby = count8Effective(r, c, 'SHADOW') > 0;
        t.safe = !shadowNearby;
        t.effectsLog.push(shadowNearby ? 'DEADLY (Shadow in surrounding tiles)' : 'SAFE (no surrounding Shadow)');
      } else if (type === 'GHOST') {
        const wallNearby = count8Effective(r, c, 'WALL') > 0;
        t.safe = !wallNearby;
        t.effectsLog.push(wallNearby ? 'DEADLY (Wall in surrounding tiles)' : 'SAFE (no surrounding Wall)');
      } else if (type === 'RAT') {
        let totalRats = 0;
        for (let rr = 0; rr < rows; rr++) {
          for (let cc2 = 0; cc2 < cols; cc2++) {
            if (grid[rr][cc2].effectiveType === 'RAT') totalRats++;
          }
        }
        ratCount = totalRats;
        if (totalRats >= ratThreshold) {
          t.safe = false;
          t.effectsLog.push(`DEADLY (${totalRats}/${ratThreshold} Rats on board)`);
          for (let rr = 0; rr < rows; rr++) {
            for (let cc2 = 0; cc2 < cols; cc2++) {
              const other = grid[rr][cc2];
              if (other !== t && other.effectiveType === 'RAT' && other.safe) {
                other.safe = false;
                other.effectsLog.push(`DEADLY (Rat swarm after Mimic (${r},${c}))`);
              }
            }
          }
        } else {
          t.safe = true;
          t.effectsLog.push(`SAFE (${totalRats}/${ratThreshold} Rats)`);
        }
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
        const walls = count8Effective(r, c, 'WALL');
        t.safe = walls < MINOTAUR_WALL_THRESHOLD;
        t.effectsLog.push(
          t.safe ? `SAFE (${walls}/${MINOTAUR_WALL_THRESHOLD} surrounding Walls)` : `DEADLY (${walls} surrounding Walls)`
        );
      } else if (type === 'WITCH') {
        let rCnt = 0;
        let cCnt = 0;
        for (let cc2 = 0; cc2 < cols; cc2++) if (grid[r][cc2].effectiveType === 'WITCH') rCnt++;
        for (let rr = 0; rr < rows; rr++) if (grid[rr][c].effectiveType === 'WITCH') cCnt++;
        const rowBad = rCnt >= witchLineThreshold;
        const colBad = cCnt >= witchLineThreshold;
        t.safe = !rowBad && !colBad;
        if (!t.safe) {
          witchTriggered = true;
          t.effectsLog.push(`DEADLY (${witchLineThreshold}+ Witches in line: row=${rCnt}, col=${cCnt})`);
          if (rowBad) {
            for (let cc2 = 0; cc2 < cols; cc2++) {
              const other = grid[r][cc2];
              if (other !== t && other.effectiveType === 'WITCH' && other.safe) {
                other.safe = false;
                other.effectsLog.push(`DEADLY (Coven after Mimic (${r},${c}))`);
              }
            }
          }
          if (colBad) {
            for (let rr = 0; rr < rows; rr++) {
              const other = grid[rr][c];
              if (other !== t && other.effectiveType === 'WITCH' && other.safe) {
                other.safe = false;
                other.effectsLog.push(`DEADLY (Coven after Mimic (${r},${c}))`);
              }
            }
          }
        } else {
          t.effectsLog.push(`SAFE (row=${rCnt}/${witchLineThreshold}, col=${cCnt}/${witchLineThreshold})`);
        }
      } else if (type === 'SKELETON') {
        const haunted = countOrthoEffective(r, c, 'SHADOW') > 0 || countOrthoEffective(r, c, 'VAMPIRE') > 0;
        t.safe = !haunted;
        t.effectsLog.push(haunted ? 'DEADLY (touching Shadow or Vampire)' : 'SAFE (away from Shadow & Vampire)');
      } else if (type === 'SLIME') {
        const dried = count8Effective(r, c, 'TORCH') > 0 || count8Effective(r, c, 'DRAGON') > 0;
        t.safe = dried;
        t.effectsLog.push(dried ? 'SAFE (dried by nearby Torch or Dragon)' : 'DEADLY (no Torch or Dragon in 3×3)');
      } else if (type === 'GARGOYLE') {
        const onEdge = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
        t.safe = !onEdge;
        t.effectsLog.push(onEdge ? 'DEADLY (on outer edge of board)' : 'SAFE (interior tile)');
      } else if (type === 'TORCH') {
        t.safe = true;
        applyTorch(r, c, t);
      } else if (type === 'MEDUSA') {
        applyMedusa(r, c, t);
      } else if (type === 'MIRROR') {
        t.safe = true;
        applyMirror(r, c, t, true);
      } else if (type === 'ROGUE') {
        t.safe = false;
        applyRogue(r, c, t);
      } else if (type === 'MIND_FLAYER') {
        t.safe = false;
        applyMindFlayer(r, c, t);
      } else if (type === 'SPORES') {
        t.safe = false;
        applySpores(r, c, t);
      } else if (type === 'DRAGON') {
        t.safe = false;
        applyDragon(r, c, t);
      } else if (type === 'CYCLOPS') {
        t.safe = false;
        // Check wall-free horizontal run containing (r, c)
        let cStart = c;
        while (cStart > 0 && grid[r][cStart - 1].effectiveType !== 'WALL') cStart--;
        let cEnd = c;
        while (cEnd < cols - 1 && grid[r][cEnd + 1].effectiveType !== 'WALL') cEnd++;
        const rowRun = [];
        for (let cc2 = cStart; cc2 <= cEnd; cc2++) rowRun.push({ r, c: cc2 });
        processCyclopsRun(rowRun);

        // Check wall-free vertical run containing (r, c)
        let rStart = r;
        while (rStart > 0 && grid[rStart - 1][c].effectiveType !== 'WALL') rStart--;
        let rEnd = r;
        while (rEnd < rows - 1 && grid[rEnd + 1][c].effectiveType !== 'WALL') rEnd++;
        const colRun = [];
        for (let rr = rStart; rr <= rEnd; rr++) colRun.push({ r: rr, c });
        processCyclopsRun(colRun);
      } else if (type === 'UNICORN') {
        applyUnicorn(r, c, t);
      } else if (type === 'KNIGHT') {
        t.safe = true;
        applyKnight(r, c, t);
      } else if (type === 'PALADIN') {
        t.safe = true;
        applyPaladin(r, c, t);
      } else if (type === 'BARD') {
        t.safe = true;
        applyBard(r, c, t);
      } else if (type === 'DRUID') {
        t.safe = true;
        applyDruid(r, c, t);
      } else if (type === 'CLERIC') {
        t.safe = true;
        applyCleric(r, c, t);
      }
    }

    // Re-enforce Always-SAFE & Always-DEADLY invariants after Step 6
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (isAlwaysSafe(grid[r][c])) grid[r][c].safe = true;
        if (isAlwaysDeadly(grid[r][c])) grid[r][c].safe = false;
      }
    }

    const bfsPath = findShortestPath(grid);

    return {
      grid,
      rows,
      cols,
      torchRays,
      medusaRays,
      mirrorRays,
      rogueStrikes,
      mindBlasts,
      sporeSpreads,
      cyclopsCorridors,
      unicornRays,
      knightRays,
      paladinCrosses,
      bardCrosses,
      druidAuras,
      bfsPath,
      solvable: bfsPath !== null,
      ratCount,
      ratThreshold,
      witchLineThreshold,
      witchTriggered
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

    const hasPairs = deck.cards.length > 0 && deck.cards[0].pairId !== undefined;
    const physicalCards = hasPairs
      ? Array.from(
          deck.cards.reduce((map, card) => {
            if (!map.has(card.pairId)) map.set(card.pairId, []);
            map.get(card.pairId).push(card);
            return map;
          }, new Map()).values()
        )
      : null;

    let lastResult = null;
    let lastDealt = null;
    let attempts = 0;

    for (let i = 1; i <= (guaranteeSolvable ? maxAttempts : 1); i++) {
      attempts = i;
      const dealtCards = physicalCards
        ? shuffleDeck(physicalCards, rng)
            .slice(0, neededCards)
            .map((sides) => sides[Math.floor(rng() * sides.length)])
        : shuffleDeck(deck.cards, rng).slice(0, neededCards);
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
    DIAG_LIST,
    KNIGHT_TARGETS,
    RAT_THRESHOLD,
    WITCH_LINE_THRESHOLD,
    getRatThreshold,
    getWitchLineThreshold,
    MINOTAUR_WALL_THRESHOLD,
    CLERIC_THRESHOLD,
    ALWAYS_SAFE_TYPES,
    ALWAYS_DEADLY_TYPES,
    parseTileSpec,
    isEndpoint,
    isAlwaysSafe,
    isAlwaysDeadly,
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
