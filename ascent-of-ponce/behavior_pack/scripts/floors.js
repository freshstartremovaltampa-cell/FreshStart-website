// The tower floors in the game. Each floor is a floating island built chunk by
// chunk around players from its generator module (floorN_gen.js). This file
// handles every floor: building, quest givers, travel, Stair Gates, fog,
// spawning each floor's mobs, keeping Minecraft mobs off, and fall rescue.

import { world, system, BlockPermutation, BlockTypes, BlockVolume, GameMode } from "@minecraft/server";
import * as F1 from "./floor1_gen.js";
import * as F2 from "./floor2_gen.js";
import * as F3 from "./floor3_gen.js";
import * as F4 from "./floor4_gen.js";
import * as F5 from "./floor5_gen.js";
import * as F6 from "./floor6_gen.js";
import * as F7 from "./floor7_gen.js";
import * as F8 from "./floor8_gen.js";
import { directionText } from "./floor1_gen.js";
import { NPCS } from "./quests_data.js";
import { getData, markDirty } from "./data.js";

const DIM = "overworld";
const BUILD_RADIUS = 4; // chunks around each nearby player
const OPS_PER_TICK = 700;
const IGNORED_MODES = [GameMode?.Spectator ?? GameMode?.spectator].filter(Boolean);
const FOG_ID = "ponce_floor";

// [mob, weight, habitat, herd size]
// habitat: "land" (dry ground), "water" (in shallow water), "any" (either), "air" (hovers above)
export const FLOORS = [
  {
    gen: F1, fog: undefined,
    spawn: {
      day: [["ponce:meadow_jelly", 30, "land"], ["ponce:thornback_hare", 20, "land"], ["ponce:tusk_boar", 20, "land"],
        ["ponce:field_wasp", 15, "air"], ["ponce:burrow_mole", 10, "land"], ["ponce:moss_golemite", 5, "land"]],
      night: [["ponce:meadow_jelly", 30, "land"], ["ponce:thornback_hare", 8, "land"], ["ponce:tusk_boar", 20, "land"],
        ["ponce:burrow_mole", 18, "land"], ["ponce:moss_golemite", 14, "land"]],
    },
  },
  {
    gen: F2, fog: "ponce:marsh_fog",
    spawn: {
      day: [["ponce:bog_frog", 35, "any"], ["ponce:marsh_gator", 20, "any"], ["ponce:mire_shambler", 15, "land"], ["ponce:will_o_wisp", 5, "air"]],
      night: [["ponce:bog_frog", 20, "any"], ["ponce:marsh_gator", 20, "any"], ["ponce:mire_shambler", 30, "land"], ["ponce:will_o_wisp", 30, "air"]],
    },
  },
  {
    gen: F3, fog: undefined,
    spawn: {
      day: [["ponce:highland_bull", 30, "land", 3], ["ponce:rock_lizard", 20, "land"], ["ponce:wind_sprite", 15, "air"], ["ponce:crag_hawk", 20, "air"]],
      night: [["ponce:highland_bull", 15, "land", 2], ["ponce:rock_lizard", 30, "land"], ["ponce:wind_sprite", 30, "air"], ["ponce:crag_hawk", 5, "air"]],
    },
  },
  {
    gen: F4, fog: undefined,
    spawn: {
      day: [["ponce:frost_wolf", 35, "land", 3], ["ponce:glacier_beetle", 25, "land"], ["ponce:rime_troll", 15, "land"], ["ponce:ice_wraith", 5, "air"]],
      night: [["ponce:frost_wolf", 30, "land", 3], ["ponce:glacier_beetle", 15, "land"], ["ponce:rime_troll", 20, "land"], ["ponce:ice_wraith", 30, "air"]],
    },
  },
  {
    gen: F5, fog: undefined,
    spawn: {
      day: [["ponce:kamaitachi", 30, "land", 2], ["ponce:tanuki", 30, "land"], ["ponce:kasa_obake", 15, "land"]],
      night: [["ponce:kamaitachi", 25, "land", 2], ["ponce:tanuki", 15, "land"], ["ponce:chochin_obake", 30, "air"]],
      // Inside the palace: only on the maze stories (never the entrance hall or the yokai halls)
      inside: [["ponce:kasa_obake", 35], ["ponce:chochin_obake", 30], ["ponce:kamaitachi", 35]],
    },
  },
  {
    gen: F6, fog: undefined, // Hearthvale: an intermission floor and home base, no creatures at all
    spawn: { day: [], night: [] },
  },
  {
    gen: F7, fog: undefined,
    spawn: {
      day: [["ponce:dust_jackal", 30, "land", 3], ["ponce:sand_viper", 30, "land"], ["ponce:mesa_tortoise", 15, "land"], ["ponce:carrion_vulture", 20, "air"]],
      night: [["ponce:dust_jackal", 40, "land", 3], ["ponce:sand_viper", 25, "land"], ["ponce:mesa_tortoise", 10, "land"], ["ponce:carrion_vulture", 10, "air"]],
    },
  },
  {
    gen: F8, fog: undefined,
    spawn: {
      day: [["ponce:lake_eel", 35, "water"], ["ponce:kelpie", 25, "any"], ["ponce:nixie", 15, "air"], ["ponce:drowned_knight", 15, "land"]],
      night: [["ponce:lake_eel", 30, "water"], ["ponce:kelpie", 20, "any"], ["ponce:nixie", 25, "air"], ["ponce:drowned_knight", 25, "land"]],
      // In the Drowned Halls under the dungeon isle (never the Serpent's Grotto)
      inside: [["ponce:drowned_knight", 80], ["ponce:nixie", 20]],
    },
  },
];
export const floorById = (id) => FLOORS[id - 1];
export const SPAWN = { cap: 8, range: 40, minDist: 16, maxDist: 32, everyTicks: 40 };

