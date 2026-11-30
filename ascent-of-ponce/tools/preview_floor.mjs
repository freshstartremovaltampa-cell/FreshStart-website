// Builds a floor in memory with the real generator and writes preview data:
//   <out>/floorN_map.json    top-down colors for the whole island
//   <out>/floorN_town.json   block list for a 3D render of the town
//   <out>/floorN_arena.json  block list for a 3D render of the guardian arena
// Usage: node tools/preview_floor.mjs <floor number> <out-dir>
import fs from "node:fs";

const n = Number(process.argv[2] ?? 1);
const out = process.argv[3] ?? ".";
const g = await import(`../behavior_pack/scripts/floor${n}_gen.js`);
const COLORS = {
  stone: [125, 125, 125], dirt: [134, 96, 67], grass: [96, 152, 64], coarse: [120, 86, 60], path: [148, 122, 72],
  cobble: [110, 110, 110], mossy: [92, 118, 84], bricks: [140, 140, 140], chiseled: [160, 160, 160], water: [52, 98, 200],
  oak_log: [102, 80, 50], birch_log: [216, 212, 200], spruce_log: [64, 48, 32],
  oak_leaves: [66, 122, 40], birch_leaves: [110, 150, 70], spruce_leaves: [46, 84, 52],
  oak_planks: [170, 136, 86], spruce_planks: [110, 82, 52], birch_planks: [200, 184, 130],
  glass: [190, 220, 230], fence: [150, 120, 80], lantern: [255, 200, 90], bookshelf: [120, 80, 50], furnace: [90, 90, 90],
  anvil: [60, 60, 60], chest: [160, 110, 50], barrel: [130, 95, 60], campfire: [220, 120, 40], hay: [210, 180, 60],
  red_wool: [180, 40, 40], blue_wool: [50, 70, 170], yellow_wool: [230, 200, 50],
  stair_gate: [150, 120, 240], forge: [150, 70, 50], stormsteel_node: [80, 120, 168],
  mud: [70, 56, 48], moss: [90, 120, 50], moss_carpet: [100, 130, 56], packed_mud: [140, 104, 76], mossy_bricks: [110, 125, 100],
  mangrove_log: [100, 50, 40], mangrove_leaves: [70, 110, 50], mangrove_roots: [80, 56, 40], mangrove_planks: [118, 54, 48],
  lily: [60, 140, 60], reeds: [130, 170, 90], blue_orchid: [60, 150, 220], pot: [200, 110, 60], ember_copper_node: [214, 120, 60], ironheart_node: [170, 50, 50], glimmer_silver_node: [220, 225, 240],
  short_grass: [90, 150, 60], fern: [70, 130, 60], poppy: [200, 40, 40], dandelion: [240, 220, 40], cornflower: [80, 100, 220],
  oxeye_daisy: [240, 240, 230], azure_bluet: [220, 230, 250],
  snow: [240, 244, 250], snow_layer: [236, 242, 250], ice: [150, 190, 240], packed_ice: [140, 180, 230],
  dark_oak_planks: [66, 43, 20], dark_oak_log: [60, 46, 30], dark_oak_fence: [70, 48, 26], white_concrete: [226, 228, 228], red_concrete: [160, 36, 36],
  calcite: [224, 226, 220], gold_block: [246, 208, 62], polished_andesite: [134, 138, 136], andesite: [136, 136, 136], andesite_slab: [136, 136, 136],
  brick_slab: [122, 122, 122], deepslate_tiles: [54, 54, 58], deepslate_tile_slab: [60, 60, 64], polished_blackstone: [52, 48, 56], froglight: [250, 236, 170],
  soul_lantern: [90, 200, 230], gravel: [130, 126, 124], bamboo: [110, 150, 50], cherry_log: [70, 40, 46], cherry_leaves: [236, 170, 200], pink_petals: [240, 180, 210],
  red_wool: [180, 40, 40], tamahagane_node: [50, 50, 60], infusion_table: [88, 58, 30], mangrove_planks: [118, 54, 48],
  oak_fence: [150, 120, 80], red_carpet: [170, 30, 30], crafting_table: [140, 100, 60], rail: [120, 110, 100], oak_pressure_plate: [170, 136, 86],
  farmland: [100, 66, 40], ladder_east: [150, 120, 70],
  red_sand: [190, 102, 50], sand: [220, 206, 160], sandstone: [216, 200, 150], smooth_sandstone: [224, 212, 166], cut_sandstone: [212, 196, 146],
  chiseled_sandstone: [206, 190, 140], terracotta: [152, 94, 68], orange_terracotta: [162, 84, 38], red_terracotta: [143, 61, 47],
  yellow_terracotta: [186, 133, 35], white_terracotta: [210, 178, 161], brown_terracotta: [77, 51, 36], light_gray_terracotta: [135, 107, 98],
  cactus: [80, 130, 50], dead_bush: [140, 100, 50], bone_block: [228, 224, 206], jungle_log: [88, 68, 36], jungle_leaves: [60, 140, 40],
  quartz_block: [236, 230, 222], quartz_bricks: [230, 224, 214], blue_concrete: [44, 46, 143], light_blue_concrete: [36, 137, 199],
  sea_lantern: [200, 230, 225], prismarine: [99, 156, 151], prismarine_bricks: [99, 171, 158], dark_prismarine: [51, 91, 75], cobweb: [230, 230, 230],
  acacia_log: [104, 98, 90], acacia_planks: [168, 90, 50], acacia_fence: [168, 90, 50], orange_wool: [240, 118, 20],
};
for (const d of "nsew") { COLORS[`bed_head_${d}`] = [200, 40, 40]; COLORS[`bed_foot_${d}`] = [220, 220, 220]; }
for (const [c, col] of [["wheat", [214, 190, 80]], ["carrots", [230, 130, 40]], ["potatoes", [120, 170, 60]], ["beetroot", [150, 40, 60]]])
  for (let i = 0; i <= 7; i++) COLORS[`${c}_${i}`] = col;
