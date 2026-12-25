#!/usr/bin/env node
/**
 * Handcrafted deck generator for Dead End Deck (v7.2 — Classic D&D Pen-and-Paper Dungeon).
 * - Zero-ambiguity SAFE / DEADLY rule text for all 30 tiles (4 Terrain, 2 Relics, 5 Heroes, 19 Monsters).
 * - Replaced Lava & Bridge with Spores (orthogonal Rubble spread) & Rogue (2-tile diagonal ambush).
 * - Mimic resolves last (#30), copying final SAFE / DEADLY state.
 * - Balanced Dire Wolf edges + intra-card wolf pairs.
 * - Unpaired Orcs & Dwarves across cards (>=60% unpaired) so rivalry truly plays across seams.
 * - Sparse Rubble (~6–8%) with Rubble chains for Spores to infect.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const Engine = require('../engine.js');

const ROOT = path.resolve(__dirname, '..');

// Complete Legend: 4 Terrain + 2 Relics + 5 Heroes + 19 Monsters = 30 entries
const LEGEND = {
  // Step 1 · Base Tiles & Terrain (resolveOrder 1 -> 6)
  RUBBLE: {
    id: 'RUBBLE',
    name: 'Rubble',
    icon: '🪨',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 1,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE.'
  },
  WALL: {
    id: 'WALL',
    name: 'Wall',
    icon: '▓',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 2,
    defaultSafe: false,
    blocksLoS: true,
    rule: 'IMPASSABLE. Blocks movement, rays, sightlines, crosses, ambushes, and T-blasts.'
  },
  SHADOW: {
    id: 'SHADOW',
    name: 'Shadow',
    icon: '🌑',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 3,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY.'
  },
  GOBLIN: {
    id: 'GOBLIN',
    name: 'Goblin',
    icon: '👺',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 4,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY.'
  },
  VAMPIRE: {
    id: 'VAMPIRE',
    name: 'Vampire',
    icon: '🧛',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 5,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY.'
  },
  GHOST: {
    id: 'GHOST',
    name: 'Ghost',
    icon: '👻',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 6,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY.'
  },

  // Step 2 · Local & Count Rules (resolveOrder 7 -> 15)
  RAT: {
    id: 'RAT',
    name: 'Rat',
    icon: '🐀',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 7,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. If enough Rats swarm the board (2+ on 2×2, 3+ on 3×3, 5+ on 4×4, 7+ on 5×5), all Rats turn DEADLY.'
  },
  WOLF: {
    id: 'WOLF',
    name: 'Dire Wolf',
    icon: '🐺',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 8,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. If touching another Dire Wolf (up/down/left/right), both turn DEADLY.'
  },
  ORC: {
    id: 'ORC',
    name: 'Orc',
    icon: '👹',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 9,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns SAFE if touching a Dwarf (up/down/left/right).'
  },
  DWARF: {
    id: 'DWARF',
    name: 'Dwarf',
    icon: '🪓',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 10,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns SAFE if touching an Orc (up/down/left/right).'
  },
  MINOTAUR: {
    id: 'MINOTAUR',
    name: 'Minotaur',
    icon: '🐂',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 11,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. Turns DEADLY if 2+ of its 8 surrounding tiles (3×3) are Walls.'
  },
  WITCH: {
    id: 'WITCH',
    name: 'Witch',
    icon: '🧙',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 12,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. If enough Witches share the same row or column (2+ on 2×2/3×3, 3+ on 4×4/5×5), all of them turn DEADLY.'
  },
  SKELETON: {
    id: 'SKELETON',
    name: 'Skeleton',
    icon: '💀',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 13,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. Turns DEADLY if touching a Shadow or Vampire (up/down/left/right).'
  },
  SLIME: {
    id: 'SLIME',
    name: 'Slime',
    icon: '🟢',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 14,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns SAFE if a Torch or Dragon is in any of its 8 surrounding tiles (3×3; immune to Dragon scorch).'
  },
  GARGOYLE: {
    id: 'GARGOYLE',
    name: 'Gargoyle',
    icon: '🗿',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 15,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. Turns DEADLY if on the outer edge of the board (top/bottom row or left/right column).'
  },

  // Step 3 · Rays & Directional (resolveOrder 16 -> 20)
  TORCH: {
    id: 'TORCH',
    name: 'Torch',
    icon: '🔥',
    category: 'ITEM',
    stepGroup: 3,
    resolveOrder: 16,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Turns Shadows and Vampires in the same row or column SAFE. Torch light is interrupted by Wall.'
  },
  MEDUSA: {
    id: 'MEDUSA',
    name: 'Medusa',
    icon: '🐍',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 17,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Looks in the direction shown; turns every tile in that line DEADLY (stopped by Wall; ignores Always-SAFE tiles).'
  },
  MIRROR: {
    id: 'MIRROR',
    name: 'Mirror',
    icon: '🪞',
    category: 'ITEM',
    stepGroup: 3,
    resolveOrder: 18,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Reflects any Medusa looking into it (turning her and her line SAFE) and turns Ghosts in the same row or column SAFE (stopped by Wall).'
  },
  ROGUE: {
    id: 'ROGUE',
    name: 'Rogue',
    icon: '🗡️',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 19,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Ambush strikes up to 2 tiles along all 4 diagonals (NE, NW, SE, SW; stopped by Wall), turning those tiles DEADLY (ignores Always-SAFE tiles).'
  },
  MIND_FLAYER: {
    id: 'MIND_FLAYER',
    name: 'Mind Flayer',
    icon: '🦑',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 20,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns a T-shape below it DEADLY: 1 tile down, plus 3 across one row below that (blocked if directly below is Wall; ignores Always-SAFE tiles).'
  },

  // Step 4 · Area, Spread & Corridor Powers (resolveOrder 21 -> 24)
  SPORES: {
    id: 'SPORES',
    name: 'Spores',
    icon: '🍄',
    category: 'TERRAIN',
    stepGroup: 4,
    resolveOrder: 21,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Spreads orthogonally (up/down/left/right) through any connected Rubble tiles, turning all connected Rubble DEADLY.'
  },
  DRAGON: {
    id: 'DRAGON',
    name: 'Dragon',
    icon: '🐉',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 22,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns all 8 surrounding tiles (3×3 area) DEADLY (ignores Wall & Always-SAFE tiles).'
  },
  PIRATE_SHIP: {
    id: 'PIRATE_SHIP',
    name: 'Pirate Ship',
    icon: '⛵',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 23,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. If 2+ Pirate Ships see each other in a row or column (stopped by Wall), those Ships and every tile between them turn DEADLY. Outer pair beats Cyclops.'
  },
  CYCLOPS: {
    id: 'CYCLOPS',
    name: 'Cyclops',
    icon: '👁️',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 24,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. If 2+ Cyclopes see each other in a row or column (stopped by Wall), every monster strictly between them turns SAFE (Cyclops tiles stay DEADLY). Outer pair beats Pirate Ship.'
  },

  // Step 5 · Heroes & Healing (resolveOrder 25 -> 29)
  KNIGHT: {
    id: 'KNIGHT',
    name: 'Knight',
    icon: '⚔️',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 25,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Charges down its row and column (stopped by Wall), slaying Goblins, Rats, Skeletons, and Slimes and turning them SAFE.'
  },
  PALADIN: {
    id: 'PALADIN',
    name: 'Paladin',
    icon: '🛡️',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 26,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Turns deadly monsters and cursed/infected tiles SAFE up to 2 tiles up, down, left, and right (stopped by Wall; ignores dark Shadow & Spores).'
  },
  BARD: {
    id: 'BARD',
    name: 'Bard',
    icon: '🎵',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 27,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Plays a soothing ballad up to 2 tiles diagonally (NE, NW, SE, SW; stopped by Wall), turning deadly monsters and cursed/infected tiles SAFE (ignores dark Shadow & Spores).'
  },
  DRUID: {
    id: 'DRUID',
    name: 'Druid',
    icon: '🌿',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 28,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Purifies all 4 orthogonal neighbors (up/down/left/right), turning monsters, cursed/infected tiles, Shadow, and Spores SAFE (ignores Wall).'
  },
  CLERIC: {
    id: 'CLERIC',
    name: 'Cleric',
    icon: '🔮',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 29,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. If 3+ of their 8 surrounding tiles (3×3) are deadly monsters, turns all 8 surrounding tiles SAFE (ignores Wall).'
  },

  // Step 6 · Final Copy (resolveOrder 30)
  MIMIC: {
    id: 'MIMIC',
    name: 'Mimic',
    icon: '📦',
    category: 'CREATURE',
    stepGroup: 6,
    resolveOrder: 30,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'Resolves last. Copies the final SAFE or DEADLY state of the tile directly to its left (or right if on the left edge). Walls count as DEADLY.'
  }
};

// Short aliases for readable 3x3 layouts
const RB = 'RUBBLE';
const W = 'WALL';
const SP = 'SPORES';
const SH = 'SHADOW';
const TO = 'TORCH';
const MR = 'MIRROR';
const MI = 'MIMIC';
const GO = 'GOBLIN';
const GH = 'GHOST';
const RA = 'RAT';
const WO = 'WOLF';
const OR = 'ORC';
const DW = 'DWARF';
const VA = 'VAMPIRE';
const MN = 'MINOTAUR';
const WI = 'WITCH';
const SK = 'SKELETON';
const SL = 'SLIME';
const GA = 'GARGOYLE';
const MEN = 'MEDUSA:N';
const MEE = 'MEDUSA:E';
const MES = 'MEDUSA:S';
const MEW = 'MEDUSA:W';
const RO = 'ROGUE';
const MF = 'MIND_FLAYER';
const DR = 'DRAGON';
const PS = 'PIRATE_SHIP';
const CY = 'CYCLOPS';
const KN = 'KNIGHT';
const PA = 'PALADIN';
const BA = 'BARD';
const DU = 'DRUID';
const CL = 'CLERIC';

// 100 balanced handcrafted 3x3 D&D room cards (v7.2):
// - Every card is valid as BOTH Start (top-left) AND Exit (bottom-right) card!
// - Zero MIND_FLAYER at (0,1) or (0,2).
// - Sparse Rubble (~6–8%) with adjacent Spores for lively spread across rooms & seams.
// - Orcs & Dwarves >=60% unpaired on each card.
// - Balanced Dire Wolf edges + 8 intra-card wolf pairs.
const HANDCRAFTED_CARDS = [
  // --- 1. Dragon & Cyclops Lairs ---
  { name: "Wyrm Crossing", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, SK, WI], [GA, BA, KN], [OR, CY, PS]] },
  { name: "Cyclops Corridor", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, PS, CY], [DU, GA, WO], [PS, DW, VA]] },
  { name: "Wyrm Edge", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, PS, RB], [CY, W, SK], [OR, CY, PS]] },
  { name: "One-Eye Overlook", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, RB, TO], [GA, PS, WI], [BA, SL, CY]] },
  { name: "Twin Wyrm Roost", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, OR, PS], [WI, RB, MI], [CY, GO, CY]] },
  { name: "Titan Eye Span", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, WI, GA], [DW, BA, PS], [GO, CY, WO]] },
  { name: "Drake & Eye", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, SK, CY], [CL, WI, PS], [SL, CY, VA]] },
  { name: "Ember Vault", archetype: "Dragon & Cyclops Lairs", tiles: [[W, PS, WO], [MEE, CY, SH], [PS, RB, CY]] },
  { name: "Gaze Trench", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, GO, PS], [CL, KN, W], [PS, DW, CY]] },
  { name: "Wyrm & Sentinel", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, BA, PA], [WO, CY, VA], [CY, SH, PS]] },

  // --- 2. Torch, Ghost & Shadow Catacombs ---
  { name: "Catacomb Torch", archetype: "Torch & Shadow Catacombs", tiles: [[SH, TO, GH], [VA, MN, GH], [W, MR, OR]] },
  { name: "Lantern Hall", archetype: "Torch & Shadow Catacombs", tiles: [[SH, TO, VA], [MN, SL, WO], [DW, W, RO]] },
  { name: "Gloom Gallery", archetype: "Torch & Shadow Catacombs", tiles: [[RB, VA, SH], [MN, TO, SL], [OR, W, WI]] },
  { name: "Dusk Vault", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, RB], [SH, RB, MN], [GH, CY, RA]] },
  { name: "Brazier Crypt", archetype: "Torch & Shadow Catacombs", tiles: [[RB, VA, TO], [WI, SH, MN], [DW, KN, GH]] },
  { name: "Flicker Lane", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, W], [SH, MR, GH], [GO, WO, RO]] },
  { name: "Night Watch", archetype: "Torch & Shadow Catacombs", tiles: [[SH, SK, WI], [VA, TO, GH], [WO, PS, W]] },
  { name: "Deep Torch", archetype: "Torch & Shadow Catacombs", tiles: [[SP, TO, VA], [MN, SH, WO], [W, OR, RB]] },
  { name: "Shadow Alley", archetype: "Torch & Shadow Catacombs", tiles: [[SH, CL, DR], [TO, MI, VA], [GH, RA, RB]] },
  { name: "Ember Nave", archetype: "Torch & Shadow Catacombs", tiles: [[RB, TO, SH], [VA, W, CL], [SK, GH, PS]] },

  // --- 3. Medusa & Mirror Galleries ---
  { name: "Mirror Parlor", archetype: "Medusa Galleries", tiles: [[MES, GH, MR], [MN, SK, WI], [OR, W, KN]] },
  { name: "Gorgon Hall", archetype: "Medusa Galleries", tiles: [[DR, MEN, W], [PA, MN, GH], [KN, DW, RA]] },
  { name: "Reflected Gaze", archetype: "Medusa Galleries", tiles: [[WI, KN, BA], [MEW, VA, MR], [RA, GH, RO]] },
  { name: "Serpent Edge", archetype: "Medusa Galleries", tiles: [[MF, CL, W], [MEE, DU, VA], [MF, GH, SH]] },
  { name: "Glass Alcove", archetype: "Medusa Galleries", tiles: [[MR, GH, SK], [RB, MES, MR], [SK, OR, W]] },
  { name: "Stone Gallery", archetype: "Medusa Galleries", tiles: [[TO, SH, VA], [WO, RB, W], [MEW, PA, WI]] },
  { name: "Twin Mirrors", archetype: "Medusa Galleries", tiles: [[MR, GH, MR], [MI, SK, PS], [MEW, DU, DW]] },
  { name: "Petrified Pass", archetype: "Medusa Galleries", tiles: [[OR, MEE, RA], [W, CL, DU], [GH, TO, SH]] },
  { name: "Reflective Ward", archetype: "Medusa Galleries", tiles: [[RB, PA, W], [MES, GH, SP], [DW, MR, MR]] },
  { name: "Viper Corridor", archetype: "Medusa Galleries", tiles: [[VA, TO, MR], [MN, MEN, GH], [W, PS, RA]] },

  // --- 4. Witch Covens & Rat Warrens ---
  { name: "Coven Corner", archetype: "Witch Covens & Rat Warrens", tiles: [[OR, CY, WI], [RA, GA, SK], [CL, RB, GH]] },
  { name: "Broom Cellar", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, RA, WO], [KN, RB, RB], [TO, VA, DW]] },
  { name: "Rat Burrow", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, MEN, GO], [CL, MI, SK], [VA, SH, W]] },
  { name: "Hags Crossing", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, CL, DR], [W, MN, SK], [RB, RA, SP]] },
  { name: "Gnawed Sanctum", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, RB, SL], [WI, TO, VA], [DR, W, GH]] },
  { name: "Cauldron Vault", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, TO, SH], [CY, RA, W], [OR, MR, PS]] },
  { name: "Sewer Coven", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, WI, W], [MN, TO, RA], [SP, SL, OR]] },
  { name: "Hexed Alley", archetype: "Witch Covens & Rat Warrens", tiles: [[PS, RB, RA], [MEE, W, WI], [RO, SH, RB]] },
  { name: "Vermin Loft", archetype: "Witch Covens & Rat Warrens", tiles: [[SH, DU, WI], [MI, MN, RA], [W, OR, MES]] },
  { name: "Three-Line Hex", archetype: "Witch Covens & Rat Warrens", tiles: [[CY, MN, WI], [WO, W, RB], [DW, TO, VA]] },

  // --- 5. Mind Flayer Sanctums ---
  { name: "Brain Sanctum", archetype: "Mind Flayer Sanctums", tiles: [[RB, PA, W], [MF, RB, WI], [DW, RA, DR]] },
  { name: "Psionic Vault", archetype: "Mind Flayer Sanctums", tiles: [[MF, SH, WI], [BA, GA, DU], [CL, VA, RB]] },
  { name: "Illithid Gate", archetype: "Mind Flayer Sanctums", tiles: [[W, PA, CL], [MN, SK, MF], [OR, VA, RO]] },
  { name: "Neural Crypt", archetype: "Mind Flayer Sanctums", tiles: [[CY, DU, WO], [MF, GO, WI], [PS, RA, DW]] },
  { name: "Mental Storm", archetype: "Mind Flayer Sanctums", tiles: [[W, RB, SH], [MF, MEN, BA], [RB, PA, OR]] },
  { name: "Elder Spire", archetype: "Mind Flayer Sanctums", tiles: [[MF, WI, KN], [KN, GO, SK], [TO, DW, W]] },
  { name: "Mind Trap", archetype: "Mind Flayer Sanctums", tiles: [[W, GO, WI], [MF, WO, PA], [OR, SL, TO]] },
  { name: "Tentacle Hall", archetype: "Mind Flayer Sanctums", tiles: [[W, PS, WO], [MN, MF, RB], [DW, RA, SH]] },
  { name: "Psychic Arch", archetype: "Mind Flayer Sanctums", tiles: [[RB, W, TO], [MN, GA, MF], [WI, BA, OR]] },
  { name: "Thrall Chamber", archetype: "Mind Flayer Sanctums", tiles: [[MF, RB, CY], [W, MN, PS], [GO, DW, RA]] },

  // --- 6. Minotaur Labyrinths & Gargoyle Perches ---
  { name: "Bull Pen", archetype: "Minotaur Labyrinths", tiles: [[W, MN, OR], [GO, GA, WO], [RA, SP, RB]] },
  { name: "Stone Maze", archetype: "Minotaur Labyrinths", tiles: [[MF, W, MN], [CY, RB, PA], [DW, GO, RO]] },
  { name: "Cornered Beast", archetype: "Minotaur Labyrinths", tiles: [[MF, BA, PS], [GO, GA, WI], [OR, VA, W]] },
  { name: "Twisted Hall", archetype: "Minotaur Labyrinths", tiles: [[W, SK, DU], [WI, DW, RB], [SP, SL, SH]] },
  { name: "Horned Guard", archetype: "Minotaur Labyrinths", tiles: [[W, MEW, CY], [MN, WI, RA], [OR, BA, TO]] },
  { name: "Raging Turn", archetype: "Minotaur Labyrinths", tiles: [[MN, W, WI], [WO, GA, MN], [DW, VA, SH]] },
  { name: "Pillar Ring", archetype: "Minotaur Labyrinths", tiles: [[KN, MN, W], [W, PA, W], [OR, RA, MN]] },
  { name: "Labyrinth Edge", archetype: "Minotaur Labyrinths", tiles: [[W, RB, PS], [WI, GA, RB], [DW, SH, VA]] },
  { name: "Broken Maze", archetype: "Minotaur Labyrinths", tiles: [[W, SK, GA], [GO, MN, DU], [TO, SH, OR]] },
  { name: "Dead End Bull", archetype: "Minotaur Labyrinths", tiles: [[GA, WI, W], [PA, GA, PA], [RA, RB, SP]] },

  // --- 7. Orc vs. Dwarf Frontlines ---
  { name: "Tavern Brawl", archetype: "Orc vs. Dwarf Frontlines", tiles: [[MN, DW, OR], [WO, RB, RB], [GO, SH, OR]] },
  { name: "Axe & Club", archetype: "Orc vs. Dwarf Frontlines", tiles: [[DW, OR, KN], [MR, WI, W], [PS, MR, DW]] },
  { name: "Skirmish Hall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, WI], [MN, W, CL], [RO, VA, DW]] },
  { name: "Edge Rival", archetype: "Orc vs. Dwarf Frontlines", tiles: [[PS, MN, OR], [W, BA, DW], [GO, SH, CY]] },
  { name: "Twin Brawls", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, OR], [MEE, W, TO], [SH, DW, MES]] },
  { name: "Grudge Alley", archetype: "Orc vs. Dwarf Frontlines", tiles: [[DW, BA, DU], [OR, GO, WI], [RB, W, VA]] },
  { name: "Iron Clash", archetype: "Orc vs. Dwarf Frontlines", tiles: [[W, GA, DW], [MN, DW, OR], [DU, SH, RB]] },
  { name: "Warband Gate", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, CY], [PS, RB, CL], [KN, CY, DU]] },
  { name: "Broken Truce", archetype: "Orc vs. Dwarf Frontlines", tiles: [[GO, OR, DW], [W, MN, BA], [WI, OR, SP]] },
  { name: "Shield Wall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, PA], [MF, W, MR], [DU, RB, VA]] },

  // --- 8. Dire Wolf Hunting Grounds (balanced edges + 8 intra-card pairs!) ---
  { name: "Pack Hollow", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, WO, PA], [MI, WI, RB], [OR, BA, WO]] },
  { name: "Lone Howl", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, W], [DW, RB, WO], [SP, WO, RB]] },
  { name: "Fang Den", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, SK, WO], [W, DU, PA], [OR, WO, WO]] },
  { name: "Twin Tracks", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, WI], [W, DW, RB], [GO, WO, WO]] },
  { name: "Prowler Ridge", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, WO], [W, PS, RB], [OR, VA, WO]] },
  { name: "Stalker Lair", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, WO, KN], [W, RB, RA], [RB, SP, WO]] },
  { name: "Alpha Clearing", archetype: "Dire Wolf Hunting Grounds", tiles: [[GA, WO, W], [WO, RB, PS], [WO, SH, WO]] },
  { name: "Howling Brush", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, CL, WO], [W, RB, CY], [DW, WO, WO]] },
  { name: "Moonlit Pack", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, VA, TO], [MN, W, WO], [WO, SH, CY]] },
  { name: "Border Wolves", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, WO], [WO, WO, RB], [GO, KN, VA]] },

  // --- 9. Heroes' Bastion (Knight, Paladin, Bard, Druid, Cleric) ---
  { name: "Holy Cross", archetype: "Heroes' Bastion", tiles: [[KN, PA, GO], [W, RB, SL], [OR, RA, CY]] },
  { name: "Lich Purged", archetype: "Heroes' Bastion", tiles: [[DR, CL, RB], [BA, RB, WO], [DW, VA, W]] },
  { name: "Dawn Bastion", archetype: "Heroes' Bastion", tiles: [[PA, GO, VA], [DU, DR, CL], [OR, MI, W]] },
  { name: "Bardic Shrine", archetype: "Heroes' Bastion", tiles: [[GH, CL, BA], [DR, CL, MI], [DW, W, PS]] },
  { name: "Sanctified Hall", archetype: "Heroes' Bastion", tiles: [[KN, BA, SL], [DR, CL, TO], [W, SH, GO]] },
  { name: "Druid Grove", archetype: "Heroes' Bastion", tiles: [[GO, DU, DR], [CL, PA, PS], [SH, SP, RB]] },
  { name: "Templar Arch", archetype: "Heroes' Bastion", tiles: [[W, PA, KN], [MR, PS, RB], [OR, RO, CY]] },
  { name: "Mercy Altar", archetype: "Heroes' Bastion", tiles: [[W, CL, DU], [MF, BA, VA], [DW, CY, PA]] },
  { name: "Crossguard", archetype: "Heroes' Bastion", tiles: [[RB, DU, W], [KN, WI, MI], [DR, CL, SH]] },
  { name: "Song & Shield", archetype: "Heroes' Bastion", tiles: [[DR, BA, RB], [CL, W, WI], [DW, KN, PA]] },

  // --- 10. Fungal Hollows & Rogue Den ---
  { name: "Spore Crawl", archetype: "Fungal Hollows & Rogue Den", tiles: [[RB, RB, RB], [MN, W, SL], [SP, TO, RB]] },
  { name: "Myconid Mimic", archetype: "Fungal Hollows & Rogue Den", tiles: [[RB, MI, SP], [GA, DU, SK], [DW, SH, W]] },
  { name: "Torch Crate", archetype: "Fungal Hollows & Rogue Den", tiles: [[MI, TO, SH], [SL, W, PS], [OR, VA, SK]] },
  { name: "Dagger Ford", archetype: "Fungal Hollows & Rogue Den", tiles: [[RB, SL, TO], [W, KN, RA], [RO, GO, DW]] },
  { name: "Double Mimic", archetype: "Fungal Hollows & Rogue Den", tiles: [[DW, MI, SL], [MN, GA, RB], [SP, W, OR]] },
  { name: "Edge Chest", archetype: "Fungal Hollows & Rogue Den", tiles: [[MI, SK, W], [GA, BA, RB], [OR, SH, RO]] },
  { name: "Fungal Arch", archetype: "Fungal Hollows & Rogue Den", tiles: [[SP, RB, SL], [MN, W, CL], [DW, DU, RB]] },
  { name: "Spore & Mirror", archetype: "Fungal Hollows & Rogue Den", tiles: [[MEN, RB, MR], [SP, MN, MI], [W, OR, GH]] },
  { name: "Trickster Box", archetype: "Fungal Hollows & Rogue Den", tiles: [[W, MI, SP], [SK, MEW, RB], [SL, DU, GO]] },
  { name: "Shadowblade Way", archetype: "Fungal Hollows & Rogue Den", tiles: [[SL, RB, RO], [MN, W, RB], [SK, KN, SL]] }
];

function computeOrcDwarfPairingStats(cards) {
  let totalOrc = 0;
  let pairedOrc = 0;
  let totalDwarf = 0;
  let pairedDwarf = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const card of cards) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const id = card.tiles[r][c];
        if (id === 'ORC') {
          totalOrc++;
          const hit = dirs.some(([dr, dc]) => card.tiles[r + dr]?.[c + dc] === 'DWARF');
          if (hit) pairedOrc++;
        } else if (id === 'DWARF') {
          totalDwarf++;
          const hit = dirs.some(([dr, dc]) => card.tiles[r + dr]?.[c + dc] === 'ORC');
          if (hit) pairedDwarf++;
        }
      }
    }
  }
  return { totalOrc, pairedOrc, totalDwarf, pairedDwarf };
}

function computeWolfStats(cards) {
  let total = 0;
  let intraPairs = 0;
  const edges = { top: 0, bottom: 0, left: 0, right: 0, center: 0 };
  for (const card of cards) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (card.tiles[r][c] !== 'WOLF') continue;
        total++;
        if (r === 0) edges.top++;
        if (r === 2) edges.bottom++;
        if (c === 0) edges.left++;
        if (c === 2) edges.right++;
        if (r === 1 && c === 1) edges.center++;
        if (card.tiles[r][c + 1] === 'WOLF') intraPairs++;
        if (card.tiles[r + 1]?.[c] === 'WOLF') intraPairs++;
      }
    }
  }
  return { total, intraPairs, edges };
}

// Validate that a card can safely serve as BOTH Start (top-left) AND Exit (bottom-right) card.
// Uses passive 'FLOOR' dummy cards so SPORES on an inner seam don't flood a 27-tile dummy Rubble ocean.
function validateStartAndExitCard(card) {
  const errors = [];
  if (Engine.parseTileSpec(card.tiles[0][1]).type === 'MIND_FLAYER' || Engine.parseTileSpec(card.tiles[0][2]).type === 'MIND_FLAYER') {
    errors.push('MIND_FLAYER at (0,1) or (0,2) reaches bottom-right exit zone');
  }

  const floorCard = { id: 'FL', name: 'Floor', tiles: [['FLOOR', 'FLOOR', 'FLOOR'], ['FLOOR', 'FLOOR', 'FLOOR'], ['FLOOR', 'FLOOR', 'FLOOR']] };
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Start-card check (top-left 3x3)
  const startRes = Engine.resolveBoard([card, floorCard, floorCard, floorCard], 2, LEGEND);
  const startVisited = new Set(['0,0']);
  const startQ = [[0, 0]];
  let canLeaveStart = false;
  while (startQ.length) {
    const [r, c] = startQ.shift();
    if (r === 2 || c === 2) {
      canLeaveStart = true;
      break;
    }
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
      const k = `${nr},${nc}`;
      if (startVisited.has(k)) continue;
      if (!Engine.isWalkable(startRes.grid[nr][nc])) continue;
      startVisited.add(k);
      startQ.push([nr, nc]);
    }
  }
  if (!canLeaveStart) errors.push('cannot exit card when placed as Start (0,0)');

  // Exit-card check (bottom-right 3x3)
  const exitRes = Engine.resolveBoard([floorCard, floorCard, floorCard, card], 2, LEGEND);
  const exitVisited = new Set(['5,5']);
  const exitQ = [[5, 5]];
  let canReachExit = false;
  while (exitQ.length) {
    const [r, c] = exitQ.shift();
    if (r === 3 || c === 3) {
      canReachExit = true;
      break;
    }
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 3 || nr > 5 || nc < 3 || nc > 5) continue;
      const k = `${nr},${nc}`;
      if (exitVisited.has(k)) continue;
      if (!Engine.isWalkable(exitRes.grid[nr][nc])) continue;
      exitVisited.add(k);
      exitQ.push([nr, nc]);
    }
  }
  if (!canReachExit) errors.push('cannot reach (5,5) from top/left edge when placed as Exit');

  return errors;
}

function buildDeck() {
  if (HANDCRAFTED_CARDS.length !== 100) {
    throw new Error(`Expected exactly 100 handcrafted cards, got ${HANDCRAFTED_CARDS.length}`);
  }

  const cards = HANDCRAFTED_CARDS.map((spec, idx) => ({
    id: `C${String(idx + 1).padStart(3, '0')}`,
    name: spec.name,
    archetype: spec.archetype,
    tiles: spec.tiles.map((row) => row.slice())
  }));

  const sigs = new Set();
  const names = new Set();
  for (const card of cards) {
    if (card.tiles.length !== 3 || card.tiles.some((r) => r.length !== 3)) {
      throw new Error(`Card ${card.id} (${card.name}) is not 3x3`);
    }
    for (const row of card.tiles) {
      for (const id of row) {
        const pType = Engine.parseTileSpec(id).type;
        if (!LEGEND[pType]) throw new Error(`Unknown tile ID "${id}" in card ${card.id} (${card.name})`);
      }
    }
    const sig = card.tiles.flat().join(',');
    if (sigs.has(sig)) throw new Error(`Duplicate card layout on ${card.id} (${card.name})`);
    if (names.has(card.name)) throw new Error(`Duplicate card name "${card.name}"`);
    sigs.add(sig);
    names.add(card.name);
    const edgeErrs = validateStartAndExitCard(card);
    if (edgeErrs.length) {
      throw new Error(`Card ${card.id} (${card.name}) failed Start/Exit validity: ${edgeErrs.join('; ')}`);
    }
  }

  const terrainCount = Object.values(LEGEND).filter((e) => e.category === 'TERRAIN').length;
  const itemCount = Object.values(LEGEND).filter((e) => e.category === 'ITEM').length;
  const heroCount = Object.values(LEGEND).filter((e) => e.category === 'HERO').length;
  const creatureCount = Object.values(LEGEND).filter((e) => e.category === 'CREATURE').length;

  return {
    meta: {
      title: 'Dead End Deck',
      version: '7.2.0',
      design: 'classic-dnd-pen-and-paper',
      archetypeCount: 10,
      cardSize: 3,
      cardCount: cards.length,
      terrainCount,
      itemCount,
      heroCount,
      creatureCount,
      totalLegendEntries: Object.keys(LEGEND).length
    },
    legend: LEGEND,
    cards
  };
}

function main() {
  const deck = buildDeck();
  const jsonText = JSON.stringify(deck, null, 2);

  const jsonPath = path.join(ROOT, 'deck.json');
  const jsPath = path.join(ROOT, 'deck-data.js');

  fs.writeFileSync(jsonPath, jsonText + '\n', 'utf8');

  const jsText = `/* Auto-generated by scripts/generate-deck.js — do not edit by hand. */\n(function (root, factory) {\n  if (typeof module === 'object' && module.exports) {\n    module.exports = factory();\n  } else {\n    root.DEAD_END_DECK = factory();\n  }\n})(typeof globalThis !== 'undefined' ? globalThis : this, function () {\n  'use strict';\n  return ${jsonText};\n});\n`;
  fs.writeFileSync(jsPath, jsText, 'utf8');

  const actual = {};
  for (const c of deck.cards) {
    for (const row of c.tiles) {
      for (const id of row) {
        const baseId = Engine.parseTileSpec(id).type;
        actual[baseId] = (actual[baseId] || 0) + 1;
      }
    }
  }
  const missing = Object.keys(LEGEND).filter((id) => !actual[id]);
  if (missing.length) {
    throw new Error(`Missing legend entries in handcrafted cards: ${missing.join(', ')}`);
  }

  const od = computeOrcDwarfPairingStats(deck.cards);
  const ws = computeWolfStats(deck.cards);
  const rubblePct = ((actual.RUBBLE / 900) * 100).toFixed(1);
  console.log(
    `Generated ${deck.cards.length} handcrafted D&D cards (${deck.meta.terrainCount} terrain, ${deck.meta.itemCount} relics, ${deck.meta.heroCount} heroes, ${deck.meta.creatureCount} monsters).`
  );
  console.log(`Rubble density: ${actual.RUBBLE}/900 (${rubblePct}%)`);
  console.log(
    `Intra-card pairing: Orcs paired=${od.pairedOrc}/${od.totalOrc} (${((od.pairedOrc / od.totalOrc) * 100).toFixed(1)}%) | Dwarves paired=${od.pairedDwarf}/${od.totalDwarf} (${((od.pairedDwarf / od.totalDwarf) * 100).toFixed(1)}%)`
  );
  console.log(
    `Dire Wolves: total=${ws.total}, intraPairs=${ws.intraPairs}, edges=${JSON.stringify(ws.edges)}`
  );
  console.log(`Distribution: ${Object.keys(LEGEND).map((id) => `${id}:${actual[id]}`).join('  ')}`);
  console.log(`Wrote ${jsonPath}`);
  console.log(`Wrote ${jsPath}`);
}

if (require.main === module) {
  main();
}

module.exports = {
  buildDeck,
  validateStartAndExitCard,
  computeOrcDwarfPairingStats,
  computeWolfStats,
  LEGEND,
  HANDCRAFTED_CARDS
};