/** The floor a location is on, if any. */
export function floorAt(loc) {
  return FLOORS.find((f) => f.gen.isOnFloor(loc));
}

function nearFloor(f, loc) {
  return Math.hypot(loc.x - f.gen.FLOOR.center.x, loc.z - f.gen.FLOOR.center.z) <= f.gen.FLOOR.radius + 96;
}

// ---------- Block ids ----------

// Symbolic block names from the generators -> candidate ids (first valid one wins)
const BLOCKS = {
  air: ["minecraft:air"], stone: ["minecraft:stone"], dirt: ["minecraft:dirt"],
  grass: ["minecraft:grass_block", "minecraft:grass"], coarse: ["minecraft:coarse_dirt", "minecraft:dirt"],
  path: ["minecraft:grass_path", "minecraft:dirt_path", "minecraft:coarse_dirt"],
  cobble: ["minecraft:cobblestone"], mossy: ["minecraft:mossy_cobblestone", "minecraft:cobblestone"],
  bricks: ["minecraft:stone_bricks", "minecraft:stonebrick"], chiseled: ["minecraft:chiseled_stone_bricks", "minecraft:stone_bricks"],
  mossy_bricks: ["minecraft:mossy_stone_bricks", "minecraft:stone_bricks"],
  water: ["minecraft:water"],
  oak_log: ["minecraft:oak_log", "minecraft:log"], birch_log: ["minecraft:birch_log", "minecraft:log"], spruce_log: ["minecraft:spruce_log", "minecraft:log"],
  oak_leaves: ["minecraft:oak_leaves", "minecraft:leaves"], birch_leaves: ["minecraft:birch_leaves", "minecraft:leaves"],
  spruce_leaves: ["minecraft:spruce_leaves", "minecraft:leaves"],
  mangrove_log: ["minecraft:mangrove_log", "minecraft:oak_log"], mangrove_leaves: ["minecraft:mangrove_leaves", "minecraft:oak_leaves"],
  mangrove_roots: ["minecraft:mangrove_roots", "minecraft:oak_fence"], mangrove_planks: ["minecraft:mangrove_planks", "minecraft:spruce_planks"],
  oak_planks: ["minecraft:oak_planks", "minecraft:planks"], spruce_planks: ["minecraft:spruce_planks", "minecraft:planks"],
  birch_planks: ["minecraft:birch_planks", "minecraft:planks"],
  mud: ["minecraft:mud", "minecraft:dirt"], packed_mud: ["minecraft:packed_mud", "minecraft:coarse_dirt"],
  moss: ["minecraft:moss_block", "minecraft:grass_block"], moss_carpet: ["minecraft:moss_carpet", "minecraft:short_grass"],
  glass: ["minecraft:glass_pane"], fence: ["minecraft:oak_fence", "minecraft:fence"], lantern: ["minecraft:lantern", "minecraft:torch"],
  bookshelf: ["minecraft:bookshelf"], furnace: ["minecraft:furnace"], anvil: ["minecraft:anvil"], chest: ["minecraft:chest"],
  barrel: ["minecraft:barrel"], campfire: ["minecraft:campfire"], hay: ["minecraft:hay_block"],
  red_wool: ["minecraft:red_wool", "minecraft:wool"], blue_wool: ["minecraft:blue_wool", "minecraft:wool"],
  yellow_wool: ["minecraft:yellow_wool", "minecraft:wool"],
  short_grass: ["minecraft:short_grass", "minecraft:tallgrass"], fern: ["minecraft:fern", "minecraft:tallgrass"],
  poppy: ["minecraft:poppy", "minecraft:red_flower"], dandelion: ["minecraft:dandelion", "minecraft:yellow_flower"],
  cornflower: ["minecraft:cornflower", "minecraft:red_flower"], oxeye_daisy: ["minecraft:oxeye_daisy", "minecraft:red_flower"],
  azure_bluet: ["minecraft:azure_bluet", "minecraft:red_flower"], blue_orchid: ["minecraft:blue_orchid", "minecraft:red_flower"],
  lily: ["minecraft:waterlily", "minecraft:lily_pad"], reeds: ["minecraft:reeds", "minecraft:sugar_cane"],
  forge: ["ponce:smithing_forge"], pot: ["ponce:cooking_pot"], stair_gate: ["ponce:stair_gate"],
  ember_copper_node: ["ponce:ember_copper_node"], ironheart_node: ["ponce:ironheart_node"], glimmer_silver_node: ["ponce:glimmer_silver_node"],
  stormsteel_node: ["ponce:stormsteel_node"],
  snow: ["minecraft:snow"], snow_layer: ["minecraft:snow_layer"], ice: ["minecraft:ice"], packed_ice: ["minecraft:packed_ice"],
  // Floor 5: the palace and its gardens
  dark_oak_planks: ["minecraft:dark_oak_planks", "minecraft:planks"], dark_oak_log: ["minecraft:dark_oak_log", "minecraft:log2", "minecraft:oak_log"],
  dark_oak_fence: ["minecraft:dark_oak_fence", "minecraft:oak_fence", "minecraft:fence"],
  white_concrete: ["minecraft:white_concrete", "minecraft:white_wool", "minecraft:wool"], red_concrete: ["minecraft:red_concrete", "minecraft:red_wool", "minecraft:wool"],
  calcite: ["minecraft:calcite", "minecraft:quartz_block"], gold_block: ["minecraft:gold_block"],
  polished_andesite: ["minecraft:polished_andesite", "minecraft:stone"], andesite: ["minecraft:andesite", "minecraft:stone"],
  andesite_slab: ["minecraft:andesite_slab", "minecraft:polished_andesite_slab", "minecraft:polished_andesite"],
  brick_slab: ["minecraft:stone_brick_slab", "minecraft:stone_bricks"],
  deepslate_tiles: ["minecraft:deepslate_tiles", "minecraft:stone_bricks"], deepslate_tile_slab: ["minecraft:deepslate_tile_slab", "minecraft:deepslate_tiles"],
  polished_blackstone: ["minecraft:polished_blackstone", "minecraft:obsidian"], froglight: ["minecraft:ochre_froglight", "minecraft:glowstone"],
  soul_lantern: ["minecraft:soul_lantern", "minecraft:lantern"], gravel: ["minecraft:gravel"], bamboo: ["minecraft:bamboo"],
  cherry_log: ["minecraft:cherry_log", "minecraft:oak_log"], cherry_leaves: ["minecraft:cherry_leaves", "minecraft:oak_leaves"],
  pink_petals: ["minecraft:pink_petals", "minecraft:poppy", "minecraft:red_flower"],
  tamahagane_node: ["ponce:tamahagane_node"], infusion_table: ["ponce:infusion_table"],
  // Floor 6: the kingdom, its farms and its homes ({ id, states } entries carry block states)
  oak_fence: ["minecraft:oak_fence", "minecraft:fence"], red_carpet: ["minecraft:red_carpet", "minecraft:carpet"],
  crafting_table: ["minecraft:crafting_table"], rail: ["minecraft:rail"],
  oak_pressure_plate: ["minecraft:oak_pressure_plate", "minecraft:wooden_pressure_plate"],
  farmland: [{ id: "minecraft:farmland", states: { moisturized_amount: 7 } }, "minecraft:farmland"],
  ladder_east: [{ id: "minecraft:ladder", states: { facing_direction: 5 } }, "minecraft:ladder"],
  // Floor 7: the badlands
  red_sand: ["minecraft:red_sand", { id: "minecraft:sand", states: { sand_type: "red" } }, "minecraft:sand"], sand: ["minecraft:sand"],
  sandstone: ["minecraft:sandstone"], smooth_sandstone: ["minecraft:smooth_sandstone", "minecraft:sandstone"],
  cut_sandstone: ["minecraft:cut_sandstone", "minecraft:sandstone"], chiseled_sandstone: ["minecraft:chiseled_sandstone", "minecraft:sandstone"],
  terracotta: ["minecraft:hardened_clay"], cactus: ["minecraft:cactus"], dead_bush: ["minecraft:deadbush", "minecraft:dead_bush"],
  bone_block: ["minecraft:bone_block"], jungle_log: ["minecraft:jungle_log", "minecraft:oak_log"],
  jungle_leaves: ["minecraft:jungle_leaves", "minecraft:oak_leaves"], acacia_log: ["minecraft:acacia_log", "minecraft:oak_log"],
  acacia_planks: ["minecraft:acacia_planks", "minecraft:oak_planks"], acacia_fence: ["minecraft:acacia_fence", "minecraft:oak_fence"],
  orange_wool: ["minecraft:orange_wool", "minecraft:wool"],
  // Floor 8: the white castle and the drowned dungeon
  quartz_block: ["minecraft:quartz_block"], quartz_bricks: ["minecraft:quartz_bricks", "minecraft:quartz_block"],
  blue_concrete: ["minecraft:blue_concrete", "minecraft:blue_wool", "minecraft:wool"],
  light_blue_concrete: ["minecraft:light_blue_concrete", "minecraft:light_blue_wool", "minecraft:wool"],
  sea_lantern: ["minecraft:sea_lantern", "minecraft:glowstone"], prismarine: ["minecraft:prismarine"],
  prismarine_bricks: ["minecraft:prismarine_bricks", { id: "minecraft:prismarine", states: { prismarine_block_type: "bricks" } }, "minecraft:prismarine"],
  dark_prismarine: ["minecraft:dark_prismarine", { id: "minecraft:prismarine", states: { prismarine_block_type: "dark" } }, "minecraft:prismarine"],
  cobweb: ["minecraft:web", "minecraft:cobweb"],
};
for (const c of ["orange", "red", "yellow", "white", "brown", "light_gray"])
  BLOCKS[`${c}_terracotta`] = [`minecraft:${c}_terracotta`, "minecraft:hardened_clay"];
