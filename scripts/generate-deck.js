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
  // Step 1 · Terrain & Opening Monsters (resolveOrder 1 -> 6)
  RUBBLE: {
    id: 'RUBBLE',
    name: 'Rubble',
    icon: '🪨',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 1,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Safe ground, unless infected by Spores (#21).'
  },
  WALL: {
    id: 'WALL',
    name: 'Wall',
    icon: '▓',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 2,
    defaultSafe: false,
    safetyType: 'IMPASSABLE',
    blocksLoS: true,
    rule: 'Can’t be entered. Stops rays, sightlines, crosses, diagonal strikes, and T-blasts.'
  },
  SHADOW: {
    id: 'SHADOW',
    name: 'Shadow',
    icon: '🌑',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 3,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'Deadly darkness, unless cleared by Torch (#16), Druid (#28), or Cleric (#29).'
  },
  GOBLIN: {
    id: 'GOBLIN',
    name: 'Goblin',
    icon: '👺',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 4,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if touching 2+ other monsters (up, down, left, right).'
  },
  VAMPIRE: {
    id: 'VAMPIRE',
    name: 'Vampire',
    icon: '🧛',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 5,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if a Shadow is in any of its 8 surrounding tiles.'
  },
  GHOST: {
    id: 'GHOST',
    name: 'Ghost',
    icon: '👻',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 6,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if a Wall is in any of its 8 surrounding tiles.'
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
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'If enough Rats are on the board (2+ on 2×2, 3+ on 3×3, 5+ on 4×4, 7+ on 5×5), all Rats turn DEADLY.'
  },
  WOLF: {
    id: 'WOLF',
    name: 'Dire Wolf',
    icon: '🐺',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 8,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if touching another Dire Wolf (up, down, left, right).'
  },
  ORC: {
    id: 'ORC',
    name: 'Orc',
    icon: '👹',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 9,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'Turns SAFE if touching a Dwarf (up, down, left, right).'
  },
  DWARF: {
    id: 'DWARF',
    name: 'Dwarf',
    icon: '🪓',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 10,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'Turns SAFE if touching an Orc (up, down, left, right).'
  },
  MINOTAUR: {
    id: 'MINOTAUR',
    name: 'Minotaur',
    icon: '🐂',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 11,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if 2+ of its 8 surrounding tiles are Walls.'
  },
  WITCH: {
    id: 'WITCH',
    name: 'Witch',
    icon: '🧙',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 12,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'If enough Witches share the same row or column (2+ on 2×2/3×3, 3+ on 4×4/5×5), those Witches turn DEADLY.'
  },
  SKELETON: {
    id: 'SKELETON',
    name: 'Skeleton',
    icon: '💀',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 13,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if touching a Shadow or Vampire (up, down, left, right).'
  },
  SLIME: {
    id: 'SLIME',
    name: 'Slime',
    icon: '🟢',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 14,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'Turns SAFE if a Torch or Dragon is in any of its 8 surrounding tiles (immune to Dragon scorch).'
  },
  GARGOYLE: {
    id: 'GARGOYLE',
    name: 'Gargoyle',
    icon: '🗿',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 15,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Turns DEADLY if on the outer edge of the board (top, bottom, left, or right edge).'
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
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'Turns Shadows and Vampires in the same row or column SAFE (stopped by Wall).'
  },
  MEDUSA: {
    id: 'MEDUSA',
    name: 'Medusa',
    icon: '🐍',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 17,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'Looks in the direction shown (stopped by Wall or Mirror) and petrifies deadly monsters in that line, turning them SAFE.'
  },
  MIRROR: {
    id: 'MIRROR',
    name: 'Mirror',
    icon: '🪞',
    category: 'ITEM',
    stepGroup: 3,
    resolveOrder: 18,
    defaultSafe: true,
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'Reflects any Medusa looking into it (turning her SAFE) and turns deadly Ghosts in the same row or column SAFE (stopped by Wall).'
  },
  ROGUE: {
    id: 'ROGUE',
    name: 'Rogue',
    icon: '🗡️',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 19,
    defaultSafe: false,
    safetyType: 'ALWAYS_DEADLY',
    blocksLoS: false,
    rule: 'Strikes up to 2 tiles diagonally in all 4 directions, turning those tiles DEADLY (stopped by Wall).'
  },
  MIND_FLAYER: {
    id: 'MIND_FLAYER',
    name: 'Mind Flayer',
    icon: '🦑',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 20,
    defaultSafe: false,
    safetyType: 'ALWAYS_DEADLY',
    blocksLoS: false,
    rule: 'Turns a T-shape below it DEADLY: 1 tile down, plus 3 across the row below that (blocked if directly below is Wall).'
  },

  // Step 4 · Area, Spread & Corridor Powers (resolveOrder 21 -> 23)
  SPORES: {
    id: 'SPORES',
    name: 'Spores',
    icon: '🍄',
    category: 'TERRAIN',
    stepGroup: 4,
    resolveOrder: 21,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'Spreads through touching Rubble tiles (up, down, left, right), turning the whole connected chain DEADLY.'
  },
  DRAGON: {
    id: 'DRAGON',
    name: 'Dragon',
    icon: '🐉',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 22,
    defaultSafe: false,
    safetyType: 'ALWAYS_DEADLY',
    blocksLoS: false,
    rule: 'Turns all 8 surrounding tiles DEADLY.'
  },
  CYCLOPS: {
    id: 'CYCLOPS',
    name: 'Cyclops',
    icon: '👁️',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 23,
    defaultSafe: false,
    safetyType: 'STARTS_DEADLY',
    blocksLoS: false,
    rule: 'If 2+ Cyclopes see each other in the same row or column (stopped by Wall), every tile strictly between them turns DEADLY.'
  },

  // Step 5 · Healing, Unicorn & Heroes (resolveOrder 24 -> 29)
  UNICORN: {
    id: 'UNICORN',
    name: 'Unicorn',
    icon: '🦄',
    category: 'CREATURE',
    stepGroup: 5,
    resolveOrder: 24,
    defaultSafe: true,
    safetyType: 'STARTS_SAFE',
    blocksLoS: false,
    rule: 'Faces a direction and turns any DEADLY tile SAFE up to 3 tiles in that direction (stopped by Wall).'
  },
  KNIGHT: {
    id: 'KNIGHT',
    name: 'Knight',
    icon: '⚔️',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 25,
    defaultSafe: true,
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'Charges down its row and column (stopped by Wall), turning Goblins, Rats, Skeletons, and Slimes SAFE.'
  },
  PALADIN: {
    id: 'PALADIN',
    name: 'Paladin',
    icon: '🛡️',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 26,
    defaultSafe: true,
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'Turns any DEADLY tile SAFE up to 2 tiles up, down, left, and right (stopped by Wall; can’t clear dark Shadow or Spores).'
  },
  BARD: {
    id: 'BARD',
    name: 'Bard',
    icon: '🎵',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 27,
    defaultSafe: true,
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'Turns any DEADLY tile SAFE up to 2 tiles diagonally (stopped by Wall; can’t clear dark Shadow, Spores, or Spore-infected Rubble).'
  },
  DRUID: {
    id: 'DRUID',
    name: 'Druid',
    icon: '🌿',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 28,
    defaultSafe: true,
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'Turns all 4 touching tiles (up, down, left, right) SAFE, including Shadow and Spores.'
  },
  CLERIC: {
    id: 'CLERIC',
    name: 'Cleric',
    icon: '🔮',
    category: 'HERO',
    stepGroup: 5,
    resolveOrder: 29,
    defaultSafe: true,
    safetyType: 'ALWAYS_SAFE',
    blocksLoS: false,
    rule: 'If 3+ of its 8 surrounding tiles are currently deadly monsters, turns all 8 surrounding tiles SAFE.'
  },

  // Step 6 · Final Transformation (resolveOrder 30)
  MIMIC: {
    id: 'MIMIC',
    name: 'Mimic',
    icon: '📦',
    category: 'CREATURE',
    stepGroup: 6,
    resolveOrder: 30,
    defaultSafe: true,
    safetyType: 'COPIES',
    blocksLoS: false,
    rule: 'Resolves last. Becomes the tile directly to its left (or right if on the left edge or next to Entrance) and runs that tile’s rule.'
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
const CY = 'CYCLOPS';
const UNN = 'UNICORN:N';
const UNE = 'UNICORN:E';
const UNS = 'UNICORN:S';
const UNW = 'UNICORN:W';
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
  { name: "Wyrm Crossing", archetype: "Dragon & Cyclops Lairs", tiles: [[RB, SK, WI], [GA, BA, KN], [OR, CY, GH]] },
  { name: "Cyclops Corridor", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, RB, CY], [DU, GA, WO], [MEN, DW, VA]] },
  { name: "Wyrm Edge", archetype: "Dragon & Cyclops Lairs", tiles: [[UNN, GO, RA], [GA, W, SK], [OR, CY, RB]] },
  { name: "One-Eye Overlook", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, RA, TO], [GA, RB, WI], [BA, SL, CY]] },
  { name: "Twin Wyrm Roost", archetype: "Dragon & Cyclops Lairs", tiles: [[RB, OR, RA], [WI, KN, MI], [CY, GO, CY]] },
  { name: "Titan Eye Span", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, WI, GA], [DW, BA, RB], [GO, CY, WO]] },
  { name: "Drake & Eye", archetype: "Dragon & Cyclops Lairs", tiles: [[RB, SK, CY], [CL, UNN, RA], [SL, CY, VA]] },
  { name: "Ember Vault", archetype: "Dragon & Cyclops Lairs", tiles: [[W, RB, WO], [MEN, UNN, GA], [MR, SK, CY]] },
  { name: "Gaze Trench", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, GO, GH], [CL, W, KN], [RB, DW, CY]] },
  { name: "Wyrm & Sentinel", archetype: "Dragon & Cyclops Lairs", tiles: [[RO, BA, PA], [GA, DR, VA], [CY, SH, RB]] },

  // --- 2. Torch & Shadow Catacombs ---
  { name: "Catacomb Torch", archetype: "Torch & Shadow Catacombs", tiles: [[SH, TO, GH], [VA, MN, UNN], [W, MR, MI]] },
  { name: "Lantern Hall", archetype: "Torch & Shadow Catacombs", tiles: [[SH, TO, MI], [UNN, SL, WO], [DW, W, RO]] },
  { name: "Gloom Gallery", archetype: "Torch & Shadow Catacombs", tiles: [[RB, VA, SH], [GA, TO, SL], [OR, W, WI]] },
  { name: "Dusk Vault", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, SL], [SH, GA, MN], [UNN, CY, RA]] },
  { name: "Brazier Crypt", archetype: "Torch & Shadow Catacombs", tiles: [[RB, VA, TO], [WI, SH, MN], [DW, KN, GH]] },
  { name: "Flicker Lane", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, W], [SH, MR, GH], [GO, WO, RO]] },
  { name: "Night Watch", archetype: "Torch & Shadow Catacombs", tiles: [[SH, SK, WI], [VA, TO, GH], [WO, RB, W]] },
  { name: "Deep Torch", archetype: "Torch & Shadow Catacombs", tiles: [[SP, TO, VA], [MN, SH, WO], [W, OR, RB]] },
  { name: "Shadow Alley", archetype: "Torch & Shadow Catacombs", tiles: [[SH, CL, DR], [TO, MI, VA], [GH, RA, RB]] },
  { name: "Ember Nave", archetype: "Torch & Shadow Catacombs", tiles: [[RB, TO, SH], [VA, W, CL], [SK, GH, MR]] },

  // --- 3. Medusa Galleries ---
  { name: "Mirror Parlor", archetype: "Medusa Galleries", tiles: [[MEN, GH, MR], [MN, SK, GO], [OR, W, KN]] },
  { name: "Gorgon Hall", archetype: "Medusa Galleries", tiles: [[DR, MEN, W], [PA, MN, GH], [KN, DW, RA]] },
  { name: "Reflected Gaze", archetype: "Medusa Galleries", tiles: [[WI, KN, BA], [MEN, VA, MR], [RA, GH, RO]] },
  { name: "Serpent Edge", archetype: "Medusa Galleries", tiles: [[MF, CL, W], [MEN, DU, VA], [MF, GH, SH]] },
  { name: "Glass Alcove", archetype: "Medusa Galleries", tiles: [[MR, GH, UNN], [RB, MEN, MR], [SK, OR, W]] },
  { name: "Stone Gallery", archetype: "Medusa Galleries", tiles: [[SK, SH, VA], [WO, RB, W], [MEN, PA, WI]] },
  { name: "Twin Mirrors", archetype: "Medusa Galleries", tiles: [[MR, GH, UNN], [MI, SK, RB], [MEN, DU, DW]] },
  { name: "Petrified Pass", archetype: "Medusa Galleries", tiles: [[OR, RA, MEN], [W, CL, DU], [GH, TO, SH]] },
  { name: "Reflective Ward", archetype: "Medusa Galleries", tiles: [[RB, PA, W], [MEN, GH, SP], [DW, MR, MR]] },
  { name: "Viper Corridor", archetype: "Medusa Galleries", tiles: [[VA, TO, MR], [MN, MEN, GH], [W, RB, RA]] },

  // --- 4. Witch Covens & Rat Warrens ---
  { name: "Coven Corner", archetype: "Witch Covens & Rat Warrens", tiles: [[OR, CY, MR], [RA, UNN, SK], [GA, RB, GH]] },
  { name: "Broom Cellar", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, RA, WO], [KN, SL, RB], [SK, GA, RO]] },
  { name: "Rat Burrow", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, MEE, GO], [CL, MI, SK], [VA, SH, W]] },
  { name: "Hags Crossing", archetype: "Witch Covens & Rat Warrens", tiles: [[RO, CL, DR], [W, MN, SK], [RB, RA, SP]] },
  { name: "Gnawed Sanctum", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, RB, SL], [WI, TO, VA], [DR, W, GH]] },
  { name: "Cauldron Vault", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, TO, SH], [CY, RA, W], [OR, MR, RB]] },
  { name: "Sewer Coven", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, UNN, W], [MN, TO, UNN], [SP, SL, OR]] },
  { name: "Hexed Alley", archetype: "Witch Covens & Rat Warrens", tiles: [[RB, KN, RA], [MEE, W, WI], [RO, UNS, SK]] },
  { name: "Vermin Loft", archetype: "Witch Covens & Rat Warrens", tiles: [[SH, DU, GA], [MI, MN, RA], [W, SK, MEE]] },
  { name: "Three-Line Hex", archetype: "Witch Covens & Rat Warrens", tiles: [[CY, MN, WI], [WO, W, RB], [DW, TO, VA]] },

  // --- 5. Mind Flayer Sanctums ---
  { name: "Brain Sanctum", archetype: "Mind Flayer Sanctums", tiles: [[RB, PA, W], [MF, SL, WI], [DW, RA, DR]] },
  { name: "Psionic Vault", archetype: "Mind Flayer Sanctums", tiles: [[MF, SH, WI], [BA, GA, DU], [UNW, VA, RB]] },
  { name: "Illithid Gate", archetype: "Mind Flayer Sanctums", tiles: [[W, PA, CL], [MN, SK, MF], [OR, GA, RO]] },
  { name: "Neural Crypt", archetype: "Mind Flayer Sanctums", tiles: [[CY, DU, WO], [MF, GO, WI], [RB, RA, DW]] },
  { name: "Mental Storm", archetype: "Mind Flayer Sanctums", tiles: [[W, RB, SH], [MF, MEE, BA], [RO, PA, OR]] },
  { name: "Elder Spire", archetype: "Mind Flayer Sanctums", tiles: [[MF, WI, KN], [KN, GO, SK], [GA, SL, W]] },
  { name: "Mind Trap", archetype: "Mind Flayer Sanctums", tiles: [[W, WI, GO], [MF, UNE, PA], [OR, SL, TO]] },
  { name: "Tentacle Hall", archetype: "Mind Flayer Sanctums", tiles: [[W, RB, WO], [MN, MF, SK], [SL, RA, SH]] },
  { name: "Psychic Arch", archetype: "Mind Flayer Sanctums", tiles: [[RB, W, SL], [MN, GA, MF], [SK, BA, OR]] },
  { name: "Thrall Chamber", archetype: "Mind Flayer Sanctums", tiles: [[MF, RB, CY], [W, MN, SK], [GO, DW, RA]] },

  // --- 6. Minotaur Labyrinths ---
  { name: "Bull Pen", archetype: "Minotaur Labyrinths", tiles: [[W, SK, UNE], [GO, GA, WO], [RA, SP, RB]] },
  { name: "Stone Maze", archetype: "Minotaur Labyrinths", tiles: [[MF, W, SK], [PA, CY, RB], [DW, GO, RO]] },
  { name: "Cornered Beast", archetype: "Minotaur Labyrinths", tiles: [[MF, BA, RB], [GO, GA, WI], [OR, DR, W]] },
  { name: "Twisted Hall", archetype: "Minotaur Labyrinths", tiles: [[W, SK, DU], [UNE, UNE, RB], [SP, SL, SH]] },
  { name: "Horned Guard", archetype: "Minotaur Labyrinths", tiles: [[W, MEE, CY], [MN, WI, RA], [OR, BA, MI]] },
  { name: "Raging Turn", archetype: "Minotaur Labyrinths", tiles: [[MF, W, WI], [WO, GA, MN], [DW, VA, UNE]] },
  { name: "Pillar Ring", archetype: "Minotaur Labyrinths", tiles: [[KN, MN, DR], [W, PA, W], [SK, RA, SL]] },
  { name: "Labyrinth Edge", archetype: "Minotaur Labyrinths", tiles: [[W, GH, MR], [WI, GA, RB], [DW, SH, UNE]] },
  { name: "Broken Maze", archetype: "Minotaur Labyrinths", tiles: [[W, SK, GA], [GO, MN, DU], [TO, SL, OR]] },
  { name: "Dead End Bull", archetype: "Minotaur Labyrinths", tiles: [[GA, WI, W], [PA, GA, PA], [RA, RB, SP]] },

  // --- 7. Orc vs. Dwarf Frontlines ---
  { name: "Tavern Brawl", archetype: "Orc vs. Dwarf Frontlines", tiles: [[GA, DW, OR], [WO, SK, RB], [GO, SH, SP]] },
  { name: "Axe & Club", archetype: "Orc vs. Dwarf Frontlines", tiles: [[UNE, OR, KN], [MR, GA, W], [RB, MR, DW]] },
  { name: "Skirmish Hall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, WI], [MN, W, CL], [VA, RO, GH]] },
  { name: "Edge Rival", archetype: "Orc vs. Dwarf Frontlines", tiles: [[RB, MN, UNE], [W, BA, SK], [GO, SH, CY]] },
  { name: "Twin Brawls", archetype: "Orc vs. Dwarf Frontlines", tiles: [[MR, DW, OR], [MEE, W, TO], [SH, SL, MEE]] },
  { name: "Grudge Alley", archetype: "Orc vs. Dwarf Frontlines", tiles: [[DW, BA, DU], [OR, GO, WI], [RB, W, VA]] },
  { name: "Iron Clash", archetype: "Orc vs. Dwarf Frontlines", tiles: [[W, GA, GO], [MN, DW, OR], [DU, SH, RB]] },
  { name: "Warband Gate", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, CY], [MI, RB, CL], [KN, CY, DU]] },
  { name: "Broken Truce", archetype: "Orc vs. Dwarf Frontlines", tiles: [[MI, GO, DW], [W, MN, BA], [WI, OR, SP]] },
  { name: "Shield Wall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, PA], [MF, W, MR], [DU, RB, VA]] },

  // --- 8. Dire Wolf Hunting Grounds ---
  { name: "Pack Hollow", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, WO, PA], [MI, WI, RB], [GO, BA, SP]] },
  { name: "Lone Howl", archetype: "Dire Wolf Hunting Grounds", tiles: [[GO, SK, W], [SL, RB, MI], [SP, WO, RA]] },
  { name: "Fang Den", archetype: "Dire Wolf Hunting Grounds", tiles: [[GH, SK, GO], [W, DU, PA], [OR, WO, WO]] },
  { name: "Twin Tracks", archetype: "Dire Wolf Hunting Grounds", tiles: [[BA, MN, WI], [W, DW, RB], [GO, WO, WO]] },
  { name: "Prowler Ridge", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, RA], [W, GH, RB], [SL, VA, RO]] },
  { name: "Stalker Lair", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, WO, KN], [W, RB, RA], [RB, SP, MI]] },
  { name: "Alpha Clearing", archetype: "Dire Wolf Hunting Grounds", tiles: [[GA, BA, W], [WO, RB, RA], [WO, SH, MR]] },
  { name: "Howling Brush", archetype: "Dire Wolf Hunting Grounds", tiles: [[GH, CL, MR], [W, RB, CY], [SL, WO, WO]] },
  { name: "Moonlit Pack", archetype: "Dire Wolf Hunting Grounds", tiles: [[GH, VA, TO], [MN, W, WO], [MI, SH, CY]] },
  { name: "Border Wolves", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, SK], [WO, WO, RB], [GO, KN, VA]] },

  // --- 9. Heroes' Bastion ---
  { name: "Holy Cross", archetype: "Heroes' Bastion", tiles: [[KN, PA, GO], [W, RB, SL], [OR, RA, CY]] },
  { name: "Lich Purged", archetype: "Heroes' Bastion", tiles: [[DR, CL, RB], [BA, SL, WO], [GA, VA, W]] },
  { name: "Dawn Bastion", archetype: "Heroes' Bastion", tiles: [[PA, GO, VA], [DU, DR, CL], [UNE, MI, W]] },
  { name: "Bardic Shrine", archetype: "Heroes' Bastion", tiles: [[GH, DR, BA], [SL, SL, MI], [DW, W, RB]] },
  { name: "Sanctified Hall", archetype: "Heroes' Bastion", tiles: [[KN, BA, SL], [DR, CL, TO], [W, SH, GO]] },
  { name: "Druid Grove", archetype: "Heroes' Bastion", tiles: [[GO, DU, DR], [CL, PA, SL], [SH, SP, RB]] },
  { name: "Templar Arch", archetype: "Heroes' Bastion", tiles: [[W, PA, KN], [MR, GH, RB], [RO, GO, CY]] },
  { name: "Mercy Altar", archetype: "Heroes' Bastion", tiles: [[W, CL, DU], [MF, BA, VA], [DW, CY, PA]] },
  { name: "Crossguard", archetype: "Heroes' Bastion", tiles: [[WI, DU, W], [KN, RB, MI], [DR, CL, RO]] },
  { name: "Song & Shield", archetype: "Heroes' Bastion", tiles: [[DR, BA, RB], [CL, W, WI], [DW, KN, PA]] },

  // --- 10. Fungal Hollows & Rogue Den ---
  { name: "Spore Crawl", archetype: "Fungal Hollows & Rogue Den", tiles: [[SP, RB, KN], [MN, W, SL], [SP, TO, GH]] },
  { name: "Myconid Mimic", archetype: "Fungal Hollows & Rogue Den", tiles: [[SP, MI, RB], [GA, GA, SK], [DW, SH, W]] },
  { name: "Torch Crate", archetype: "Fungal Hollows & Rogue Den", tiles: [[MI, TO, SH], [SL, W, RB], [OR, VA, SK]] },
  { name: "Dagger Ford", archetype: "Fungal Hollows & Rogue Den", tiles: [[RB, SL, UNS], [W, KN, RA], [RO, GO, DW]] },
  { name: "Double Mimic", archetype: "Fungal Hollows & Rogue Den", tiles: [[DW, MI, SL], [MN, GA, RB], [SP, W, GA]] },
  { name: "Edge Chest", archetype: "Fungal Hollows & Rogue Den", tiles: [[MI, SK, W], [GA, BA, RB], [OR, SH, RO]] },
  { name: "Fungal Arch", archetype: "Fungal Hollows & Rogue Den", tiles: [[SP, RB, SL], [MN, W, CL], [DW, DU, GH]] },
  { name: "Spore & Mirror", archetype: "Fungal Hollows & Rogue Den", tiles: [[MEE, RB, MR], [SP, MN, MI], [W, OR, GH]] },
  { name: "Trickster Box", archetype: "Fungal Hollows & Rogue Den", tiles: [[W, MI, SP], [SK, MEE, RB], [SL, DU, GO]] },
  { name: "Shadowblade Way", archetype: "Fungal Hollows & Rogue Den", tiles: [[SL, RB, RO], [MN, W, GO], [SK, KN, SL]] },

  // --- 11. Dragon & Cyclops Lairs (Back Sides) ---
  { name: "Broadside Strait", archetype: "Dragon & Cyclops Lairs", tiles: [[SP, RB, MEE], [GA, KN, WI], [DW, CY, GO]] },
  { name: "Cyclops Watch", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, SK, CY], [PA, GA, OR], [SP, RB, DR]] },
  { name: "Cannon Ridge", archetype: "Dragon & Cyclops Lairs", tiles: [[MEE, WI, MI], [DU, GO, RB], [VA, CY, SK]] },
  { name: "Drake Basin", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, MI, SL], [GA, DR, CL], [BA, RB, CY]] },
  { name: "Corsair Bay", archetype: "Dragon & Cyclops Lairs", tiles: [[MEE, MR, RB], [WI, BA, MI], [DR, SL, CY]] },
  { name: "Monocle Arch", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, WI, GA], [OR, KN, RB], [RA, CY, WO]] },
  { name: "Galleon Trench", archetype: "Dragon & Cyclops Lairs", tiles: [[MES, VA, CY], [CL, GH, RB], [SK, CY, DW]] },
  { name: "Sunken Spire", archetype: "Dragon & Cyclops Lairs", tiles: [[W, GH, CY], [MES, GA, SH], [RB, TO, UNS]] },
  { name: "Eye of the Storm", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, SL, RB], [PA, DU, W], [GA, OR, CY]] },
  { name: "Flagship Vault", archetype: "Dragon & Cyclops Lairs", tiles: [[GO, CL, BA], [WO, CY, SK], [CY, SP, RB]] },

  // --- 12. Torch & Shadow Catacombs (Back Sides) ---
  { name: "Cinder Crypt", archetype: "Torch & Shadow Catacombs", tiles: [[OR, MR, RB], [SL, VA, W], [TO, SH, GH]] },
  { name: "Wick Passage", archetype: "Torch & Shadow Catacombs", tiles: [[RO, W, DW], [WO, SL, MN], [VA, TO, SH]] },
  { name: "Nocturne Hall", archetype: "Torch & Shadow Catacombs", tiles: [[SH, VA, RB], [SL, TO, MN], [SK, W, OR]] },
  { name: "Soot Chamber", archetype: "Torch & Shadow Catacombs", tiles: [[RA, CY, GH], [MN, RB, SH], [SL, TO, VA]] },
  { name: "Hearth Vault", archetype: "Torch & Shadow Catacombs", tiles: [[RO, VA, RB], [MN, SH, WI], [GH, PA, DW]] },
  { name: "Tallow Corridor", archetype: "Torch & Shadow Catacombs", tiles: [[W, TO, VA], [GH, MR, UNS], [RO, UNS, GO]] },
  { name: "Dusk Watch", archetype: "Torch & Shadow Catacombs", tiles: [[W, RB, UNS], [GH, TO, VA], [WI, SK, SH]] },
  { name: "Ash Cellar", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, SP], [WO, SH, GO], [RB, SL, W]] },
  { name: "Vesper Alley", archetype: "Torch & Shadow Catacombs", tiles: [[DR, CL, SH], [VA, MI, TO], [RB, RA, GH]] },
  { name: "Flame Sanctum", archetype: "Torch & Shadow Catacombs", tiles: [[SH, UNE, SL], [CL, W, VA], [RB, GH, SK]] },

  // --- 13. Medusa Galleries (Back Sides) ---
  { name: "Silver Salon", archetype: "Medusa Galleries", tiles: [[MR, WI, KN], [GH, SK, W], [MES, UNS, GO]] },
  { name: "Basilisk Wing", archetype: "Medusa Galleries", tiles: [[W, MES, DR], [GH, MN, PA], [RA, GA, KN]] },
  { name: "Looking Glass", archetype: "Medusa Galleries", tiles: [[RO, GH, RA], [MR, VA, MES], [BA, KN, WI]] },
  { name: "Gorgon Alcove", archetype: "Medusa Galleries", tiles: [[W, CL, SH], [VA, DU, MES], [MF, GH, RB]] },
  { name: "Prism Vault", archetype: "Medusa Galleries", tiles: [[SK, GH, MR], [MR, MES, RB], [W, DW, UNS]] },
  { name: "Marble Hall", archetype: "Medusa Galleries", tiles: [[VA, GA, TO], [W, RB, UNS], [WI, PA, MES]] },
  { name: "Mirror Maze", archetype: "Medusa Galleries", tiles: [[MR, SK, MR], [RB, GH, MI], [RA, DU, MES]] },
  { name: "Statue Walk", archetype: "Medusa Galleries", tiles: [[W, MES, DW], [DU, CL, RA], [SH, MI, GH]] },
  { name: "Glinting Ward", archetype: "Medusa Galleries", tiles: [[W, PA, RB], [SP, GH, MES], [MR, UNS, OR]] },
  { name: "Serpent Nave", archetype: "Medusa Galleries", tiles: [[MR, TO, VA], [GH, MES, MN], [RA, RB, W]] },

  // --- 14. Witch Covens & Rat Warrens (Back Sides) ---
  { name: "Hex Hollow", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, CY, DW], [SK, GA, RA], [GH, RB, CL]] },
  { name: "Vermin Cellar", archetype: "Witch Covens & Rat Warrens", tiles: [[WO, RA, GA], [RB, SL, KN], [OR, VA, GO]] },
  { name: "Gnaw Tunnel", archetype: "Witch Covens & Rat Warrens", tiles: [[MEW, GO, RA], [SK, MI, CL], [W, SH, VA]] },
  { name: "Coven Bridge", archetype: "Witch Covens & Rat Warrens", tiles: [[DR, CL, WI], [SK, MN, W], [SP, RA, RB]] },
  { name: "Plague Loft", archetype: "Witch Covens & Rat Warrens", tiles: [[SL, RB, RA], [VA, TO, WI], [GH, W, DR]] },
  { name: "Brew Vault", archetype: "Witch Covens & Rat Warrens", tiles: [[SH, TO, WI], [W, RA, CY], [RB, MR, UNS]] },
  { name: "Sewer Hex", archetype: "Witch Covens & Rat Warrens", tiles: [[W, WI, RA], [UNW, TO, MN], [DW, SL, SP]] },
  { name: "Cackle Alley", archetype: "Witch Covens & Rat Warrens", tiles: [[GH, SL, RO], [UNW, W, MEW], [RA, RB, SP]] },
  { name: "Rat Warren", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, DU, SH], [RA, MN, MI], [MEW, GA, W]] },
  { name: "Cauldron Row", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, MN, CY], [RB, W, WO], [VA, TO, OR]] },

  // --- 15. Mind Flayer Sanctums (Back Sides) ---
  { name: "Cerebral Keep", archetype: "Mind Flayer Sanctums", tiles: [[W, PA, GO], [DR, RB, MF], [DR, RA, GA]] },
  { name: "Psionic Crypt", archetype: "Mind Flayer Sanctums", tiles: [[WI, SH, RB], [DU, GA, BA], [MF, UNW, CL]] },
  { name: "Illithid Arch", archetype: "Mind Flayer Sanctums", tiles: [[CL, PA, W], [MF, SK, MN], [RO, VA, DW]] },
  { name: "Synapse Hall", archetype: "Mind Flayer Sanctums", tiles: [[WO, DU, CY], [WI, GO, MF], [OR, RA, RB]] },
  { name: "Thought Storm", archetype: "Mind Flayer Sanctums", tiles: [[SH, MR, W], [BA, MEW, MF], [DW, PA, RB]] },
  { name: "Elder Vault", archetype: "Mind Flayer Sanctums", tiles: [[W, OR, TO], [SK, GO, MF], [KN, WI, RB]] },
  { name: "Psychic Cell", archetype: "Mind Flayer Sanctums", tiles: [[WI, GO, W], [PA, WO, MF], [TO, SL, DW]] },
  { name: "Tendril Way", archetype: "Mind Flayer Sanctums", tiles: [[SH, KN, SL], [RA, MF, RB], [OR, MN, W]] },
  { name: "Abyssal Mind", archetype: "Mind Flayer Sanctums", tiles: [[DW, BA, WI], [MF, GA, UNW], [RA, W, RB]] },
  { name: "Thrall Gate", archetype: "Mind Flayer Sanctums", tiles: [[MF, RB, CY], [OR, MN, MI], [GO, W, TO]] },

  // --- 16. Minotaur Labyrinths (Back Sides) ---
  { name: "Minotaur Yard", archetype: "Minotaur Labyrinths", tiles: [[RB, SP, RA], [WO, GA, GO], [DW, MN, W]] },
  { name: "Horned Maze", archetype: "Minotaur Labyrinths", tiles: [[W, MN, PA], [RB, CY, SK], [RO, UNW, OR]] },
  { name: "Gargoyle Roost", archetype: "Minotaur Labyrinths", tiles: [[RB, BA, MI], [WI, GA, GO], [W, VA, DW]] },
  { name: "Twisted Keep", archetype: "Minotaur Labyrinths", tiles: [[SH, SL, SP], [RB, OR, WI], [DU, SK, W]] },
  { name: "Bull Corridor", archetype: "Minotaur Labyrinths", tiles: [[CY, MEW, W], [RA, SL, UNW], [TO, BA, DW]] },
  { name: "Labyrinth Turn", archetype: "Minotaur Labyrinths", tiles: [[WI, W, GO], [MN, GA, WO], [SH, VA, OR]] },
  { name: "Stone Pillars", archetype: "Minotaur Labyrinths", tiles: [[W, GA, KN], [W, PA, W], [MN, RA, DW]] },
  { name: "Perch Alley", archetype: "Minotaur Labyrinths", tiles: [[MR, RB, W], [MEW, GA, WI], [VA, SH, OR]] },
  { name: "Cracked Maze", archetype: "Minotaur Labyrinths", tiles: [[GA, SK, W], [DU, MN, GO], [DW, SH, RO]] },
  { name: "Wallbound Bull", archetype: "Minotaur Labyrinths", tiles: [[W, WI, GA], [PA, GA, PA], [SP, RB, RA]] },

  // --- 17. Orc vs. Dwarf Frontlines (Back Sides) ---
  { name: "Rivalry Hall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[MR, MN, DW], [SK, RB, WO], [GH, SH, GO]] },
  { name: "Cleaver Pass", archetype: "Orc vs. Dwarf Frontlines", tiles: [[KN, GH, DW], [W, WI, MR], [OR, MR, RB]] },
  { name: "Clash Room", archetype: "Orc vs. Dwarf Frontlines", tiles: [[WI, UNE, DW], [CL, W, MN], [GH, UNW, RO]] },
  { name: "Border Clash", archetype: "Orc vs. Dwarf Frontlines", tiles: [[CY, SH, GO], [OR, BA, W], [DW, MN, RB]] },
  { name: "Twin Grudges", archetype: "Orc vs. Dwarf Frontlines", tiles: [[MEW, TO, DW], [MR, W, OR], [SH, MEW, MI]] },
  { name: "Feud Lane", archetype: "Orc vs. Dwarf Frontlines", tiles: [[DU, BA, OR], [WI, GO, DW], [VA, W, RB]] },
  { name: "Anvil Gate", archetype: "Orc vs. Dwarf Frontlines", tiles: [[GH, GA, W], [DW, OR, MN], [RB, SH, DU]] },
  { name: "Warband Hall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[CY, OR, DW], [CL, SP, RB], [DU, CY, KN]] },
  { name: "Truce Breaker", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, GH, GO], [BA, MN, W], [SP, DW, WI]] },
  { name: "Rampart Clash", archetype: "Orc vs. Dwarf Frontlines", tiles: [[PA, OR, DW], [MR, W, MF], [VA, RB, DU]] },

  // --- 18. Dire Wolf Hunting Grounds (Back Sides) ---
  { name: "Howl Hollow", archetype: "Dire Wolf Hunting Grounds", tiles: [[PA, WO, WO], [RB, WI, MI], [SK, BA, UNW]] },
  { name: "Timber Den", archetype: "Dire Wolf Hunting Grounds", tiles: [[W, MN, RA], [WO, GH, GA], [RB, MR, SP]] },
  { name: "Wolf Ridge", archetype: "Dire Wolf Hunting Grounds", tiles: [[MR, SK, GH], [PA, DU, W], [WO, WO, DW]] },
  { name: "Snow Tracks", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, WO, GO], [RB, OR, W], [SK, MN, GH]] },
  { name: "Hunt Crest", archetype: "Dire Wolf Hunting Grounds", tiles: [[SP, MN, SL], [RB, GA, W], [WO, VA, UNW]] },
  { name: "Fang Clearing", archetype: "Dire Wolf Hunting Grounds", tiles: [[BA, SP, RB], [RA, RB, W], [KN, WO, WO]] },
  { name: "Pack Border", archetype: "Dire Wolf Hunting Grounds", tiles: [[W, GH, GA], [RA, RB, WO], [GO, SH, WO]] },
  { name: "Bramble Run", archetype: "Dire Wolf Hunting Grounds", tiles: [[W, CL, WO], [CY, RB, WO], [WO, WO, OR]] },
  { name: "Silver Pack", archetype: "Dire Wolf Hunting Grounds", tiles: [[TO, VA, WO], [SL, W, MN], [CY, SH, BA]] },
  { name: "Frost Wolves", archetype: "Dire Wolf Hunting Grounds", tiles: [[SP, SL, WO], [RB, WO, WO], [VA, KN, GO]] },

  // --- 19. Heroes' Bastion (Back Sides) ---
  { name: "Paladin Keep", archetype: "Heroes' Bastion", tiles: [[GO, PA, KN], [SL, RB, W], [CY, RA, DW]] },
  { name: "Vigil Hall", archetype: "Heroes' Bastion", tiles: [[W, VA, OR], [WO, MEW, BA], [RB, CL, DR]] },
  { name: "Sun Bastion", archetype: "Heroes' Bastion", tiles: [[VA, GO, PA], [CL, DR, DU], [W, MI, DW]] },
  { name: "Minstrel Arch", archetype: "Heroes' Bastion", tiles: [[BA, GO, GH], [MI, CL, DU], [RB, W, OR]] },
  { name: "Sacred Nave", archetype: "Heroes' Bastion", tiles: [[SL, BA, KN], [DR, CL, DU], [GO, SH, W]] },
  { name: "Emerald Grove", archetype: "Heroes' Bastion", tiles: [[DR, DU, GO], [RO, PA, CL], [RB, SP, SH]] },
  { name: "Crusader Way", archetype: "Heroes' Bastion", tiles: [[KN, PA, W], [RB, GH, MR], [CY, DW, RO]] },
  { name: "Sanctuary Gate", archetype: "Heroes' Bastion", tiles: [[DU, CL, W], [VA, BA, MF], [PA, CY, OR]] },
  { name: "Shield Cross", archetype: "Heroes' Bastion", tiles: [[W, DU, RB], [MI, WI, KN], [SH, CL, DR]] },
  { name: "Choir & Blade", archetype: "Heroes' Bastion", tiles: [[RB, BA, DR], [WI, W, CL], [PA, KN, OR]] },

  // --- 20. Fungal Hollows & Rogue Den (Back Sides) ---
  { name: "Mycelium Run", archetype: "Fungal Hollows & Rogue Den", tiles: [[RB, SK, RA], [SL, W, MN], [GH, TO, SP]] },
  { name: "Spore Chest", archetype: "Fungal Hollows & Rogue Den", tiles: [[SP, MI, RB], [SK, DU, GA], [W, SH, OR]] },
  { name: "Ember Crate", archetype: "Fungal Hollows & Rogue Den", tiles: [[UNW, TO, MI], [RB, W, SL], [SK, VA, DW]] },
  { name: "Cutthroat Ford", archetype: "Fungal Hollows & Rogue Den", tiles: [[TO, SL, RB], [RA, KN, W], [OR, GO, RO]] },
  { name: "Twin Mimics", archetype: "Fungal Hollows & Rogue Den", tiles: [[SL, MI, OR], [RB, GA, MN], [DW, W, SP]] },
  { name: "Ambush Chest", archetype: "Fungal Hollows & Rogue Den", tiles: [[RO, SH, DR], [RB, BA, GA], [W, SK, MI]] },
  { name: "Cap Grotto", archetype: "Fungal Hollows & Rogue Den", tiles: [[SL, RB, SP], [CL, W, MN], [MEW, DU, OR]] },
  { name: "Gloom & Spores", archetype: "Fungal Hollows & Rogue Den", tiles: [[GH, DW, W], [MI, MN, SP], [MR, RB, MEW]] },
  { name: "Fungal Box", archetype: "Fungal Hollows & Rogue Den", tiles: [[SP, MI, W], [RB, MEW, SK], [GO, DU, SL]] },
  { name: "Dagger Vault", archetype: "Fungal Hollows & Rogue Den", tiles: [[RO, RB, SL], [BA, W, MN], [SL, KN, SK]] }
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
  if (HANDCRAFTED_CARDS.length !== 200) {
    throw new Error(`Expected exactly 200 handcrafted card faces, got ${HANDCRAFTED_CARDS.length}`);
  }

  const cards = HANDCRAFTED_CARDS.map((spec, idx) => ({
    id: `C${String(idx + 1).padStart(3, '0')}`,
    pairId: idx < 100 ? idx + 1 : ((idx - 100 + 50) % 100) + 1,
    side: idx < 100 ? 'A' : 'B',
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
      version: '7.6.0',
      design: 'classic-dnd-pen-and-paper',
      archetypeCount: 10,
      cardSize: 3,
      cardCount: cards.length,
      physicalCardCount: 100,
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
  const rubblePct = ((actual.RUBBLE / (deck.cards.length * 9)) * 100).toFixed(1);
  console.log(
    `Generated ${deck.cards.length} handcrafted D&D card faces (${deck.meta.physicalCardCount} double-sided cards; ${deck.meta.terrainCount} terrain, ${deck.meta.itemCount} relics, ${deck.meta.heroCount} heroes, ${deck.meta.creatureCount} monsters).`
  );
  console.log(`Rubble density: ${actual.RUBBLE}/${deck.cards.length * 9} (${rubblePct}%)`);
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