const blocks = new Map();
const set = (k, x, y, z) => (k === "air" ? blocks.delete(`${x},${y},${z}`) : blocks.set(`${x},${y},${z}`, k));
const { min, max } = g.CHUNK_BOUNDS;
for (let cx = min.x; cx <= max.x; cx++) for (let cz = min.z; cz <= max.z; cz++) {
  if (!g.chunkHasIsland(cx, cz)) continue;
  for (const op of g.chunkOps(cx, cz)) {
    if (op[0] === "f") for (let y = op[3]; y <= op[4]; y++) set(op[1], op[2], y, op[5]);
    else set(op[1], op[2], op[3], op[4]);
  }
}
// Top-down map
const F = g.FLOOR;
const C = F.center, R = F.radius + 8, size = R * 2;
const tops = new Map();
for (const [k, v] of blocks) {
  const [x, y, z] = k.split(",").map(Number);
  const key = `${x},${z}`;
  const t = tops.get(key);
  if (!t || y > t[0]) tops.set(key, [y, v]);
}
const map = [];
for (let z = C.z - R; z < C.z + R; z++) for (let x = C.x - R; x < C.x + R; x++) {
  const t = tops.get(`${x},${z}`);
  if (!t) { map.push(null); continue; }
  const shade = 1 + (t[0] - F.base) * 0.04;
  map.push((COLORS[t[1]] ?? [255, 0, 255]).map((c) => Math.max(0, Math.min(255, Math.round(c * shade)))));
}
fs.writeFileSync(`${out}/floor${n}_map.json`, JSON.stringify({ size, map }));
// Town and arena blocks (above ground only, so the renders stay light)
const views = [["town", C.x, C.z, Math.max(56, (F.townRadius ?? 50) + 6)], ["arena", g.ARENA.x, g.ARENA.z, 34]];
if (g.MINE_INFO) views.push(["mine", g.MINE_INFO.x, g.MINE_INFO.z, g.MINE_INFO.r + 16]);
if (g.ISLE) views.push(["isle", g.ISLE.x, g.ISLE.z, g.ISLE.r + 10]);
if (g.CAVE_Y !== undefined) views.push(["grotto", g.ARENA.x, g.ARENA.z, g.ARENA.radius + 1, g.CAVE_Y - 2, g.CAVE_Y + 8]); // a cut-away
if (g.HALL_Y !== undefined) views.push(["halls", g.ISLE.x, g.ISLE.z, 22, g.HALL_Y - 1, g.HALL_Y + 4]);
for (const [name, cx, cz, r, yMin, yMax] of views) {
  const list = [];
  for (const [k, v] of blocks) {
    const [x, y, z] = k.split(",").map(Number);
    if (Math.hypot(x - cx, z - cz) > r || y < (yMin ?? F.base - 2) || (yMax !== undefined && y > yMax)) continue;
    list.push([x - cx, y - (yMin ?? F.base), z - cz, ...(COLORS[v] ?? [255, 0, 255])]);
  }
  fs.writeFileSync(`${out}/floor${n}_${name}.json`, JSON.stringify(list));
}
console.log(`blocks ${blocks.size}, unknown colors: ${[...new Set(blocks.values())].filter((v) => !COLORS[v]).join(",") || "none"}`);