for (const [d, dir] of [["s", 0], ["w", 1], ["n", 2], ["e", 3]]) {
  BLOCKS[`bed_head_${d}`] = [{ id: "minecraft:bed", states: { direction: dir, head_piece_bit: true } }];
  BLOCKS[`bed_foot_${d}`] = [{ id: "minecraft:bed", states: { direction: dir, head_piece_bit: false } }];
}
for (const [crop, id] of [["wheat", "minecraft:wheat"], ["carrots", "minecraft:carrots"], ["potatoes", "minecraft:potatoes"], ["beetroot", "minecraft:beetroot"]])
  for (let g = 0; g <= 7; g++) BLOCKS[`${crop}_${g}`] = [{ id, states: { growth: g } }, id];
const LEAVES = new Set(["oak_leaves", "birch_leaves", "spruce_leaves", "mangrove_leaves", "cherry_leaves", "jungle_leaves"]);
const resolved = new Map();

/** Block permutation for a symbolic name. Leaves are made persistent so they never decay. */
export function blockFor(key) {
  if (resolved.has(key)) return resolved.get(key);
  let perm;
  for (const entry of BLOCKS[key] ?? []) {
    try {
      const id = typeof entry === "string" ? entry : entry.id;
      if (!BlockTypes.get(id)) continue;
      if (typeof entry !== "string") perm = BlockPermutation.resolve(id, entry.states);
      else if (LEAVES.has(key)) {
        try { perm = BlockPermutation.resolve(id, { persistent_bit: true }); } catch { perm = BlockPermutation.resolve(id); }
      } else perm = BlockPermutation.resolve(id);
      break;
    } catch { /* try the next candidate */ }
  }
  if (!perm) console.warn(`[Ponce] floors: no valid block for "${key}"`);
  resolved.set(key, perm);
  return perm;
}

