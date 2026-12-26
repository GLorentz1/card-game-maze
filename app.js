/**
 * Dead End Deck — Browser Tabletop UI Controller (v7).
 * - Seamless gapless board with subtle 3x3 card hairline seams
 * - Uniform tile backgrounds for calm readability
 * - Directional Medusa SVG, Pirate Ship SVG, Slime SVG, and Bard Lute SVG icons
 * - Top-to-bottom Resolve Order reference panel (#1 -> #30)
 * - 1-second still hover before scrolling the reference list to the hovered tile
 */
(function () {
  'use strict';

  const DECK = window.DEAD_END_DECK;
  const Engine = window.DeadEndEngine;

  if (!DECK || !Engine) {
    console.error('Dead End Deck failed to load deck-data.js or engine.js');
    return;
  }

  const SVG_WALL = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <rect width="48" height="48" fill="#181c24"/>
    <rect x="2" y="2" width="21" height="13" rx="2" fill="#3a404f" stroke="#222630" stroke-width="1"/>
    <rect x="25" y="2" width="21" height="13" rx="2" fill="#313744" stroke="#222630" stroke-width="1"/>
    <rect x="2" y="17" width="10" height="14" rx="2" fill="#2e3442" stroke="#222630" stroke-width="1"/>
    <rect x="14" y="17" width="20" height="14" rx="2" fill="#414858" stroke="#222630" stroke-width="1"/>
    <rect x="36" y="17" width="10" height="14" rx="2" fill="#333948" stroke="#222630" stroke-width="1"/>
    <rect x="2" y="33" width="22" height="13" rx="2" fill="#353b4a" stroke="#222630" stroke-width="1"/>
    <rect x="26" y="33" width="20" height="13" rx="2" fill="#2c313f" stroke="#222630" stroke-width="1"/>
    <path d="M3 4 H21 M26 4 H44 M15 19 H32 M3 35 H22" stroke="rgba(255,255,255,0.12)" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`;

  const SVG_ENTRANCE = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <defs>
      <radialGradient id="entGlow" cx="50%" cy="60%" r="55%">
        <stop offset="0%" stop-color="#6ef7c5" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#176a4d" stop-opacity="0.25"/>
      </radialGradient>
    </defs>
    <path d="M12 42 V22 A12 12 0 0 1 36 22 V42 Z" fill="url(#entGlow)" stroke="#48eab0" stroke-width="2.4"/>
    <path d="M17 42 V23 A7 7 0 0 1 31 23 V42" fill="none" stroke="#b9ffea" stroke-width="1.4" opacity="0.75"/>
    <line x1="8" y1="42" x2="40" y2="42" stroke="#48eab0" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;

  const SVG_EXIT = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <defs>
      <radialGradient id="exitGlow" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="#fff0a6" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#b87816" stop-opacity="0.35"/>
      </radialGradient>
    </defs>
    <rect x="8" y="34" width="32" height="6" rx="2" fill="#d99f3b"/>
    <rect x="12" y="28" width="24" height="6" rx="2" fill="#ebc05e"/>
    <path d="M24 8 L33 19 L28 19 L28 28 L20 28 L20 19 L15 19 Z" fill="url(#exitGlow)" stroke="#fff2bd" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>`;

  const SVG_SLIME = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <defs>
      <radialGradient id="slimeGlow" cx="42%" cy="38%" r="58%">
        <stop offset="0%" stop-color="#bef264" stop-opacity="0.95"/>
        <stop offset="55%" stop-color="#22c55e" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="#14532d" stop-opacity="0.95"/>
      </radialGradient>
    </defs>
    <path d="M9 36 C7 22 14 12 24 12 C34 12 41 22 39 36 C38 40 31 41 24 41 C17 41 10 40 9 36 Z" fill="url(#slimeGlow)" stroke="#86efac" stroke-width="1.6"/>
    <ellipse cx="18" cy="21" rx="3.5" ry="2.2" transform="rotate(-24 18 21)" fill="rgba(255,255,255,0.45)"/>
    <circle cx="19" cy="29" r="2.2" fill="#052e16"/>
    <circle cx="29" cy="29" r="2.2" fill="#052e16"/>
    <circle cx="19.8" cy="28.3" r="0.7" fill="#ecfccb"/>
    <circle cx="29.8" cy="28.3" r="0.7" fill="#ecfccb"/>
    <circle cx="31" cy="20" r="1.4" fill="rgba(236,252,203,0.6)"/>
  </svg>`;

  const SVG_BARD = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <defs>
      <radialGradient id="luteBody" cx="42%" cy="40%" r="60%">
        <stop offset="0%" stop-color="#fde68a"/>
        <stop offset="60%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#78350f"/>
      </radialGradient>
    </defs>
    <g transform="rotate(-32 24 26)">
      <rect x="21.5" y="6" width="5" height="16" rx="1.5" fill="#92400e" stroke="#fde68a" stroke-width="0.9"/>
      <rect x="20" y="4" width="8" height="4" rx="1.5" fill="#78350f" stroke="#fcd34d" stroke-width="0.9"/>
      <ellipse cx="24" cy="29" rx="10" ry="12" fill="url(#luteBody)" stroke="#fde68a" stroke-width="1.3"/>
      <circle cx="24" cy="26" r="3.2" fill="#451a03" stroke="#fcd34d" stroke-width="0.9"/>
      <rect x="19" y="34" width="10" height="2.4" rx="1" fill="#451a03"/>
      <line x1="23" y1="8" x2="23" y2="34" stroke="#fef3c7" stroke-width="0.6" opacity="0.85"/>
      <line x1="25" y1="8" x2="25" y2="34" stroke="#fef3c7" stroke-width="0.6" opacity="0.85"/>
    </g>
    <path d="M35 16 V9 L42 7 V14" fill="none" stroke="#f0abfc" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="33.5" cy="16.5" r="2.1" fill="#f0abfc"/>
    <circle cx="40.5" cy="14.5" r="2.1" fill="#f0abfc"/>
  </svg>`;

  const SVG_ROGUE = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <path d="M12 36 L34 14 M36 36 L14 14" stroke="#cbd5e1" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M12 36 L34 14 M36 36 L14 14" stroke="#f8fafc" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M10 30 L18 38 M38 30 L30 38" stroke="#f97316" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M24 8 C14 10 10 20 13 30 C16 24 20 22 24 22 C28 22 32 24 35 30 C38 20 34 10 24 8 Z" fill="#1e293b" stroke="#fb923c" stroke-width="1.6" stroke-linejoin="round"/>
    <ellipse cx="19" cy="19" rx="2.2" ry="1.4" fill="#fb923c"/>
    <ellipse cx="29" cy="19" rx="2.2" ry="1.4" fill="#fb923c"/>
  </svg>`;

  const SVG_SPORES = `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
    <defs>
      <radialGradient id="sporeCap" cx="42%" cy="34%" r="60%">
        <stop offset="0%" stop-color="#e9d5ff"/>
        <stop offset="50%" stop-color="#a855f7"/>
        <stop offset="100%" stop-color="#581c87"/>
      </radialGradient>
    </defs>
    <rect x="20" y="25" width="8" height="15" rx="3" fill="#d6d3d1" stroke="#57534e" stroke-width="1.1"/>
    <path d="M8 27 C8 14 40 14 40 27 Z" fill="url(#sporeCap)" stroke="#c084fc" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="17" cy="21" r="2.2" fill="#bef264" opacity="0.9"/>
    <circle cx="26" cy="18" r="2.8" fill="#d9f99d" opacity="0.9"/>
    <circle cx="33" cy="22" r="1.9" fill="#bef264" opacity="0.85"/>
    <circle cx="12" cy="11" r="1.8" fill="#a3e635" opacity="0.85"/>
    <circle cx="23" cy="8" r="1.5" fill="#d9f99d" opacity="0.8"/>
    <circle cx="36" cy="10" r="2" fill="#a3e635" opacity="0.85"/>
    <circle cx="9" cy="34" r="1.5" fill="#c084fc" opacity="0.7"/>
    <circle cx="39" cy="35" r="1.7" fill="#a3e635" opacity="0.75"/>
  </svg>`;

  function buildMedusaSvg(dir) {
    const angle = dir === 'N' ? -90 : dir === 'S' ? 90 : dir === 'W' ? 180 : 0;
    return `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
      <g transform="rotate(${angle} 24 24)">
        <circle cx="20" cy="24" r="12" fill="#2d4c1c" stroke="#84cc16" stroke-width="2"/>
        <path d="M12 16 Q6 14 9 9 M14 32 Q7 34 10 39 M11 24 Q5 24 6 20" stroke="#a3e635" stroke-width="2" fill="none" stroke-linecap="round"/>
        <ellipse cx="22" cy="24" rx="5.5" ry="3.8" fill="#ecfccb"/>
        <circle cx="24" cy="24" r="2" fill="#1a2e05"/>
        <polygon points="44,24 33,16 33,32" fill="#a3e635" stroke="#1a2e05" stroke-width="1.2"/>
      </g>
    </svg>`;
  }

  function buildUnicornSvg(dir) {
    const angle = dir === 'N' ? -90 : dir === 'S' ? 90 : dir === 'W' ? 180 : 0;
    return `<svg viewBox="0 0 48 48" class="tile-svg" aria-hidden="true">
      <g transform="rotate(${angle} 24 24)">
        <path d="M12 14 Q7 20 11 26 Q6 31 12 36" stroke="#f472b6" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M14 16 Q9 22 13 28" stroke="#c084fc" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M11 32 L15 16 Q18 11 24 12 L28 16 L30 22 Q30 30 22 33 Z" fill="#f8fafc" stroke="#e879f9" stroke-width="1.6" stroke-linejoin="round"/>
        <polygon points="28,17 45,24 27,26" fill="#fde047" stroke="#f472b6" stroke-width="1.2" stroke-linejoin="round"/>
        <line x1="31" y1="19" x2="31" y2="25" stroke="#f59e0b" stroke-width="1"/>
        <line x1="36" y1="21" x2="36" y2="25" stroke="#f59e0b" stroke-width="1"/>
        <circle cx="22" cy="19" r="1.8" fill="#581c87"/>
        <circle cx="22.5" cy="18.4" r="0.6" fill="#fff"/>
      </g>
    </svg>`;
  }

  const TILE_SIZES = {
    2: 124,
    3: 92,
    4: 72,
    5: 58
  };

  const REF_GROUPS = [
    { key: 1, label: 'Step 1 · Terrain & Opening Monsters', match: (e) => e.stepGroup === 1 },
    { key: 2, label: 'Step 2 · Local & Count Rules', match: (e) => e.stepGroup === 2 },
    { key: 3, label: 'Step 3 · Rays & Directional', match: (e) => e.stepGroup === 3 },
    { key: 4, label: 'Step 4 · Area, Spread & Corridor Powers', match: (e) => e.stepGroup === 4 },
    { key: 5, label: 'Step 5 · Unicorn & Heroes', match: (e) => e.stepGroup === 5 },
    { key: 6, label: 'Step 6 · Final Transformation', match: (e) => e.stepGroup === 6 }
  ];

  const SAFETY_BADGE_MAP = {
    STARTS_SAFE: { label: 'Starts Safe', cls: 'is-safe', trace: 'Starts SAFE' },
    STARTS_DEADLY: { label: 'Starts Deadly', cls: 'is-unsafe', trace: 'Starts DEADLY' },
    ALWAYS_SAFE: { label: 'Always Safe', cls: 'is-always-safe', trace: 'Always SAFE' },
    ALWAYS_DEADLY: { label: 'Always Deadly', cls: 'is-always-deadly', trace: 'Always DEADLY' },
    IMPASSABLE: { label: 'Impassable', cls: 'is-impassable', trace: 'Impassable' },
    COPIES: { label: 'Copies', cls: 'is-copies', trace: 'Copies neighbor' }
  };

  const HOVER_SCROLL_DELAY_MS = 1000;
  const TAP_SLOP_PX = 10;

  const drag = {
    pointerId: null,
    pointerType: null,
    startX: 0,
    startY: 0,
    anchorX: 0,
    anchorY: 0,
    startTile: null,
    isDragging: false,
    stepCount: 0,
    suppressClickUntil: 0,
    suppressContextUntil: 0
  };

  const state = {
    boardSize: 3,
    guaranteeSolvable: true,
    revealEffects: false,
    dealtCards: null,
    attempts: 1,
    board: null,
    marks: new Map(),
    wrongMarkKeys: new Set(),
    player: { r: 0, c: 0 },
    moves: 0,
    deaths: 0,
    hasWon: false,
    isBusy: false,
    refFilter: 'ALL',
    refQuery: '',
    highlightedType: null,
    hoveredRefType: null,
    hoverTimer: null,
    hoverKey: null,
    lastMouseX: null,
    lastMouseY: null,
    refItemEls: new Map(),
    tileEls: new Map()
  };

  const els = {
    boardFrame: document.getElementById('board-frame'),
    boardGrid: document.getElementById('board-grid'),
    boardOverlay: document.getElementById('board-overlay'),
    playerPawn: document.getElementById('player-pawn'),
    lethalFlash: document.getElementById('lethal-flash'),
    deckPile: document.getElementById('deck-pile'),
    deckCount: document.getElementById('deck-count'),
    badgeSolvable: document.getElementById('badge-solvable'),
    badgeMoves: document.getElementById('badge-moves'),
    badgeDeaths: document.getElementById('badge-deaths'),
    badgeRats: document.getElementById('badge-rats'),
    badgeWitches: document.getElementById('badge-witches'),
    badgeCheck: document.getElementById('badge-check'),
    inspectorBar: document.getElementById('inspector-bar'),
    btnNewDeal: document.getElementById('btn-new-deal'),
    btnResetMarks: document.getElementById('btn-reset-marks'),
    btnCheckMarks: document.getElementById('btn-check-marks'),
    btnResetPawn: document.getElementById('btn-reset-pawn'),
    chkGuarantee: document.getElementById('chk-guarantee'),
    chkReveal: document.getElementById('chk-reveal'),
    sizeButtons: Array.from(document.querySelectorAll('.seg-btn')),
    refSearch: document.getElementById('ref-search'),
    refFilters: Array.from(document.querySelectorAll('.filter-pill')),
    refList: document.getElementById('ref-list'),
    refTotal: document.getElementById('ref-total'),
    victoryModal: document.getElementById('victory-modal'),
    winMoves: document.getElementById('win-moves'),
    winBoard: document.getElementById('win-board'),
    winDeal: document.getElementById('win-deal'),
    winDeaths: document.getElementById('win-deaths'),
    btnWinClose: document.getElementById('btn-win-close'),
    btnWinNewDeal: document.getElementById('btn-win-new-deal')
  };

  function keyOf(r, c) {
    return `${r},${c}`;
  }

  function updateTileSizeVar() {
    const base = TILE_SIZES[state.boardSize] || 72;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isDesktopSidebar = vw > 1080;
    const isNarrow = vw <= 768;
    const horizPadding = isDesktopSidebar ? 392 : isNarrow ? 20 : 36;
    const availW = Math.max(240, vw - horizPadding);
    const reservedH = isNarrow
      ? (state.revealEffects ? 240 : 190)
      : (state.revealEffects ? 204 : 160);
    const availH = Math.max(240, vh - reservedH);
    const maxBoardDim = isNarrow && vh >= vw
      ? Math.min(availW, Math.max(availH, Math.floor(vh * 0.62)))
      : Math.min(availW, availH, 1280);
    const nTiles = state.boardSize * 3;
    const frameOverhead = isNarrow ? 16 : 24;
    const overhead = state.boardSize * 2 + frameOverhead;
    const fitSize = Math.floor((maxBoardDim - overhead) / nTiles);
    const minTile = isNarrow ? 18 : 28;
    const finalSize = Math.max(minTile, Math.min(base, fitSize));
    document.documentElement.style.setProperty('--tile-size', `${finalSize}px`);
  }

  function clearHoverTimer() {
    if (state.hoverTimer !== null) {
      window.clearTimeout(state.hoverTimer);
      state.hoverTimer = null;
    }
  }

  function scheduleReferenceHighlight(r, c, ev) {
    const k = keyOf(r, c);
    if (ev && state.hoverKey === k && state.lastMouseX !== null && state.lastMouseY !== null) {
      const dx = Math.abs(ev.clientX - state.lastMouseX);
      const dy = Math.abs(ev.clientY - state.lastMouseY);
      if (dx <= 2 && dy <= 2) return;
    }
    state.hoverKey = k;
    if (ev) {
      state.lastMouseX = ev.clientX;
      state.lastMouseY = ev.clientY;
    }
    clearHoverTimer();
    const typeId = state.board.grid[r][c].currentType;
    state.hoverTimer = window.setTimeout(() => {
      state.hoverTimer = null;
      highlightReferenceItem(typeId);
    }, HOVER_SCROLL_DELAY_MS);
  }

  function dealNewBoard(animate = true) {
    if (state.isBusy) return;
    endDrag();
    hideVictoryModal();
    clearHoverTimer();

    const doDeal = () => {
      const dealt = Engine.dealBoard(DECK, state.boardSize, {
        guaranteeSolvable: state.guaranteeSolvable,
        maxAttempts: 50
      });
      state.dealtCards = dealt.dealtCards;
      state.attempts = dealt.attempts;
      state.board = dealt;
      state.marks.clear();
      state.wrongMarkKeys.clear();
      els.badgeCheck.hidden = true;
      state.player = { r: 0, c: 0 };
      state.moves = 0;
      state.deaths = 0;
      state.hasWon = false;
      state.highlightedType = null;
      state.hoveredRefType = null;
      state.hoverKey = null;

      updateTileSizeVar();
      renderBoard(animate);
      updateHud();
      renderReferenceList();
      resetInspector();

      if (animate) {
        const totalDealMs = computeDealAnimDuration(state.boardSize * state.boardSize);
        els.boardOverlay.style.opacity = '0';
        els.playerPawn.style.opacity = '0';
        window.setTimeout(() => {
          state.isBusy = false;
          const cards = els.boardGrid.querySelectorAll('.dungeon-card');
          cards.forEach((c) => c.classList.remove('is-dealing'));
          positionPawn();
          els.playerPawn.style.opacity = '1';
          renderOverlay();
          els.boardOverlay.style.opacity = '1';
        }, totalDealMs);
      } else {
        state.isBusy = false;
        requestAnimationFrame(() => {
          positionPawn();
          els.playerPawn.style.opacity = '1';
          renderOverlay();
        });
      }
    };

    if (animate) {
      state.isBusy = true;
      els.deckPile.classList.remove('is-shuffling');
      void els.deckPile.offsetWidth;
      els.deckPile.classList.add('is-shuffling');
      window.setTimeout(() => {
        els.deckPile.classList.remove('is-shuffling');
        doDeal();
      }, 390);
    } else {
      doDeal();
    }
  }

  function computeDealAnimDuration(cardCount) {
    const step = cardCount <= 4 ? 85 : cardCount <= 9 ? 55 : cardCount <= 16 ? 38 : 26;
    return (cardCount - 1) * step + 500;
  }

  function renderTileVisual(tile) {
    const t = tile.currentType;
    if (t === 'ENTRANCE') return SVG_ENTRANCE;
    if (t === 'EXIT') return SVG_EXIT;
    if (t === 'WALL') return SVG_WALL;
    if (t === 'SLIME') return SVG_SLIME;
    if (t === 'BARD') return SVG_BARD;
    if (t === 'ROGUE') return SVG_ROGUE;
    if (t === 'SPORES') return SVG_SPORES;
    if (t === 'MEDUSA') return buildMedusaSvg(tile.currentDir || 'E');
    if (t === 'UNICORN') return buildUnicornSvg(tile.currentDir || 'E');
    const def = DECK.legend[t];
    const icon = def ? def.icon : '?';
    return `<span class="tile-icon">${icon}</span>`;
  }

  function buildTileBadgesHtml(tile) {
    if (!state.revealEffects) return '';
    const badges = [];
    if (tile.currentType === 'MIMIC' && tile.mimicSource) {
      const arrow = tile.mimicSource.c > tile.col ? '→' : '←';
      const srcDef = tile.mimicCopiedType ? DECK.legend[tile.mimicCopiedType] : null;
      const srcIcon = srcDef ? srcDef.icon : (tile.safe ? '✓' : '✕');
      const srcName = srcDef ? srcDef.name : tile.mimicCopiedType || 'tile';
      badges.push(`<span class="micro-badge b-mimic" title="Mimic became ${srcName} (${tile.safe ? 'SAFE' : 'DEADLY'})">${arrow}${srcIcon}</span>`);
    }
    if (
      tile.lit &&
      (tile.effectiveType === 'SHADOW' ||
        (tile.effectiveType === 'VAMPIRE' && tile.effectsLog.some((m) => m.includes('lit by'))))
    ) {
      badges.push('<span class="micro-badge b-lit" title="Lit by Torch ray">☀</span>');
    }
    if (tile.sporeInfected && !tile.unicornHealed && !tile.pacified && !tile.paladinBlessed && !tile.bardCharmed && !tile.druidPurified) {
      badges.push('<span class="micro-badge b-spores" title="Infected by Spores">🍄</span>');
    }
    if (tile.rogueStrike && !tile.unicornHealed && !tile.pacified && !tile.paladinBlessed && !tile.bardCharmed && !tile.druidPurified) {
      badges.push('<span class="micro-badge b-rogue" title="Ambushed by Rogue">🗡</span>');
    }
    if (tile.medusaReflected) {
      badges.push('<span class="micro-badge b-mirror" title="Medusa reflected by Mirror">🪞</span>');
    }
    if (tile.ghostBanished) {
      badges.push('<span class="micro-badge b-ghost" title="Ghost banished by Mirror">🪞</span>');
    }
    if (tile.dragonScorch && !tile.unicornHealed && !tile.pacified && !tile.paladinBlessed && !tile.bardCharmed && !tile.druidPurified) {
      badges.push('<span class="micro-badge b-dragon" title="Dragon 3×3 scorch">🐉</span>');
    }
    if (tile.cyclopsBeam && !tile.unicornHealed && !tile.pacified && !tile.paladinBlessed && !tile.bardCharmed && !tile.druidPurified) {
      badges.push('<span class="micro-badge b-cyclops" title="Deadly Cyclops beam">👁</span>');
    }
    if (tile.medusaPetrified) {
      badges.push('<span class="micro-badge b-medusa" title="Petrified SAFE by Medusa">🐍</span>');
    }
    if (tile.mindBlast) {
      badges.push('<span class="micro-badge b-mind" title="Mind Flayer T-blast">🦑</span>');
    }
    if (tile.unicornHealed) {
      badges.push('<span class="micro-badge b-unicorn" title="Healed by Unicorn">🦄</span>');
    }
    if (tile.knightSlain) {
      badges.push('<span class="micro-badge b-knight" title="Slain by Knight">⚔</span>');
    }
    if (tile.paladinBlessed) {
      badges.push('<span class="micro-badge b-paladin" title="Blessed by Paladin cross">🛡</span>');
    }
    if (tile.bardCharmed) {
      badges.push('<span class="micro-badge b-bard" title="Charmed by Bard ballad">🎵</span>');
    }
    if (tile.druidPurified) {
      badges.push('<span class="micro-badge b-druid" title="Purified by Druid">🌿</span>');
    }
    if (tile.pacified) {
      badges.push('<span class="micro-badge b-cleric" title="Pacified by Cleric">✨</span>');
    }
    if (!badges.length) return '';
    return `<div class="tile-badges">${badges.join('')}</div>`;
  }

  function updateTileElement(r, c) {
    const tile = state.board.grid[r][c];
    const el = state.tileEls.get(keyOf(r, c));
    if (!el) return;

    const k = keyOf(r, c);
    const mark = state.marks.get(k) || null;
    const t = tile.currentType;

    el.className = 'tile';
    if (t === 'RUBBLE') el.classList.add('is-rubble');
    if (t === 'WALL') el.classList.add('is-wall');
    if (tile.isEntrance) el.classList.add('is-entrance');
    if (tile.isExit) el.classList.add('is-exit');
    if (tile.safe) el.classList.add('state-safe');
    else el.classList.add('state-unsafe');

    if (mark === 'safe') el.classList.add('mark-safe');
    if (mark === 'unsafe') el.classList.add('mark-unsafe');
    if (state.wrongMarkKeys.has(k)) el.classList.add('is-mark-wrong');

    if (state.highlightedType && t === state.highlightedType) {
      el.classList.add('is-ref-highlight');
    }

    const markHtml =
      mark === 'safe'
        ? '<span class="tile-mark">✓</span>'
        : mark === 'unsafe'
          ? '<span class="tile-mark">✕</span>'
          : '';

    el.innerHTML = renderTileVisual(tile) + markHtml + buildTileBadgesHtml(tile);
  }

  function renderBoard(animate = false) {
    const n = state.boardSize;
    els.boardFrame.classList.toggle('is-reveal', state.revealEffects);
    els.boardGrid.style.gridTemplateColumns = `repeat(${n}, auto)`;
    els.boardGrid.innerHTML = '';
    state.tileEls.clear();

    const stepDelay = n <= 2 ? 85 : n === 3 ? 55 : n === 4 ? 38 : 26;

    for (let cr = 0; cr < n; cr++) {
      for (let cc = 0; cc < n; cc++) {
        const cardIdx = cr * n + cc;
        const cardData = state.dealtCards[cardIdx];
        const cardEl = document.createElement('div');
        cardEl.className = 'dungeon-card';
        if (cc < n - 1) cardEl.classList.add('has-seam-right');
        if (cr < n - 1) cardEl.classList.add('has-seam-bottom');
        cardEl.dataset.cardId = cardData.id;
        cardEl.title = `${cardData.name} (${cardData.id})`;

        if (animate) {
          cardEl.classList.add('is-dealing');
          cardEl.style.setProperty('--deal-delay', `${cardIdx * stepDelay}ms`);
        }

        for (let lr = 0; lr < 3; lr++) {
          for (let lc = 0; lc < 3; lc++) {
            const r = cr * 3 + lr;
            const c = cc * 3 + lc;
            const tileEl = document.createElement('div');
            tileEl.setAttribute('role', 'gridcell');
            tileEl.dataset.r = String(r);
            tileEl.dataset.c = String(c);

            tileEl.addEventListener('click', (ev) => {
              ev.preventDefault();
              if (performance.now() < drag.suppressClickUntil) return;
              cycleMark(r, c);
              if (state.revealEffects) showInspector(r, c);
            });
            tileEl.addEventListener('contextmenu', (ev) => {
              ev.preventDefault();
              if (
                (drag.pointerId !== null && drag.pointerType !== 'mouse') ||
                performance.now() < drag.suppressContextUntil
              ) {
                return;
              }
              toggleUnsafeMark(r, c);
            });
            tileEl.addEventListener('mouseenter', (ev) => {
              if (drag.pointerId !== null || performance.now() < drag.suppressClickUntil) return;
              scheduleReferenceHighlight(r, c, ev);
              if (state.revealEffects) showInspector(r, c);
            });
            tileEl.addEventListener('mousemove', (ev) => {
              if (drag.pointerId !== null || performance.now() < drag.suppressClickUntil) return;
              scheduleReferenceHighlight(r, c, ev);
            });

            state.tileEls.set(keyOf(r, c), tileEl);
            cardEl.appendChild(tileEl);
            updateTileElement(r, c);
          }
        }

        els.boardGrid.appendChild(cardEl);
      }
    }
  }

  function refreshAllTileOverlays() {
    els.boardFrame.classList.toggle('is-reveal', state.revealEffects);
    const { rows, cols } = state.board;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        updateTileElement(r, c);
      }
    }
    els.inspectorBar.hidden = !state.revealEffects;
    renderOverlay();
  }

  function cycleMark(r, c) {
    if (state.isBusy) return;
    const k = keyOf(r, c);
    const current = state.marks.get(k) || null;
    if (current === null) state.marks.set(k, 'safe');
    else if (current === 'safe') state.marks.set(k, 'unsafe');
    else state.marks.delete(k);
    if (state.wrongMarkKeys.delete(k) && state.wrongMarkKeys.size === 0) {
      els.badgeCheck.hidden = true;
    }
    updateTileElement(r, c);
  }

  function toggleUnsafeMark(r, c) {
    if (state.isBusy) return;
    const k = keyOf(r, c);
    if (state.marks.get(k) === 'unsafe') state.marks.delete(k);
    else state.marks.set(k, 'unsafe');
    if (state.wrongMarkKeys.delete(k) && state.wrongMarkKeys.size === 0) {
      els.badgeCheck.hidden = true;
    }
    updateTileElement(r, c);
  }

  function getTileCenter(r, c) {
    const el = state.tileEls.get(keyOf(r, c));
    if (!el) return null;
    const frameRect = els.boardFrame.getBoundingClientRect();
    const tileRect = el.getBoundingClientRect();
    return {
      x: tileRect.left - frameRect.left + tileRect.width / 2,
      y: tileRect.top - frameRect.top + tileRect.height / 2
    };
  }

  function positionPawn() {
    if (!state.board) return;
    const center = getTileCenter(state.player.r, state.player.c);
    if (!center) return;
    els.playerPawn.style.left = `${center.x}px`;
    els.playerPawn.style.top = `${center.y}px`;
  }

  function renderOverlay() {
    const svg = els.boardOverlay;
    svg.innerHTML = '';
    if (!state.revealEffects || !state.board) return;

    const frameRect = els.boardFrame.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${frameRect.width} ${frameRect.height}`);

    const drawLine = (from, to, attrs) => {
      const a = getTileCenter(from.r, from.c);
      const b = getTileCenter(to.r, to.c);
      if (!a || !b) return;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', a.x.toFixed(1));
      line.setAttribute('y1', a.y.toFixed(1));
      line.setAttribute('x2', b.x.toFixed(1));
      line.setAttribute('y2', b.y.toFixed(1));
      line.setAttribute('stroke-linecap', 'round');
      for (const [k, v] of Object.entries(attrs)) line.setAttribute(k, v);
      svg.appendChild(line);
    };

    const drawPolyline = (points, attrs) => {
      if (!points || points.length < 2) return;
      const coords = points
        .map((pt) => getTileCenter(pt.r, pt.c))
        .filter(Boolean)
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      if (!coords) return;
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('points', coords);
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke-linecap', 'round');
      poly.setAttribute('stroke-linejoin', 'round');
      for (const [k, v] of Object.entries(attrs)) poly.setAttribute(k, v);
      svg.appendChild(poly);
    };

    // 1. Subtle Torch rays & Mirror banish rays
    for (const seg of state.board.torchRays || []) {
      drawLine(seg.from, seg.to, { stroke: '#fbbf24', 'stroke-width': '1.6', opacity: '0.28' });
    }
    for (const seg of state.board.mirrorRays || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#cbd5e1',
        'stroke-width': '1.6',
        'stroke-dasharray': '3 6',
        opacity: '0.32'
      });
    }

    // 1b. Rogue diagonal ambushes & Spore orthogonal spreads
    for (const seg of state.board.rogueStrikes || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#f97316',
        'stroke-width': '2.4',
        'stroke-dasharray': '4 4',
        opacity: '0.72'
      });
    }
    for (const seg of state.board.sporeSpreads || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#a3e635',
        'stroke-width': '3',
        opacity: '0.82',
        style: 'filter: drop-shadow(0 0 4px rgba(163, 230, 53, 0.7));'
      });
    }

    // 2. Hero Auras: Knight rays, Paladin crosses, Bard diagonal ballads, Druid purifies
    for (const seg of state.board.knightRays || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#60a5fa',
        'stroke-width': '2',
        'stroke-dasharray': '5 4',
        opacity: '0.55'
      });
    }
    for (const seg of state.board.paladinCrosses || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#fde047',
        'stroke-width': '2.4',
        'stroke-dasharray': '3 4',
        opacity: '0.58'
      });
    }
    for (const seg of state.board.bardCrosses || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#e879f9',
        'stroke-width': '2.2',
        'stroke-dasharray': '4 4',
        opacity: '0.6'
      });
    }
    for (const seg of state.board.druidAuras || []) {
      drawLine(seg.from, seg.to, {
        stroke: '#4ade80',
        'stroke-width': '2.6',
        opacity: '0.62'
      });
    }

    // 3. Mind Flayer T-blasts
    for (const blast of state.board.mindBlasts || []) {
      for (const pt of blast.tiles) {
        drawLine(blast.origin, pt, {
          stroke: '#c084fc',
          'stroke-width': '1.8',
          'stroke-dasharray': '2 4',
          opacity: '0.52'
        });
      }
    }

    // 4. Directional Medusa gaze rays (lime or reflected silver-cyan)
    for (const ray of state.board.medusaRays || []) {
      drawLine(ray.from, ray.to, {
        stroke: ray.reflected ? '#cbd5e1' : '#a3e635',
        'stroke-width': '2.5',
        'stroke-dasharray': ray.reflected ? '3 3' : '6 3',
        opacity: '0.82'
      });
    }

    // 5. Deadly Cyclops corridors (coral-red)
    for (const corr of state.board.cyclopsCorridors || []) {
      drawLine(corr.from, corr.to, {
        stroke: '#fb7185',
        'stroke-width': '4.2',
        opacity: '0.84',
        style: 'filter: drop-shadow(0 0 6px rgba(251, 113, 133, 0.8));'
      });
    }

    // 5b. Unicorn healing beams (luminous pink)
    for (const ray of state.board.unicornRays || []) {
      drawLine(ray.from, ray.to, {
        stroke: '#f472b6',
        'stroke-width': '2.8',
        'stroke-dasharray': '5 3',
        opacity: '0.82',
        style: 'filter: drop-shadow(0 0 5px rgba(244, 114, 182, 0.7));'
      });
    }

    // 6. Emerald safe shortest path on top
    if (state.board.bfsPath && state.board.bfsPath.length > 1) {
      drawPolyline(state.board.bfsPath, {
        stroke: '#2ed196',
        'stroke-width': '5',
        'stroke-dasharray': '8 6',
        opacity: '0.94',
        style: 'filter: drop-shadow(0 0 6px rgba(46, 209, 150, 0.9));'
      });
      for (const pt of state.board.bfsPath) {
        const c = getTileCenter(pt.r, pt.c);
        if (!c) continue;
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', c.x.toFixed(1));
        dot.setAttribute('cy', c.y.toFixed(1));
        dot.setAttribute('r', '3');
        dot.setAttribute('fill', '#c6ffea');
        dot.setAttribute('opacity', '0.95');
        svg.appendChild(dot);
      }
    }
  }

  function updateHud() {
    if (!state.board) return;
    const { solvable, ratCount, ratThreshold, witchLineThreshold, witchTriggered } = state.board;
    els.deckCount.textContent = String(DECK.cards.length);

    if (solvable) {
      els.badgeSolvable.textContent = `Solvable · Deal #${state.attempts}`;
      els.badgeSolvable.classList.remove('is-unsolvable');
    } else {
      els.badgeSolvable.textContent = state.attempts > 1 ? `Unsolvable (${state.attempts} tries)` : 'Unsolvable';
      els.badgeSolvable.classList.add('is-unsolvable');
    }

    els.badgeMoves.textContent = `Moves: ${state.moves}`;
    els.badgeDeaths.hidden = state.deaths === 0;
    els.badgeDeaths.textContent = `Resets: ${state.deaths}`;

    els.badgeRats.textContent = `🐀 Rats: ${ratCount}/${ratThreshold}`;
    els.badgeRats.classList.toggle('is-unsolvable', ratCount >= ratThreshold);

    if (els.badgeWitches) {
      els.badgeWitches.textContent = `🧙 Coven: ${witchLineThreshold}+/line`;
      els.badgeWitches.classList.toggle('is-unsolvable', Boolean(witchTriggered));
    }
  }

  function resetInspector() {
    els.inspectorBar.hidden = !state.revealEffects;
    els.inspectorBar.innerHTML =
      '<span class="inspector-empty">Hover or tap any tile to inspect its resolved state and effect trace.</span>';
  }

  function showInspector(r, c) {
    if (!state.board) return;
    const tile = state.board.grid[r][c];
    const t = tile.currentType;
    const def = DECK.legend[t];
    const dirSuffix =
      (t === 'MEDUSA' || t === 'UNICORN') && tile.currentDir
        ? ` (${{ N: '↑', E: '→', S: '↓', W: '←' }[tile.currentDir]})`
        : '';
    const name =
      (t === 'ENTRANCE' ? 'Entrance' : t === 'EXIT' ? 'Exit' : def ? def.name : t) + dirSuffix;
    const icon = t === 'ENTRANCE' ? '🚪' : t === 'EXIT' ? '🏆' : def ? def.icon : '?';

    const flags = [];
    if (t === 'MIMIC' && tile.mimicSource) {
      const srcDef = tile.mimicCopiedType ? DECK.legend[tile.mimicCopiedType] : null;
      const srcName = srcDef ? srcDef.name : tile.mimicCopiedType || 'tile';
      flags.push(`became ${srcName}`);
    }
    if (tile.lit) flags.push('Torch-lit');
    if (tile.sporeInfected) flags.push('Spore-infected');
    if (tile.rogueStrike) flags.push('Rogue ambush');
    if (tile.dragonScorch) flags.push('Dragon 3×3 scorch');
    if (tile.cyclopsBeam) flags.push('Cyclops beam');
    if (tile.medusaPetrified) flags.push('Petrified by Medusa');
    if (tile.medusaReflected) flags.push('Reflected');
    if (tile.ghostBanished) flags.push('Ghost banished');
    if (tile.mindBlast) flags.push('Mind Flayer T-blast');
    if (tile.unicornHealed) flags.push('Unicorn-healed');
    if (tile.knightSlain) flags.push('Knight-slain');
    if (tile.paladinBlessed) flags.push('Paladin-blessed');
    if (tile.bardCharmed) flags.push('Bard-charmed');
    if (tile.druidPurified) flags.push('Druid-purified');
    if (tile.pacified) flags.push('Cleric-pacified');

    const safeText = tile.safe ? 'SAFE' : 'DEADLY';
    const safeClass = tile.safe ? 'is-safe' : 'is-unsafe';
    const startBadge = def && SAFETY_BADGE_MAP[def.safetyType] ? SAFETY_BADGE_MAP[def.safetyType].trace : null;
    const logParts = [];
    if (startBadge && !tile.isEntrance && !tile.isExit) {
      logParts.push(startBadge);
    }
    if (tile.effectsLog.length) {
      logParts.push(...tile.effectsLog);
    }
    const trace = logParts.length ? logParts.join(' → ') : 'Base state unchanged';

    els.inspectorBar.innerHTML = `
      <span class="inspector-head">${icon} ${name}</span>
      <span class="inspector-coords">(${r},${c}) · ${tile.cardName}</span>
      <span class="inspector-state ${safeClass}">${safeText}</span>
      ${flags.length ? `<span class="inspector-coords">[${flags.join(', ')}]</span>` : ''}
      <span class="inspector-log">${trace}</span>
    `;
  }

  function tryMove(dr, dc) {
    if (state.isBusy || state.hasWon || !state.board) return 'blocked';

    const { rows, cols, grid } = state.board;
    const nr = state.player.r + dr;
    const nc = state.player.c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return 'blocked';

    const targetKey = keyOf(nr, nc);
    const targetTile = grid[nr][nc];

    if (Engine.isWallTile(targetTile)) {
      const el = state.tileEls.get(targetKey);
      if (el) {
        el.classList.remove('is-bump');
        void el.offsetWidth;
        el.classList.add('is-bump');
      }
      return 'wall';
    }

    state.player.r = nr;
    state.player.c = nc;
    state.moves++;
    positionPawn();

    if (!targetTile.safe) {
      triggerLethalHit();
      return 'lethal';
    }

    updateHud();

    if (targetTile.isExit) {
      state.hasWon = true;
      showVictoryModal();
      return 'won';
    }

    return 'moved';
  }

  function vibrateTouch(pointerType, pattern) {
    if (pointerType !== 'touch') return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function getDragThresholds() {
    const raw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tile-size')) || 56;
    return {
      firstStep: Math.max(20, Math.min(36, Math.round(raw * 0.6))),
      repeatStep: Math.max(28, Math.min(60, Math.round(raw)))
    };
  }

  function endDrag() {
    if (drag.pointerId !== null) {
      try {
        els.boardFrame.releasePointerCapture(drag.pointerId);
      } catch (_) {}
    }
    drag.pointerId = null;
    drag.pointerType = null;
    drag.isDragging = false;
    drag.stepCount = 0;
    drag.startTile = null;
    els.boardFrame.classList.remove('is-dragging');
    els.playerPawn.classList.remove('is-dragging');
  }

  function processDragMove(x, y) {
    const { firstStep, repeatStep } = getDragThresholds();
    for (let i = 0; i < 8 && drag.pointerId !== null; i++) {
      const threshold = drag.stepCount === 0 ? firstStep : repeatStep;
      const dx = x - drag.anchorX;
      const dy = y - drag.anchorY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) < threshold) break;

      let dr = 0;
      let dc = 0;
      if (absX >= threshold && absX >= absY * 1.15) {
        dc = dx > 0 ? 1 : -1;
      } else if (absY >= threshold && absY >= absX * 1.15) {
        dr = dy > 0 ? 1 : -1;
      } else {
        break;
      }

      const outcome = tryMove(dr, dc);
      if (outcome === 'moved') {
        drag.stepCount++;
        if (dc !== 0) {
          drag.anchorX += dc * threshold;
          drag.anchorY = y;
        } else {
          drag.anchorY += dr * threshold;
          drag.anchorX = x;
        }
        vibrateTouch(drag.pointerType, 8);
      } else if (outcome === 'wall' || outcome === 'blocked') {
        drag.anchorX = x;
        drag.anchorY = y;
        if (outcome === 'wall') {
          vibrateTouch(drag.pointerType, 16);
        }
        break;
      } else if (outcome === 'lethal') {
        vibrateTouch(drag.pointerType, [25, 35, 45]);
        endDrag();
        break;
      } else if (outcome === 'won') {
        vibrateTouch(drag.pointerType, [15, 30, 25]);
        endDrag();
        break;
      }
    }
  }

  function triggerLethalHit() {
    state.isBusy = true;
    state.deaths++;
    els.boardFrame.classList.remove('is-lethal');
    els.lethalFlash.classList.remove('is-active');
    void els.boardFrame.offsetWidth;
    els.boardFrame.classList.add('is-lethal');
    els.lethalFlash.classList.add('is-active');

    window.setTimeout(() => {
      state.player = { r: 0, c: 0 };
      state.moves = 0;
      positionPawn();
      updateHud();
      state.isBusy = false;
    }, 390);
  }

  function resetPawn() {
    if (state.isBusy || !state.board) return;
    hideVictoryModal();
    state.player = { r: 0, c: 0 };
    state.moves = 0;
    state.hasWon = false;
    positionPawn();
    updateHud();
  }

  function checkMarkings() {
    if (!state.board) return;
    state.wrongMarkKeys.clear();

    const total = state.marks.size;
    if (total === 0) {
      els.badgeCheck.textContent = 'No marks to check';
      els.badgeCheck.className = 'badge badge-muted';
      els.badgeCheck.hidden = false;
      const { rows, cols } = state.board;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) updateTileElement(r, c);
      }
      return;
    }

    for (const [k, mark] of state.marks.entries()) {
      const [r, c] = k.split(',').map(Number);
      const tile = state.board.grid[r][c];
      const actualSafe = Engine.isWalkable(tile);
      const isWrong = (mark === 'safe' && !actualSafe) || (mark === 'unsafe' && actualSafe);
      if (isWrong) state.wrongMarkKeys.add(k);
    }

    const { rows, cols } = state.board;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) updateTileElement(r, c);
    }

    const wrongCount = state.wrongMarkKeys.size;
    if (wrongCount === 0) {
      els.badgeCheck.textContent = `✓ All ${total} marks correct`;
      els.badgeCheck.className = 'badge';
    } else {
      els.badgeCheck.textContent = `⚠ ${wrongCount} of ${total} marks wrong`;
      els.badgeCheck.className = 'badge is-check-warn';
    }
    els.badgeCheck.hidden = false;
  }

  function resetMarks() {
    if (!state.board) return;
    state.marks.clear();
    state.wrongMarkKeys.clear();
    els.badgeCheck.hidden = true;
    const { rows, cols } = state.board;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) updateTileElement(r, c);
    }
  }

  function showVictoryModal() {
    els.winMoves.textContent = String(state.moves);
    els.winBoard.textContent = `${state.boardSize}×${state.boardSize}`;
    els.winDeal.textContent = String(state.attempts);
    els.winDeaths.textContent = String(state.deaths);
    els.victoryModal.hidden = false;
  }

  function hideVictoryModal() {
    els.victoryModal.hidden = true;
  }

  function computeBoardTypeCounts() {
    const counts = {};
    if (!state.board) return counts;
    const { rows, cols, grid } = state.board;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[r][c].currentType;
        counts[t] = (counts[t] || 0) + 1;
      }
    }
    return counts;
  }

  function renderReferenceList() {
    const entries = Object.values(DECK.legend).sort((a, b) => a.resolveOrder - b.resolveOrder);
    const counts = computeBoardTypeCounts();
    const q = state.refQuery.trim().toLowerCase();

    const matchesFilter = (entry) => {
      if (state.refFilter !== 'ALL' && entry.category !== state.refFilter) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.rule.toLowerCase().includes(q)
      );
    };

    const filtered = entries.filter(matchesFilter);
    els.refTotal.textContent = `${filtered.length}/${entries.length}`;
    els.refList.innerHTML = '';
    state.refItemEls.clear();

    for (const grp of REF_GROUPS) {
      const groupItems = filtered.filter(grp.match);
      if (!groupItems.length) continue;

      const header = document.createElement('div');
      header.className = 'ref-group-title';
      header.textContent = grp.label;
      els.refList.appendChild(header);

      for (const entry of groupItems) {
        const qty = counts[entry.id] || 0;
        const item = document.createElement('div');
        item.className = 'ref-item' + (qty === 0 ? ' is-absent' : '');
        item.dataset.type = entry.id;

        const iconHtml =
          entry.id === 'WALL'
            ? SVG_WALL
            : entry.id === 'SLIME'
              ? SVG_SLIME
              : entry.id === 'BARD'
                ? SVG_BARD
                : entry.id === 'ROGUE'
                  ? SVG_ROGUE
                  : entry.id === 'SPORES'
                    ? SVG_SPORES
                    : entry.id === 'MEDUSA'
                      ? buildMedusaSvg('E')
                      : entry.id === 'UNICORN'
                        ? buildUnicornSvg('E')
                        : `<span>${entry.icon}</span>`;
        const badgeMeta = SAFETY_BADGE_MAP[entry.safetyType] || {
          label: entry.defaultSafe ? 'Starts Safe' : 'Starts Deadly',
          cls: entry.defaultSafe ? 'is-safe' : 'is-unsafe'
        };
        const safeClass = badgeMeta.cls;
        const safeLabel = badgeMeta.label;

        item.innerHTML = `
          <div class="ref-item-icon">${iconHtml}</div>
          <div class="ref-item-body">
            <div class="ref-item-head">
              <span class="ref-step-num">#${entry.resolveOrder}</span>
              <span class="ref-item-name">${entry.name}</span>
              <span class="ref-safe-badge ${safeClass}">${safeLabel}</span>
              ${qty > 0 ? `<span class="ref-board-qty">×${qty}</span>` : ''}
            </div>
            <p class="ref-item-rule">${entry.rule}</p>
          </div>
        `;

        item.addEventListener('mouseenter', () => setHighlightedType(entry.id));
        item.addEventListener('mouseleave', () => setHighlightedType(null));
        item.addEventListener('click', () => {
          setHighlightedType(state.highlightedType === entry.id ? null : entry.id);
        });

        if (entry.id === state.hoveredRefType) {
          item.classList.add('is-board-hover');
        }
        if (entry.id === state.highlightedType) {
          item.classList.add('is-selected');
        }
        state.refItemEls.set(entry.id, item);

        els.refList.appendChild(item);
      }
    }

    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'ref-item-rule';
      empty.style.padding = '16px';
      empty.style.textAlign = 'center';
      empty.textContent = 'No tiles match your filter.';
      els.refList.appendChild(empty);
    }
  }

  function highlightReferenceItem(typeId) {
    if (state.hoveredRefType === typeId) return;
    if (state.hoveredRefType) {
      const prevEl = state.refItemEls.get(state.hoveredRefType);
      if (prevEl) prevEl.classList.remove('is-board-hover');
    }
    state.hoveredRefType = typeId;
    if (!typeId) return;
    const itemEl = state.refItemEls.get(typeId);
    if (!itemEl) return;
    itemEl.classList.add('is-board-hover');
    const listRect = els.refList.getBoundingClientRect();
    const itemRect = itemEl.getBoundingClientRect();
    const targetTop =
      els.refList.scrollTop +
      (itemRect.top - listRect.top) -
      (listRect.height / 2 - itemRect.height / 2);
    els.refList.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }

  function setHighlightedType(typeId) {
    if (state.highlightedType === typeId) return;
    if (state.highlightedType) {
      const prevRef = state.refItemEls.get(state.highlightedType);
      if (prevRef) prevRef.classList.remove('is-selected');
    }
    state.highlightedType = typeId;
    if (typeId) {
      const nextRef = state.refItemEls.get(typeId);
      if (nextRef) nextRef.classList.add('is-selected');
    }
    if (!state.board) return;
    for (const [k, el] of state.tileEls.entries()) {
      const [r, c] = k.split(',').map(Number);
      const t = state.board.grid[r][c].currentType;
      el.classList.toggle('is-ref-highlight', Boolean(typeId && t === typeId));
    }
  }

  function bindEvents() {
    els.sizeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = Number(btn.dataset.size);
        if (size === state.boardSize && state.board) return;
        state.boardSize = size;
        els.sizeButtons.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.size) === size));
        dealNewBoard(true);
      });
    });

    els.btnNewDeal.addEventListener('click', () => dealNewBoard(true));
    els.btnResetMarks.addEventListener('click', resetMarks);
    els.btnCheckMarks.addEventListener('click', checkMarkings);
    els.btnResetPawn.addEventListener('click', resetPawn);

    els.chkGuarantee.addEventListener('change', () => {
      state.guaranteeSolvable = els.chkGuarantee.checked;
    });

    els.chkReveal.addEventListener('change', () => {
      state.revealEffects = els.chkReveal.checked;
      updateTileSizeVar();
      refreshAllTileOverlays();
      if (!state.revealEffects) resetInspector();
      requestAnimationFrame(() => {
        positionPawn();
        renderOverlay();
      });
    });

    els.refSearch.addEventListener('input', () => {
      state.refQuery = els.refSearch.value;
      renderReferenceList();
    });

    els.refFilters.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.refFilter = pill.dataset.filter;
        els.refFilters.forEach((p) => p.classList.toggle('is-active', p === pill));
        renderReferenceList();
      });
    });

    els.btnWinClose.addEventListener('click', hideVictoryModal);
    els.btnWinNewDeal.addEventListener('click', () => dealNewBoard(true));
    els.boardGrid.addEventListener('mouseleave', () => {
      clearHoverTimer();
      state.hoverKey = null;
      highlightReferenceItem(null);
    });

    els.boardFrame.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if (state.isBusy || state.hasWon || !state.board) return;
      if (drag.pointerId !== null) {
        endDrag();
        return;
      }
      drag.suppressClickUntil = 0;
      const tileEl = ev.target && ev.target.closest ? ev.target.closest('.tile') : null;
      const startTile =
        tileEl && tileEl.dataset.r !== undefined && tileEl.dataset.c !== undefined
          ? { r: Number(tileEl.dataset.r), c: Number(tileEl.dataset.c) }
          : null;
      drag.pointerId = ev.pointerId;
      drag.pointerType = ev.pointerType;
      drag.startX = ev.clientX;
      drag.startY = ev.clientY;
      drag.anchorX = ev.clientX;
      drag.anchorY = ev.clientY;
      drag.startTile = startTile;
      drag.isDragging = false;
      drag.stepCount = 0;
    });

    els.boardFrame.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== drag.pointerId) return;
      if (state.isBusy || state.hasWon) {
        endDrag();
        return;
      }
      if (!drag.isDragging) {
        if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < TAP_SLOP_PX) return;
        drag.isDragging = true;
        clearHoverTimer();
        try {
          els.boardFrame.setPointerCapture(ev.pointerId);
        } catch (_) {}
        els.boardFrame.classList.add('is-dragging');
        els.playerPawn.classList.add('is-dragging');
      }
      processDragMove(ev.clientX, ev.clientY);
    });

    const handlePointerFinish = (ev) => {
      if (ev.pointerId !== drag.pointerId) return;
      const wasDragging = drag.isDragging;
      const pointerType = drag.pointerType;
      const startTile = drag.startTile;
      endDrag();
      if (wasDragging) {
        drag.suppressClickUntil = performance.now() + 450;
        if (pointerType !== 'mouse') {
          drag.suppressContextUntil = performance.now() + 450;
        }
      } else if (ev.type === 'pointerup' && startTile && pointerType !== 'mouse') {
        cycleMark(startTile.r, startTile.c);
        if (state.revealEffects) showInspector(startTile.r, startTile.c);
        highlightReferenceItem(state.board.grid[startTile.r][startTile.c].currentType);
        drag.suppressClickUntil = performance.now() + 450;
      }
    };

    els.boardFrame.addEventListener('pointerup', handlePointerFinish);
    els.boardFrame.addEventListener('pointercancel', handlePointerFinish);

    els.boardFrame.addEventListener(
      'touchmove',
      (ev) => {
        if (ev.touches.length === 1) {
          ev.preventDefault();
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (ev) => {
      const target = ev.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      const isTextInput =
        tag === 'textarea' ||
        tag === 'select' ||
        (tag === 'input' && target.type !== 'checkbox' && target.type !== 'radio');
      if (isTextInput) return;

      const key = ev.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        ev.preventDefault();
        tryMove(-1, 0);
      } else if (key === 'arrowdown' || key === 's') {
        ev.preventDefault();
        tryMove(1, 0);
      } else if (key === 'arrowleft' || key === 'a') {
        ev.preventDefault();
        tryMove(0, -1);
      } else if (key === 'arrowright' || key === 'd') {
        ev.preventDefault();
        tryMove(0, 1);
      } else if (key === 'r') {
        ev.preventDefault();
        resetPawn();
      }
    });

    const handleResize = () => {
      if (!state.board) return;
      updateTileSizeVar();
      requestAnimationFrame(() => {
        positionPawn();
        renderOverlay();
      });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => {
      window.setTimeout(handleResize, 120);
    });
  }

  function init() {
    bindEvents();
    dealNewBoard(true);
  }

  init();
})();
