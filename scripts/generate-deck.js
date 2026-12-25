#!/usr/bin/env node
/**
 * Handcrafted deck generator for Dead End Deck (v5.1 — Classic D&D Pen-and-Paper Dungeon).
 * - Zero-ambiguity SAFE / DEADLY rule text for all 23 tiles.
 * - Unpaired Orcs & Dwarves across cards (<=35% intra-card paired) so rivalry truly plays across seams.
 * - Sparse Rubble (~6–10%) so nearly every square is a monster, hazard, or relic.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const Engine = require('../engine.js');

const ROOT = path.resolve(__dirname, '..');

// Complete Legend: 4 Terrain + 3 Static Relics + 16 Classic D&D Monsters = 23 entries
const LEGEND = {
  // Step 1 · Base Tiles & Copy (resolveOrder 1 -> 7)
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
    rule: 'IMPASSABLE. Blocks movement, rays, sightlines, crosses, and T-blasts.'
  },
  LAVA: {
    id: 'LAVA',
    name: 'Lava',
    icon: '🌋',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 3,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY.'
  },
  SHADOW: {
    id: 'SHADOW',
    name: 'Shadow',
    icon: '🌑',
    category: 'TERRAIN',
    stepGroup: 1,
    resolveOrder: 4,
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
    resolveOrder: 5,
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
    resolveOrder: 6,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY.'
  },
  MIMIC: {
    id: 'MIMIC',
    name: 'Mimic',
    icon: '📦',
    category: 'CREATURE',
    stepGroup: 1,
    resolveOrder: 7,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'Copies the tile directly to its left (or right if on the left edge) and acts as that tile for all steps below.'
  },

  // Step 2 · Local & Count Rules (resolveOrder 8 -> 13)
  RAT: {
    id: 'RAT',
    name: 'Rat',
    icon: '🐀',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 8,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. If 5+ Rats are on the whole board, all Rats turn DEADLY.'
  },
  WOLF: {
    id: 'WOLF',
    name: 'Dire Wolf',
    icon: '🐺',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 9,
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
    resolveOrder: 10,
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
    resolveOrder: 11,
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
    resolveOrder: 12,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. Turns DEADLY if touching 2+ Walls (up/down/left/right).'
  },
  WITCH: {
    id: 'WITCH',
    name: 'Witch',
    icon: '🧙',
    category: 'CREATURE',
    stepGroup: 2,
    resolveOrder: 13,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'SAFE. If 3+ Witches share the same row or column, all of them turn DEADLY.'
  },

  // Step 3 · Rays & Directional (resolveOrder 14 -> 18)
  TORCH: {
    id: 'TORCH',
    name: 'Torch',
    icon: '🔥',
    category: 'ITEM',
    stepGroup: 3,
    resolveOrder: 14,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Turns Shadows and Vampires in the same row or column SAFE. Torch light is interrupted by Wall.'
  },
  BRIDGE: {
    id: 'BRIDGE',
    name: 'Bridge',
    icon: '🌉',
    category: 'ITEM',
    stepGroup: 3,
    resolveOrder: 15,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Turns Lava in the same row or column SAFE. Interrupted by Wall.'
  },
  MEDUSA: {
    id: 'MEDUSA',
    name: 'Medusa',
    icon: '🐍',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 16,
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
    resolveOrder: 17,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Reflects any Medusa looking into it from any direction (no Wall between), turning that Medusa and her line SAFE.'
  },
  MIND_FLAYER: {
    id: 'MIND_FLAYER',
    name: 'Mind Flayer',
    icon: '🦑',
    category: 'CREATURE',
    stepGroup: 3,
    resolveOrder: 18,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns a T-shape below it DEADLY: 1 tile down, plus 3 across one row below that (blocked if directly below is Wall; ignores Always-SAFE tiles).'
  },

  // Step 4 · Area & Corridor Powers (resolveOrder 19 -> 21)
  DRAGON: {
    id: 'DRAGON',
    name: 'Dragon',
    icon: '🐉',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 19,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. Turns all 8 surrounding tiles (3×3 area) DEADLY (ignores Wall, Lava & Always-SAFE tiles).'
  },
  PIRATE_SHIP: {
    id: 'PIRATE_SHIP',
    name: 'Pirate Ship',
    icon: '⛵',
    category: 'CREATURE',
    stepGroup: 4,
    resolveOrder: 20,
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
    resolveOrder: 21,
    defaultSafe: false,
    blocksLoS: false,
    rule: 'DEADLY. If 2+ Cyclopes see each other in a row or column (stopped by Wall), every monster strictly between them turns SAFE (Cyclops tiles stay DEADLY). Outer pair beats Pirate Ship.'
  },

  // Step 5 · Final Holy Overrides (resolveOrder 22 -> 23)
  PALADIN: {
    id: 'PALADIN',
    name: 'Paladin',
    icon: '🛡️',
    category: 'CREATURE',
    stepGroup: 5,
    resolveOrder: 22,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. Turns deadly monsters and cursed tiles SAFE up to 2 tiles up, down, left, and right (stopped by Wall; ignores Lava & dark Shadow).'
  },
  CLERIC: {
    id: 'CLERIC',
    name: 'Cleric',
    icon: '🔮',
    category: 'CREATURE',
    stepGroup: 5,
    resolveOrder: 23,
    defaultSafe: true,
    blocksLoS: false,
    rule: 'ALWAYS SAFE. If 3+ of their 8 surrounding tiles (3×3) are deadly monsters, turns all 8 surrounding tiles SAFE (ignores Wall & Lava).'
  }
};

// Short aliases for readable 3x3 layouts
const RB = 'RUBBLE';
const W = 'WALL';
const L = 'LAVA';
const SH = 'SHADOW';
const TO = 'TORCH';
const BR = 'BRIDGE';
const MR = 'MIRROR';
const MI = 'MIMIC';
const GO = 'GOBLIN';
const RA = 'RAT';
const WO = 'WOLF';
const OR = 'ORC';
const DW = 'DWARF';
const VA = 'VAMPIRE';
const MN = 'MINOTAUR';
const WI = 'WITCH';
const MEN = 'MEDUSA:N';
const MEE = 'MEDUSA:E';
const MES = 'MEDUSA:S';
const MEW = 'MEDUSA:W';
const MF = 'MIND_FLAYER';
const DR = 'DRAGON';
const PS = 'PIRATE_SHIP';
const CY = 'CYCLOPS';
const PA = 'PALADIN';
const CL = 'CLERIC';

// 100 balanced handcrafted 3x3 D&D room cards (v5.2):
// - Every card is valid as BOTH Start (top-left) AND Exit (bottom-right) card!
// - Zero MIND_FLAYER at (0,1) or (0,2).
// - Tighter puzzle balance: more Walls/Goblins/Lava/Dragons/Cyclopes, less Torch/Paladin/Witch/Rat saturation.
// - Orcs & Dwarves intentionally unpaired on most cards.
const HANDCRAFTED_CARDS = [
  // --- Dragon & Cyclops Lairs ---
  { name: "Wyrm Crossing", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, RB, WI], [MN, GO, WO], [OR, CY, PS]] },
  { name: "Cyclops Corridor", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, PS, CY], [RB, MN, WO], [PS, DW, VA]] },
  { name: "Wyrm Edge", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, PS, WO], [CY, W, RB], [OR, CY, PS]] },
  { name: "One-Eye Overlook", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, RB, TO], [MN, PS, WI], [WO, GO, CY]] },
  { name: "Twin Wyrm Roost", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, OR, PS], [WI, RB, MI], [CY, GO, CY]] },
  { name: "Titan Eye Span", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, WI, MN], [DW, RB, PS], [GO, CY, WO]] },
  { name: "Drake & Eye", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, MN, CY], [CL, WI, PS], [GO, CY, VA]] },
  { name: "Ember Vault", archetype: "Dragon & Cyclops Lairs", tiles: [[W, PS, WO], [MEE, CY, SH], [PS, RB, CY]] },
  { name: "Gaze Trench", archetype: "Dragon & Cyclops Lairs", tiles: [[CY, GO, PS], [CL, GO, W], [PS, DW, CY]] },
  { name: "Wyrm & Sentinel", archetype: "Dragon & Cyclops Lairs", tiles: [[PS, MN, PA], [WO, CY, VA], [CY, SH, PS]] },

  // --- Torch & Shadow Catacombs ---
  { name: "Catacomb Torch", archetype: "Torch & Shadow Catacombs", tiles: [[SH, TO, SH], [VA, MN, WO], [W, MR, OR]] },
  { name: "Lantern Hall", archetype: "Torch & Shadow Catacombs", tiles: [[SH, TO, VA], [MN, GO, WO], [W, L, DW]] },
  { name: "Gloom Gallery", archetype: "Torch & Shadow Catacombs", tiles: [[GO, VA, SH], [MF, TO, SH], [OR, W, WI]] },
  { name: "Dusk Vault", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, RB], [SH, W, MN], [GO, CY, RA]] },
  { name: "Brazier Crypt", archetype: "Torch & Shadow Catacombs", tiles: [[BR, VA, TO], [WI, SH, WO], [DW, RB, GO]] },
  { name: "Flicker Lane", archetype: "Torch & Shadow Catacombs", tiles: [[VA, TO, W], [SH, MR, RB], [GO, WO, L]] },
  { name: "Night Watch", archetype: "Torch & Shadow Catacombs", tiles: [[SH, MN, WI], [VA, TO, SH], [WO, PS, W]] },
  { name: "Deep Torch", archetype: "Torch & Shadow Catacombs", tiles: [[L, TO, VA], [MN, SH, WO], [W, OR, RB]] },
  { name: "Shadow Alley", archetype: "Torch & Shadow Catacombs", tiles: [[SH, CL, TO], [VA, MI, DR], [GO, RA, OR]] },
  { name: "Ember Nave", archetype: "Torch & Shadow Catacombs", tiles: [[RB, TO, SH], [VA, W, CL], [WO, GO, PS]] },

  // --- Medusa Galleries ---
  { name: "Mirror Parlor", archetype: "Medusa Galleries", tiles: [[MES, RB, MR], [MN, WO, WI], [OR, W, GO]] },
  { name: "Gorgon Hall", archetype: "Medusa Galleries", tiles: [[DR, MEN, W], [PA, MN, WO], [GO, DW, RA]] },
  { name: "Reflected Gaze", archetype: "Medusa Galleries", tiles: [[WI, MN, WO], [MEW, VA, MR], [RA, GO, L]] },
  { name: "Serpent Edge", archetype: "Medusa Galleries", tiles: [[MF, CL, W], [MEE, GO, VA], [MF, L, SH]] },
  { name: "Glass Alcove", archetype: "Medusa Galleries", tiles: [[MR, WO, MN], [RB, MES, MR], [GO, OR, W]] },
  { name: "Stone Gallery", archetype: "Medusa Galleries", tiles: [[TO, SH, VA], [WO, RB, W], [MEW, PA, WI]] },
  { name: "Twin Mirrors", archetype: "Medusa Galleries", tiles: [[MR, WI, MR], [MI, WO, PS], [MEW, RB, DW]] },
  { name: "Petrified Pass", archetype: "Medusa Galleries", tiles: [[OR, MEE, RA], [W, CL, BR], [GO, TO, SH]] },
  { name: "Reflective Ward", archetype: "Medusa Galleries", tiles: [[MN, PA, W], [MES, RB, L], [DW, VA, MR]] },
  { name: "Viper Corridor", archetype: "Medusa Galleries", tiles: [[VA, TO, MR], [MN, MEN, W], [WO, PS, RA]] },

  // --- Witch Covens & Rat Warrens ---
  { name: "Coven Corner", archetype: "Witch Covens & Rat Warrens", tiles: [[OR, CY, WI], [RA, CY, WI], [CL, W, SH]] },
  { name: "Broom Cellar", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, RA, WO], [GO, RB, W], [TO, VA, DW]] },
  { name: "Rat Burrow", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, MEN, GO], [CL, MI, RA], [VA, W, SH]] },
  { name: "Hags Crossing", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, CL, DR], [W, MN, WO], [GO, RA, L]] },
  { name: "Gnawed Sanctum", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, BR, MN], [WI, TO, VA], [DR, W, SH]] },
  { name: "Cauldron Vault", archetype: "Witch Covens & Rat Warrens", tiles: [[WI, TO, SH], [CY, RA, W], [OR, MR, PS]] },
  { name: "Sewer Coven", archetype: "Witch Covens & Rat Warrens", tiles: [[RA, WI, W], [MN, WO, RA], [L, VA, OR]] },
  { name: "Hexed Alley", archetype: "Witch Covens & Rat Warrens", tiles: [[MEE, W, BR], [PS, RB, WI], [DW, SH, RA]] },
  { name: "Vermin Loft", archetype: "Witch Covens & Rat Warrens", tiles: [[SH, GO, WI], [MI, MN, RA], [W, OR, MES]] },
  { name: "Three-Line Hex", archetype: "Witch Covens & Rat Warrens", tiles: [[CY, MN, WI], [WO, W, RB], [DW, TO, VA]] },

  // --- Mind Flayer Sanctums ---
  { name: "Brain Sanctum", archetype: "Mind Flayer Sanctums", tiles: [[RB, PA, W], [MF, MN, WI], [DW, RA, DR]] },
  { name: "Psionic Vault", archetype: "Mind Flayer Sanctums", tiles: [[MF, SH, WI], [WO, RB, MN], [CL, VA, GO]] },
  { name: "Illithid Gate", archetype: "Mind Flayer Sanctums", tiles: [[W, PA, CL], [MN, WO, MF], [OR, VA, L]] },
  { name: "Neural Crypt", archetype: "Mind Flayer Sanctums", tiles: [[CY, RB, WO], [MF, GO, WI], [PS, RA, DW]] },
  { name: "Mental Storm", archetype: "Mind Flayer Sanctums", tiles: [[W, VA, SH], [MF, MEN, WO], [RB, PA, OR]] },
  { name: "Elder Spire", archetype: "Mind Flayer Sanctums", tiles: [[MF, WI, MN], [RB, GO, WO], [TO, DW, W]] },
  { name: "Mind Trap", archetype: "Mind Flayer Sanctums", tiles: [[W, GO, WI], [MF, WO, PA], [OR, GO, TO]] },
  { name: "Tentacle Hall", archetype: "Mind Flayer Sanctums", tiles: [[W, PS, WO], [MN, MF, RB], [DW, RA, SH]] },
  { name: "Psychic Arch", archetype: "Mind Flayer Sanctums", tiles: [[RB, W, TO], [MN, GO, MF], [WI, WO, OR]] },
  { name: "Thrall Chamber", archetype: "Mind Flayer Sanctums", tiles: [[MF, RB, CY], [W, MN, PS], [GO, DW, RA]] },

  // --- Minotaur Labyrinths ---
  { name: "Bull Pen", archetype: "Minotaur Labyrinths", tiles: [[W, MN, OR], [GO, RB, WO], [RA, L, SH]] },
  { name: "Stone Maze", archetype: "Minotaur Labyrinths", tiles: [[MF, W, MN], [CY, RB, PA], [DW, GO, L]] },
  { name: "Cornered Beast", archetype: "Minotaur Labyrinths", tiles: [[MF, MN, PS], [GO, MF, WI], [OR, VA, W]] },
  { name: "Twisted Hall", archetype: "Minotaur Labyrinths", tiles: [[W, WO, MN], [WI, DW, RB], [L, VA, SH]] },
  { name: "Horned Guard", archetype: "Minotaur Labyrinths", tiles: [[W, MEW, CY], [MN, WI, RA], [OR, GO, TO]] },
  { name: "Raging Turn", archetype: "Minotaur Labyrinths", tiles: [[MN, W, WI], [WO, RB, MN], [DW, VA, SH]] },
  { name: "Pillar Ring", archetype: "Minotaur Labyrinths", tiles: [[WO, MN, RB], [W, PA, W], [OR, RA, GO]] },
  { name: "Labyrinth Edge", archetype: "Minotaur Labyrinths", tiles: [[W, RB, PS], [WI, WO, MN], [DW, SH, VA]] },
  { name: "Broken Maze", archetype: "Minotaur Labyrinths", tiles: [[W, WO, MN], [GO, MN, RB], [TO, SH, OR]] },
  { name: "Dead End Bull", archetype: "Minotaur Labyrinths", tiles: [[MN, WI, W], [PS, PS, PA], [RA, DW, L]] },

  // --- Orc vs. Dwarf Frontlines ---
  { name: "Tavern Brawl", archetype: "Orc vs. Dwarf Frontlines", tiles: [[MN, DW, OR], [WO, W, RB], [GO, SH, OR]] },
  { name: "Axe & Club", archetype: "Orc vs. Dwarf Frontlines", tiles: [[DW, OR, WO], [MR, WI, W], [PS, MR, DW]] },
  { name: "Skirmish Hall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, WI], [MN, W, CL], [L, VA, DW]] },
  { name: "Edge Rival", archetype: "Orc vs. Dwarf Frontlines", tiles: [[PS, MN, OR], [W, RB, DW], [GO, SH, CY]] },
  { name: "Twin Brawls", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, OR], [MEE, W, TO], [SH, DW, MES]] },
  { name: "Grudge Alley", archetype: "Orc vs. Dwarf Frontlines", tiles: [[DW, MN, WO], [OR, GO, WI], [RB, W, VA]] },
  { name: "Iron Clash", archetype: "Orc vs. Dwarf Frontlines", tiles: [[W, WO, DW], [MN, DW, OR], [GO, SH, RB]] },
  { name: "Warband Gate", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, CY], [PS, CY, CL], [PS, CY, GO]] },
  { name: "Broken Truce", archetype: "Orc vs. Dwarf Frontlines", tiles: [[GO, OR, DW], [W, MN, WO], [WI, OR, L]] },
  { name: "Shield Wall", archetype: "Orc vs. Dwarf Frontlines", tiles: [[OR, DW, PA], [MF, W, MR], [GO, SH, VA]] },

  // --- Dire Wolf Hunting Grounds ---
  { name: "Pack Hollow", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, W, PA], [MI, WI, RB], [OR, WO, GO]] },
  { name: "Lone Howl", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, W], [DW, RB, WO], [L, SH, VA]] },
  { name: "Fang Den", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, WO], [W, RB, PA], [OR, SH, GO]] },
  { name: "Twin Tracks", archetype: "Dire Wolf Hunting Grounds", tiles: [[GO, MN, WI], [W, DW, BR], [GO, SH, WO]] },
  { name: "Prowler Ridge", archetype: "Dire Wolf Hunting Grounds", tiles: [[WI, MN, WO], [W, PS, RB], [OR, VA, GO]] },
  { name: "Stalker Lair", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, RB, MN], [W, BR, DW], [RA, L, VA]] },
  { name: "Alpha Clearing", archetype: "Dire Wolf Hunting Grounds", tiles: [[MN, WO, W], [OR, RB, PS], [GO, SH, WO]] },
  { name: "Howling Brush", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, CL, GO], [W, GO, CY], [DW, VA, L]] },
  { name: "Moonlit Pack", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, VA, TO], [MN, W, WO], [OR, SH, CY]] },
  { name: "Border Wolves", archetype: "Dire Wolf Hunting Grounds", tiles: [[WO, MN, DW], [W, RB, WO], [GO, SH, VA]] },

  // --- Paladin & Cleric Bastions ---
  { name: "Holy Cross", archetype: "Paladin & Cleric Bastions", tiles: [[GO, PA, GO], [W, RB, WO], [OR, RA, CY]] },
  { name: "Lich Purged", archetype: "Paladin & Cleric Bastions", tiles: [[DR, CL, GO], [MN, RB, WO], [DW, VA, W]] },
  { name: "Dawn Bastion", archetype: "Paladin & Cleric Bastions", tiles: [[PA, GO, VA], [BR, DR, CL], [OR, MI, W]] },
  { name: "Seer Shrine", archetype: "Paladin & Cleric Bastions", tiles: [[GO, CL, VA], [DR, CL, MI], [DW, W, PS]] },
  { name: "Sanctified Hall", archetype: "Paladin & Cleric Bastions", tiles: [[RB, MN, WO], [DR, CL, TO], [W, SH, GO]] },
  { name: "Pacified Crypt", archetype: "Paladin & Cleric Bastions", tiles: [[GO, W, DR], [CL, GO, PS], [DW, VA, MN]] },
  { name: "Templar Arch", archetype: "Paladin & Cleric Bastions", tiles: [[W, PA, GO], [MR, PS, RB], [OR, L, CY]] },
  { name: "Mercy Altar", archetype: "Paladin & Cleric Bastions", tiles: [[W, CL, GO], [MF, MN, VA], [DW, CY, PA]] },
  { name: "Crossguard", archetype: "Paladin & Cleric Bastions", tiles: [[RB, OR, W], [GO, WI, MI], [DR, CL, SH]] },
  { name: "Cleric Watch", archetype: "Paladin & Cleric Bastions", tiles: [[DR, GO, GO], [CL, W, WI], [DW, SH, PA]] },

  // --- Mimic Vaults & Lava Bridges ---
  { name: "Lava Span", archetype: "Mimic Vaults & Lava Bridges", tiles: [[L, BR, L], [MN, WO, W], [OR, RB, GO]] },
  { name: "Bridge Mimic", archetype: "Mimic Vaults & Lava Bridges", tiles: [[BR, MI, L], [MN, RB, WO], [DW, SH, W]] },
  { name: "Torch Crate", archetype: "Mimic Vaults & Lava Bridges", tiles: [[MI, TO, SH], [PS, W, WO], [OR, VA, RB]] },
  { name: "Magma Ford", archetype: "Mimic Vaults & Lava Bridges", tiles: [[L, BR, PS], [W, WO, RA], [DW, GO, VA]] },
  { name: "Double Mimic", archetype: "Mimic Vaults & Lava Bridges", tiles: [[DW, MI, OR], [MN, RB, WO], [W, BR, L]] },
  { name: "Edge Chest", archetype: "Mimic Vaults & Lava Bridges", tiles: [[MI, GO, W], [MN, WO, RB], [OR, SH, BR]] },
  { name: "Caldera Arch", archetype: "Mimic Vaults & Lava Bridges", tiles: [[L, BR, PS], [MN, W, CL], [DW, VA, RB]] },
  { name: "Lava & Mirror", archetype: "Mimic Vaults & Lava Bridges", tiles: [[MEN, L, MR], [BR, MN, MI], [W, OR, RB]] },
  { name: "Trickster Box", archetype: "Mimic Vaults & Lava Bridges", tiles: [[W, MI, L], [MN, MEW, BR], [DW, SH, GO]] },
  { name: "Molten Causeway", archetype: "Mimic Vaults & Lava Bridges", tiles: [[WO, BR, L], [MN, W, RB], [OR, RA, PS]] }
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

// Validate that a card can safely serve as BOTH Start (top-left) AND Exit (bottom-right) card:
// 1. MIND_FLAYER must never sit at (0,1) or (0,2) (its T-blast reaches Exit (2,2)).
// 2. As top-left card of a 2x2 RUBBLE grid, (0,0) can walk inside 0..2x0..2 to right/bottom edge.
// 3. As bottom-right card of a 2x2 RUBBLE grid, top/left edge can walk inside 3..5x3..5 to (5,5).
function validateStartAndExitCard(card) {
  const errors = [];
  if (Engine.parseTileSpec(card.tiles[0][1]).type === 'MIND_FLAYER' || Engine.parseTileSpec(card.tiles[0][2]).type === 'MIND_FLAYER') {
    errors.push('MIND_FLAYER at (0,1) or (0,2) reaches bottom-right exit zone');
  }

  const rubbleCard = { id: 'RB', name: 'Rubble', tiles: [[RB, RB, RB], [RB, RB, RB], [RB, RB, RB]] };
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Start-card check (top-left 3x3)
  const startRes = Engine.resolveBoard([card, rubbleCard, rubbleCard, rubbleCard], 2, LEGEND);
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
  const exitRes = Engine.resolveBoard([rubbleCard, rubbleCard, rubbleCard, card], 2, LEGEND);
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
  if (!canReachExit) errors.push('cannot reach (2,2) from top/left edge when placed as Exit');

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
  const creatureCount = Object.values(LEGEND).filter((e) => e.category === 'CREATURE').length;

  return {
    meta: {
      title: 'Dead End Deck',
      version: '6.0.0',
      design: 'classic-dnd-pen-and-paper',
      archetypeCount: 10,
      cardSize: 3,
      cardCount: cards.length,
      terrainCount,
      itemCount,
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
  const rubblePct = ((actual.RUBBLE / 900) * 100).toFixed(1);
  console.log(
    `Generated ${deck.cards.length} handcrafted D&D cards (${deck.meta.terrainCount} terrain, ${deck.meta.itemCount} relics, ${deck.meta.creatureCount} monsters).`
  );
  console.log(`Rubble density: ${actual.RUBBLE}/900 (${rubblePct}%)`);
  console.log(
    `Intra-card pairing: Orcs paired=${od.pairedOrc}/${od.totalOrc} (${((od.pairedOrc / od.totalOrc) * 100).toFixed(1)}%) | Dwarves paired=${od.pairedDwarf}/${od.totalDwarf} (${((od.pairedDwarf / od.totalDwarf) * 100).toFixed(1)}%)`
  );
  console.log(`Distribution: ${Object.keys(LEGEND).map((id) => `${id}:${actual[id]}`).join('  ')}`);
  console.log(`Wrote ${jsonPath}`);
  console.log(`Wrote ${jsPath}`);
}

if (require.main === module) {
  main();
}

module.exports = { buildDeck, validateStartAndExitCard, computeOrcDwarfPairingStats, LEGEND, HANDCRAFTED_CARDS };