// ---------- Built chunks (saved in the world, one string per floor) ----------

const built = new Map(); // floor id -> array of "0"/"1"

function dims(f) {
  const b = f.gen.CHUNK_BOUNDS;
  return { b, w: b.max.x - b.min.x + 1, h: b.max.z - b.min.z + 1 };
}

function loadBuilt(f) {
  const id = f.gen.FLOOR.id;
  if (built.has(id)) return built.get(id);
  const { w, h } = dims(f);
  const raw = world.getDynamicProperty(`ponce:floor${id}_chunks`);
  const arr = typeof raw === "string" && raw.length === w * h ? raw.split("") : new Array(w * h).fill("0");
  built.set(id, arr);
  return arr;
}

const index = (f, cx, cz) => { const { b, w } = dims(f); return (cz - b.min.z) * w + (cx - b.min.x); };
const inBounds = (f, cx, cz) => { const { b } = dims(f); return cx >= b.min.x && cx <= b.max.x && cz >= b.min.z && cz <= b.max.z; };

export function isChunkBuilt(floorId, cx, cz) {
  const f = floorById(floorId);
  return inBounds(f, cx, cz) && loadBuilt(f)[index(f, cx, cz)] === "1";
}

function markBuilt(f, cx, cz) {
  const arr = loadBuilt(f);
  arr[index(f, cx, cz)] = "1";
  world.setDynamicProperty(`ponce:floor${f.gen.FLOOR.id}_chunks`, arr.join(""));
}

// ---------- Building ----------

let job; // { f, cx, cz, ops, i }

function runOp(dim, op) {
  const perm = blockFor(op[1]);
  if (!perm) return true;
  if (op[0] === "f") {
    const [, , x, y1, y2, z] = op;
    if (y2 < y1) return true;
    try {
      dim.fillBlocks(new BlockVolume({ x, y: y1, z }, { x, y: y2, z }), perm);
      return true;
    } catch {
      for (let y = y1; y <= y2; y++) {
        const b = dim.getBlock({ x, y, z });
        if (!b) return false;
        b.setPermutation(perm);
      }
      return true;
    }
  }
  const b = dim.getBlock({ x: op[2], y: op[3], z: op[4] });
  if (!b) return false; // chunk unloaded
  b.setPermutation(perm);
  return true;
}

function nextChunk() {
  const dim = world.getDimension(DIM);
  const wanted = [];
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== dim.id) continue;
    for (const f of FLOORS) {
      if (!nearFloor(f, p.location)) continue;
      const pcx = Math.floor(p.location.x) >> 4, pcz = Math.floor(p.location.z) >> 4;
      for (let cx = pcx - BUILD_RADIUS; cx <= pcx + BUILD_RADIUS; cx++)
        for (let cz = pcz - BUILD_RADIUS; cz <= pcz + BUILD_RADIUS; cz++) {
          if (!inBounds(f, cx, cz) || isChunkBuilt(f.gen.FLOOR.id, cx, cz) || !f.gen.chunkHasIsland(cx, cz)) continue;
          wanted.push([f, cx, cz, (cx - pcx) ** 2 + (cz - pcz) ** 2]);
        }
    }
  }
  wanted.sort((a, b) => a[3] - b[3]);
  for (const [f, cx, cz] of wanted) {
    if (!dim.getBlock({ x: cx * 16, y: f.gen.FLOOR.base, z: cz * 16 })) continue; // not loaded yet
    return { f, cx, cz, ops: f.gen.chunkOps(cx, cz), i: 0 };
  }
  return undefined;
}

function buildTick() {
  job ??= nextChunk();
  if (!job) return;
  const dim = world.getDimension(DIM);
  const end = Math.min(job.ops.length, job.i + OPS_PER_TICK);
  for (; job.i < end; job.i++) {
    if (!runOp(dim, job.ops[job.i])) { job = undefined; return; } // unloaded mid-build: retry later
  }
  if (job.i >= job.ops.length) {
    markBuilt(job.f, job.cx, job.cz);
    placeNpcs(job.f, job.cx, job.cz);
    job = undefined;
  }
}

// ---------- Quest givers live in each floor's town ----------

function placeNpcs(f, cx, cz) {
  const key = `ponce:floor${f.gen.FLOOR.id}_npcs`;
  let placed;
  try { placed = JSON.parse(world.getDynamicProperty(key) ?? "[]"); } catch { placed = []; }
  const dim = world.getDimension(DIM);
  let changed = false;
  for (const [id, spot] of Object.entries(f.gen.NPC_SPOTS)) {
    if (placed.includes(id) || (Math.floor(spot.x) >> 4) !== cx || (Math.floor(spot.z) >> 4) !== cz) continue;
    if (dim.getEntities({ type: id, location: spot, maxDistance: 16 }).length === 0) {
      const npc = dim.spawnEntity(id, spot);
      npc.nameTag = NPCS[id]?.name ?? npc.nameTag;
    }
    placed.push(id);
    changed = true;
  }
  if (changed) world.setDynamicProperty(key, JSON.stringify(placed));
}

/** Catch-up for NPCs added in an update: towns built in older worlds get them once their chunk is loaded. */
function catchUpNpcs() {
  const dim = world.getDimension(DIM);
  for (const f of FLOORS) {
    let placed;
    try { placed = JSON.parse(world.getDynamicProperty(`ponce:floor${f.gen.FLOOR.id}_npcs`) ?? "[]"); } catch { placed = []; }
    for (const [id, spot] of Object.entries(f.gen.NPC_SPOTS)) {
      if (placed.includes(id)) continue;
      const cx = Math.floor(spot.x) >> 4, cz = Math.floor(spot.z) >> 4;
      if (!isChunkBuilt(f.gen.FLOOR.id, cx, cz)) continue;
      let loaded;
      try { loaded = dim.getBlock({ x: Math.floor(spot.x), y: Math.floor(spot.y), z: Math.floor(spot.z) }); } catch { loaded = undefined; }
      if (loaded) placeNpcs(f, cx, cz);
    }
  }
}

// ---------- Travel ----------

export function travelToFloor(player, id) {
  const f = floorById(id);
  const dim = world.getDimension(DIM);
  const a = f.gen.ARRIVAL;
  player.addEffect("slow_falling", 200, { amplifier: 0, showParticles: false });
  player.addEffect("resistance", 200, { amplifier: 4, showParticles: false });
  player.teleport({ x: a.x, y: a.y + 1, z: a.z }, { dimension: dim, facingLocation: { x: f.gen.FLOOR.center.x + 0.5, y: a.y + 2, z: f.gen.FLOOR.center.z + 0.5 } });
  try { player.setSpawnPoint({ ...a, dimension: dim }); } catch { /* older API */ }
  openIntermission(player, id);
  player.onScreenDisplay.setTitle(`§6${f.gen.FLOOR.name}`, {
    subtitle: `§fFloor ${id}${f.gen.FLOOR.title ? `: ${f.gen.FLOOR.title}` : ""}`, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20,
  });
}

/** An intermission floor has no guardian: reaching it opens its Stair Gate onward. */
export function openIntermission(player, id) {
  if (!floorById(id)?.gen.FLOOR.intermission) return false;
  const d = getData(player);
  if ((d.highestFloor ?? 1) > id) return false;
  d.highestFloor = id + 1;
  markDirty(player);
  player.sendMessage(`§a[Ponce] ${floorById(id).gen.FLOOR.name} is a place of rest: no guardian guards its Stair Gate. §7The way up is open whenever you're ready.`);
  return true;
}

// ---------- Homes (Floor 6's cottages) ----------

const HOMES_KEY = "ponce:homes";
/** Who owns each cottage: { [homeId]: { id, name } }. */
export function homeOwners() {
  try { return JSON.parse(world.getDynamicProperty(HOMES_KEY) ?? "{}"); } catch { return {}; }
}
export const homeList = () => F6.HOMES;
export const homeOf = (player) => F6.HOMES.find((h) => h.id === getData(player).home);

/** Claim a cottage as this player's home (giving up any other). Returns false if someone else owns it. */
export function claimHome(player, homeId) {
  const owners = homeOwners();
  const owner = owners[homeId];
  if (owner && owner.id !== player.id) return false;
  for (const [k, v] of Object.entries(owners)) if (v.id === player.id) delete owners[k];
  owners[homeId] = { id: player.id, name: player.name };
  world.setDynamicProperty(HOMES_KEY, JSON.stringify(owners));
  const d = getData(player);
  d.home = homeId;
  markDirty(player);
  const h = F6.HOMES.find((x) => x.id === homeId);
  try { player.setSpawnPoint({ ...h.inside, dimension: world.getDimension(DIM) }); } catch { /* older API */ }
  return true;
}

/** Go to your claimed home (Hearthvale's cottages). */
export function travelHome(player) {
  const h = homeOf(player);
  if (!h) return false;
  const dim = world.getDimension(DIM);
  player.addEffect("slow_falling", 200, { amplifier: 0, showParticles: false });
  player.addEffect("resistance", 200, { amplifier: 4, showParticles: false });
  player.teleport({ x: h.inside.x, y: h.inside.y + 0.5, z: h.inside.z }, { dimension: dim, facingLocation: h.door });
  try { player.setSpawnPoint({ ...h.inside, dimension: dim }); } catch { /* older API */ }
  player.onScreenDisplay.setTitle("§6Home", { subtitle: `§f${h.name}, Hearthvale`, fadeInDuration: 10, stayDuration: 40, fadeOutDuration: 20 });
  return true;
}

/** Floor 8's ferry: from one dock to the other (the castle's north dock and the dungeon isle's south dock). */
export function takeFerry(player) {
  const here = player.location, { castle, isle } = F8.FERRY;
  const to = Math.hypot(here.x - castle.x, here.z - castle.z) <= Math.hypot(here.x - isle.x, here.z - isle.z) ? isle : castle;
  player.teleport({ x: to.x, y: to.y + 0.5, z: to.z }, { dimension: world.getDimension(DIM), facingLocation: to === isle ? F8.ISLE : F8.FLOOR.center });
  player.onScreenDisplay.setTitle("§bThe Ferry", { subtitle: to === isle ? "§fto the dungeon isle" : "§fto the white castle", fadeInDuration: 5, stayDuration: 30, fadeOutDuration: 10 });
  player.playSound("random.splash", { volume: 0.6 });
  return to === isle ? "isle" : "castle";
}

export const travelToFloor1 = (player) => travelToFloor(player, 1);

/** Floors this player has unlocked (Floor 1 always; Floor N once Floor N-1's guardian is beaten). */
export function unlockedFloors(player) {
  const top = getData(player).highestFloor ?? 1;
  return FLOORS.filter((f) => f.gen.FLOOR.id <= top);
}

export function travelToWorldSpawn(player) {
  const dim = world.getDimension(DIM);
  const s = world.getDefaultSpawnLocation();
  let y = 100;
  try { y = (dim.getTopmostBlock({ x: s.x, z: s.z })?.location.y ?? 99) + 1; } catch { /* fall with slow falling */ }
  player.addEffect("slow_falling", 200, { amplifier: 0, showParticles: false });
  player.teleport({ x: s.x + 0.5, y, z: s.z + 0.5 }, { dimension: dim });
}

/** Catch players who fall off a floor and bring them back to its town. */
// ---------- The edge of the world ----------
// An unseen wind keeps players on the islands: step past an island's edge and you're set back on solid
// ground just inside it, before you can fall. Flying (creative) players can still roam freely.
// Works on floors already built, since it needs no blocks.
const edgeNotice = new Map(); // player id -> tick of the last message

/** True if a body at (x, z) still has island under some part of it (players are 0.6 wide). */
function overIsland(g, x, z) {
  for (const [dx, dz] of [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) if (g.onIsland(Math.floor(x + dx), Math.floor(z + dz))) return true;
  return false;
}

/** The nearest safe spot inside the island's edge, walking from (x, z) toward the floor's center. */
export function edgeSafeSpot(f, x, z) {
  const g = f.gen, C = g.FLOOR.center;
  const dx = C.x - x, dz = C.z - z, len = Math.hypot(dx, dz) || 1;
  for (let step = 0; step < 60; step++) {
    const px = x + (dx / len) * step, pz = z + (dz / len) * step;
    if (g.onIsland(Math.floor(px), Math.floor(pz))) {
      const sx = Math.floor(px + (dx / len) * 2) + 0.5, sz = Math.floor(pz + (dz / len) * 2) + 0.5; // two blocks in from the edge
      return { x: sx, y: g.surfaceY(Math.floor(sx), Math.floor(sz)) + 1, z: sz };
    }
  }
  return undefined;
}

function edgeGuard() {
  for (const p of world.getAllPlayers()) {
    if (!p.isValid || p.dimension.id !== world.getDimension(DIM).id || p.isFlying) continue;
    if (IGNORED_MODES.includes(p.getGameMode?.())) continue;
    const { x, y, z } = p.location;
    for (const f of FLOORS) {
      const F = f.gen.FLOOR;
      if (y < F.base - 40 || y > F.base + 130) continue;
      if (Math.hypot(x - F.center.x, z - F.center.z) > F.radius + 40) continue;
      if (overIsland(f.gen, x, z)) break;
      const spot = edgeSafeSpot(f, x, z);
      if (!spot) break;
      try { p.teleport(spot, { keepVelocity: false }); } catch { /* ignore */ }
      if ((edgeNotice.get(p.id) ?? -1000) < system.currentTick - 200) {
        edgeNotice.set(p.id, system.currentTick);
        p.onScreenDisplay.setActionBar("§7An unseen wind sets you back on solid ground.");
      }
      break;
    }
  }
}

function rescueFallers() {
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== world.getDimension(DIM).id) continue;
    const { x, y, z } = p.location;
    for (const f of FLOORS) {
      const F = f.gen.FLOOR;
      if (y > F.base - 70 || y < F.base - 140) continue;
      if (Math.hypot(x - F.center.x, z - F.center.z) > F.radius + 40) continue;
      if (p.getVelocity().y > -0.6) continue;
      travelToFloor(p, F.id);
      p.sendMessage("§7[Ponce] The tower catches you as you fall, and you wake up in town.");
    }
  }
}

// ---------- Stair Gates ----------

/** Use the Stair Gate on floor `id`: sealed until its guardian is beaten, then leads up a floor. */
export function useStairGate(player, id) {
  const f = floorById(id);
  const d = getData(player);
  openIntermission(player, id);
  if ((d.highestFloor ?? 1) <= id) {
    player.sendMessage(`§7[Ponce] The Stair Gate is sealed. §fDefeat the guardian of Floor ${id} to open the way up.`);
    player.playSound("note.bass", { pitch: 0.5 });
    return "sealed";
  }
  const g = f.gen.GATE;
  try { player.dimension.spawnParticle("minecraft:portal_reverse_particle", { x: g.x + 0.5, y: g.y + 2, z: g.z + 0.5 }); } catch { /* ignore */ }
  player.playSound("portal.trigger", { volume: 0.5, pitch: 1.4 });
  if (floorById(id + 1)) { travelToFloor(player, id + 1); return "travel"; }
  player.sendMessage(`§d[Ponce] The gate opens to you, and the stairway climbs into the clouds... §7Floor ${id + 1} is still being built. It arrives in a coming update.`);
  return "open";
}

// Walking into a Stair Gate works like a portal: stand against it for half a second.
// (Tapping it also works where the game reports the tap; on some devices it doesn't for custom blocks.)
const GATE_HOLD_TICKS = 10;
const GATE_RETRY_TICKS = 100;
const gateSince = new Map(); // player id -> tick they reached the gate
const gateCooldown = new Map(); // player id -> tick before which the gate won't fire again

export function atStairGate(f, loc) {
  const G = f.gen.GATE;
  return Math.abs(loc.x - (G.x + 0.5)) <= 2.9 && Math.abs(loc.z - (G.z + 0.5)) <= 1.7 && loc.y >= G.y - 1.5 && loc.y <= G.y + 4;
}

function gateTick() {
  const t = system.currentTick;
  for (const p of world.getAllPlayers()) {
    const f = floorAt(p.location);
    if (!f || !atStairGate(f, p.location)) { gateSince.delete(p.id); continue; }
    if (!gateSince.has(p.id)) { gateSince.set(p.id, t); continue; }
    if (t - gateSince.get(p.id) < GATE_HOLD_TICKS || t < (gateCooldown.get(p.id) ?? 0)) continue;
    gateSince.delete(p.id);
    gateCooldown.set(p.id, t + GATE_RETRY_TICKS);
    useStairGate(p, f.gen.FLOOR.id);
  }
}

/** Where you are and how to reach the landmarks, for the map page. */
export function mapText(player) {
  const p = player.location;
  const f = floorAt(p);
  if (!f) return "§fYou are in the world below the tower.\n§7Use Travel to reach the floors you've unlocked.";
  const F = f.gen.FLOOR;
  const open = (getData(player).highestFloor ?? 1) > F.id;
  if (f.gen.mapLines) return [...f.gen.mapLines(p, open), ...(f.gen.LANDMARKS ?? []).map((l) => `§b${l.name}§7: ${directionText(p, l)}`)].join("\n");
  if (F.intermission) {
    const h = homeOf(player);
    return [
      `§fYou are on §6Floor ${F.id}, ${F.title}§f. §aA place of rest: no creatures, no guardian.`,
      `§6${F.name}§7 (town): ${f.gen.inTown(p.x, p.z) ? "you're in town" : directionText(p, F.center)}`,
      h ? `§aYour home§7 (${h.name}): ${directionText(p, h.door)}` : "§7No home yet: §fsee the Steward in the hall north of the fountain.",
      `§dStair Gate§7: in the Old Keep's courtyard, ${directionText(p, f.gen.GATE)}, ${open ? "§aopen to you" : "§copen once you arrive"}`,
      ...(f.gen.LANDMARKS ?? []).filter((l) => !l.name.includes("Keep")).map((l) => `§b${l.name}§7: ${directionText(p, l)}`),
    ].join("\n");
  }
  return [
    `§fYou are on §6Floor ${F.id}${F.title ? `, ${F.title}` : ""}§f.`,
    `§6${F.name}§7 (town): ${f.gen.inTown(p.x, p.z) ? "you're in town" : directionText(p, F.center)}`,
    `§cGuardian's arena§7: ${directionText(p, f.gen.ARENA)}, at the end of the north trail`,
    `§dStair Gate§7: in the arena's north wall, ${open ? "§aopen to you" : "§csealed until the guardian falls"}`,
    ...(f.gen.LANDMARKS ?? []).map((l) => `§b${l.name}§7: ${directionText(p, l)}`),
  ].join("\n");
}

// ---------- Mobs ----------

function pickMob(table) {
  let r = Math.random() * table.reduce((a, [, w]) => a + w, 0);
  for (const row of table) if ((r -= row[1]) < 0) return row;
  return table[0];
}

function spawnTick() {
  const dim = world.getDimension(DIM);
  const night = (() => { const t = world.getTimeOfDay(); return t >= 13000 && t < 23000; })();
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== dim.id) continue;
    const f = floorAt(p.location);
    if (!f || IGNORED_MODES.includes(p.getGameMode?.())) continue;
    const g = f.gen, F = g.FLOOR;
    if (F.peaceful || !f.spawn.day.length) continue;
    const near = dim.getEntities({ location: p.location, maxDistance: SPAWN.range, families: ["ponce_mob"] })
      .filter((e) => !e.matches({ families: ["ponce_boss"] })).length;
    if (near >= SPAWN.cap) continue;
    // Inside a building with stories (Floor 5's palace): spawn on the player's story, only where that story allows it
    const story = g.storyAt?.(p.location);
    if (story !== undefined) {
      const spot = g.interiorSpawn?.(story, p.location);
      if (spot && f.spawn.inside && isChunkBuilt(F.id, Math.floor(spot.x) >> 4, Math.floor(spot.z) >> 4)) {
        const [id] = pickMob(f.spawn.inside);
        dim.spawnEntity(id, spot);
      }
      continue;
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = SPAWN.minDist + Math.random() * (SPAWN.maxDist - SPAWN.minDist);
      const x = Math.floor(p.location.x + Math.cos(a) * r), z = Math.floor(p.location.z + Math.sin(a) * r);
      if (!g.onIsland(x, z) || g.inTown(x, z) || Math.hypot(x - F.center.x, z - F.center.z) < F.townRadius + 8) continue;
      if (g.arenaDistance(x, z) < g.ARENA.radius + 10) continue; // the arena is for the guardian
      if (!isChunkBuilt(F.id, x >> 4, z >> 4)) continue;
      const [id, , habitat, herdSize] = pickMob(night ? f.spawn.night : f.spawn.day);
      const y = g.surfaceY(x, z) + 1;
      const at = dim.getBlock({ x, y, z }), below = dim.getBlock({ x, y: y - 1, z });
      if (!at || !below) continue;
      const wet = at.typeId.includes("water");
      const open = at.isAir || at.typeId.includes("grass") || at.typeId.includes("fern") || at.typeId.includes("flower") || at.typeId.includes("carpet") || at.typeId.includes("snow_layer");
      const solidBelow = !below.typeId.includes("water") && !below.typeId.includes("leaves");
      let spawnY = y;
      if (habitat === "land" && !(open && solidBelow)) continue;
      if (habitat === "water" && !wet) continue;
      if (habitat === "any" && !(wet || (open && solidBelow))) continue;
      if (habitat === "air") { if (!(open || wet)) continue; spawnY = Math.max(y, F.base + 1) + 2; }
      const herd = herdSize ?? (id === "ponce:tusk_boar" ? 2 : 1);
      for (let i = 0; i < herd; i++) dim.spawnEntity(id, { x: x + 0.5 + i, y: spawnY, z: z + 0.5 });
      break;
    }
  }
}

/** No Minecraft mobs on the tower floors. */
function onEntitySpawn({ entity }) {
  try {
    if (!entity?.isValid || !entity.typeId.startsWith("minecraft:") || entity.typeId === "minecraft:player") return;
    if (!entity.matches({ families: ["mob"] })) return;
    if (floorAt(entity.location)) entity.remove();
  } catch { /* entity gone */ }
}

// ---------- Fog ----------

const fogState = new Map(); // player id -> fog id currently pushed

function fogTick() {
  for (const p of world.getAllPlayers()) {
    const want = floorAt(p.location)?.fog;
    const have = fogState.get(p.id);
    if (want === have) continue;
    try {
      if (have) p.runCommand(`fog @s remove ${FOG_ID}`);
      if (want) p.runCommand(`fog @s push ${want} ${FOG_ID}`);
    } catch { /* fog command unavailable */ }
    if (want) fogState.set(p.id, want); else fogState.delete(p.id);
  }
}

export function registerFloors() {
  system.runInterval(buildTick, 1);
  system.runInterval(rescueFallers, 10);
  system.runInterval(edgeGuard, 2);
  system.runInterval(spawnTick, SPAWN.everyTicks);
  system.runInterval(fogTick, 20);
  system.runInterval(catchUpNpcs, 200);
  system.runInterval(gateTick, 2);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => { gateSince.delete(playerId); gateCooldown.delete(playerId); });
  world.afterEvents.entitySpawn.subscribe(onEntitySpawn);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => fogState.delete(playerId));
  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    if (ev.block.typeId !== "ponce:stair_gate" || ev.isFirstEvent === false) return;
    ev.cancel = true;
    const { player } = ev;
    const f = floorAt(ev.block.location) ?? FLOORS[0];
    system.run(() => player.isValid && useStairGate(player, f.gen.FLOOR.id));
  });
}
