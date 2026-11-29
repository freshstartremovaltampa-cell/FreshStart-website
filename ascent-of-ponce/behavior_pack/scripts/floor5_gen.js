// Floor 5 generator: the Palace of a Hundred Yokai. A ten-story pagoda castle on a stone
// terrace, rising in tiers of flared, tiled roofs; around it a garden island of cherry trees,
// bamboo groves, koi ponds, torii gates and stone lanterns. There is no town: you arrive in the
// courtyard below the palace stairs, and the entrance hall (story 1) is the safe hub.
//
// Stories (1-based, as the player sees them):
//   1      entrance hall: Sayo, Bram, Pip and Wren; no yokai
//   2, 3   mazes, full of yokai
//   4      Kasumi the Kitsune's shrine (mini-boss, nothing else spawns)
//   5, 6   mazes
//   7      Mizuchi the Kappa's pool (mini-boss)
//   8      maze
//   9      Hayate the Tengu's eyrie (mini-boss)
//   10     Akagane the Oni's throne room (floor guardian), with the Stair Gate
// Each story is reached by a stairway in a fenced-off shaft, so every maze always connects
// its way in to its way up. Mazes are generated from a fixed seed: the same in every world.
// Same interface as the other floor modules, plus STORIES/storyAt/interiorSpawn/SEALS. Pure code.

import { directionText, fbm, hash, smooth, valueNoise } from "./floor1_gen.js";

export { directionText };

export const FLOOR = {
  id: 5,
  name: "the Palace",
  title: "the Palace of a Hundred Yokai",
  center: { x: 20000, z: 0 },
  base: 200,
  radius: 230,
  townRadius: 44, // the palace terrace: outdoor spawns stay off it
};

const C = FLOOR.center;
const BASE = FLOOR.base;
const GROUND = BASE + 1; // garden level around the palace
const POND = BASE; // koi ponds' water level
const TERRACE = 40; // half-size of the stone terrace the palace stands on
export const Y0 = GROUND + 8; // the terrace top = story 1's floor
export const STORY_H = 7;
const RADII = [30, 30, 30, 26, 26, 26, 22, 22, 18, 15]; // half-size of each story
const ROLES = ["hub", "maze", "maze", "kitsune", "maze", "maze", "kappa", "maze", "tengu", "oni"];

const dist = (x, z) => Math.hypot(x - C.x, z - C.z);
const cheb = (x, z) => Math.max(Math.abs(x - C.x), Math.abs(z - C.z));

/** The ten stories: floor slab height, half-size and what's on it. Index 0 is the entrance hall. */
export const STORIES = RADII.map((R, s) => ({
  s, R, role: ROLES[s], y: Y0 + s * STORY_H, M: 4 * Math.floor((R - 1) / 4),
}));

/** Which story a location is on (inside the palace), or undefined. */
export function storyAt(loc) {
  const s = Math.floor((loc.y - Y0 - 0.5) / STORY_H);
  const st = STORIES[s];
  if (!st) return undefined;
  if (Math.abs(loc.x - (C.x + 0.5)) > st.R + 0.5 || Math.abs(loc.z - (C.z + 0.5)) > st.R + 0.5) return undefined;
  return s;
}

function edgeAt(x, z) {
  const a = Math.atan2(z - C.z, x - C.x);
  return FLOOR.radius * (0.88 + 0.12 * valueNoise(Math.cos(a) * 60, Math.sin(a) * 60, 24, 603));
}
export const onIsland = (x, z) => dist(x, z) <= edgeAt(x, z);
/** The palace terrace: outdoor spawns stay off it. */
export const inTown = (x, z) => cheb(x, z) <= TERRACE + 3;

// ---------- Stairs between stories ----------
// Story s climbs to s+1 up a 14-step stair (half-block steps) in the cell column at x = side * sx.
// Even stories climb north (toward -z), odd stories climb south.
function stairOf(s) {
  if (s >= STORIES.length - 1) return undefined;
  const sx = STORIES[s + 1].R - 4;
  const side = s % 2 === 0 ? 1 : -1;
  const dir = s % 2 === 0 ? -1 : 1; // the way the stair rises along z
  return { s, x: side * sx, dir };
}
/** z offset of step k (0 = bottom, 13 = top) for a stair. */
const stepZ = (st, k) => (st.dir < 0 ? 6 - k : -6 + k);

// ---------- Landmarks, gate, seals ----------

const SY = (s) => STORIES[s].y;
export const ARENA = { x: C.x, y: SY(9), z: C.z, radius: 13 }; // the Oni's throne room
export const GATE = { x: C.x, y: SY(9) + 1, z: C.z - STORIES[9].R + 1 };
export const arenaDistance = (x, z) => Math.hypot(x - ARENA.x, z - ARENA.z);
/** Where each yokai is called: step onto the seal in the middle of its hall. */
export const SEALS = [
  { boss: "ponce:kitsune", story: 3, x: C.x, y: SY(3) + 1, z: C.z },
  { boss: "ponce:kappa", story: 6, x: C.x, y: SY(6) + 1, z: C.z },
  { boss: "ponce:tengu", story: 8, x: C.x, y: SY(8) + 1, z: C.z },
  { boss: "ponce:oni", story: 9, x: C.x, y: SY(9) + 1, z: C.z + 2 },
];
/** The four oil lanterns in the throne room's corners (the Oni lights them at half health). */
export const LANTERNS = [[-10, -10], [10, -10], [-10, 10], [10, 10]].map(([dx, dz]) => ({ x: C.x + dx, y: SY(9) + 2, z: C.z + dz }));
export const ARRIVAL = { x: C.x + 0.5, y: GROUND + 1, z: C.z + 74.5 };
const PLAZA = { x: C.x, z: C.z + 74, r: 14 };
const STAIR_FRONT = TERRACE + 1; // the grand stair runs south from the terrace edge
const POND_SPOTS = [[0.7, 120], [2.2, 140], [3.6, 115], [5.0, 135]].map(([a, d]) => ({ x: C.x + Math.round(Math.cos(a) * d), z: C.z + Math.round(Math.sin(a) * d), r: 9 }));
export const LANDMARKS = [{ name: "Palace entrance", x: C.x, z: C.z + TERRACE + 8 }];

// ---------- Terrain ----------

const pathDistance = (x, z) => (Math.abs(x - C.x) <= 2 && z > C.z + TERRACE && z < C.z + PLAZA.r + 74 ? 0 : 99);

function rawHeight(x, z) {
  const d = dist(x, z);
  const hills = (fbm(x, z, 60, 601) - 0.42) * 16 * smooth(Math.min(1, Math.max(0, (d - 70) / 60)));
  let h = GROUND + Math.round(hills);
  for (const p of POND_SPOTS) {
    const pd = Math.hypot(x - p.x, z - p.z);
    if (pd < p.r + 6) h = Math.round(h + (POND - 2 - h) * smooth(Math.max(0, 1 - Math.max(0, pd - p.r) / 6)));
  }
  if (edgeAt(x, z) - d < 4) h = Math.max(h, POND + 1);
  return h;
}

export function surfaceY(x, z) {
  if (cheb(x, z) <= TERRACE) return Y0;
  const dz = z - C.z;
  const dp = Math.hypot(x - PLAZA.x, z - PLAZA.z);
  if (dp <= PLAZA.r || cheb(x, z) <= TERRACE + 6 || pathDistance(x, z) === 0) return GROUND;
  let h = rawHeight(x, z);
  if (dp < PLAZA.r + 12) h = Math.round(GROUND + (h - GROUND) * smooth((dp - PLAZA.r) / 12));
  if (cheb(x, z) < TERRACE + 18) h = Math.round(GROUND + (h - GROUND) * smooth((cheb(x, z) - TERRACE - 6) / 12));
  if (Math.abs(x - C.x) <= 5 && z > C.z) h = GROUND;
  return h;
}

export const isWater = (x, z) => onIsland(x, z) && !inTown(x, z) && surfaceY(x, z) < POND;

function undersideY(x, z, top) {
  const inner = Math.max(0, 1 - dist(x, z) / edgeAt(x, z));
  return Math.round(Math.min(top, POND) - (6 + Math.pow(inner, 1.4) * 44 * (0.65 + 0.35 * fbm(x, z, 20, 619))));
}

// ---------- Structures ----------

const OPS = [];
const P = (key, x, y, z) => OPS.push(["s", key, x, y, z]);
function box(key, x1, y1, z1, x2, y2, z2) {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++)
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++)
      for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) P(key, x, y, z);
}
// Offsets from the palace's center
const PO = (key, dx, y, dz) => P(key, C.x + dx, y, C.z + dz);
const PB = (key, dx1, y1, dz1, dx2, y2, dz2) => box(key, C.x + dx1, y1, C.z + dz1, C.x + dx2, y2, C.z + dz2);

function rng(seed) { // mulberry32: a fixed, repeatable sequence per story
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cell columns used by a stair shaft on story s: the shaft going up from s, and the one arriving from below. */
function shaftCells(s) {
  const out = [];
  for (const st of [stairOf(s), stairOf(s - 1)]) if (st) out.push(st.x);
  return out;
}

const MAZES = new Map(); // story -> { M, n, walls: Set of "x,z" offsets that are wall blocks, cells: [[dx,dz]] }

/** Builds a perfect maze (one path between any two cells) on the story's cell grid. */
function buildMaze(s) {
  const { M } = STORIES[s];
  const n = (2 * M) / 4;
  const center = (i) => -M + 4 * i + 2;
  const shafts = shaftCells(s);
  const inShaft = (i, j) => shafts.some((sx) => center(i) === sx) && Math.abs(center(j)) <= 6;
  const open = new Set(); // removed walls between cells: "i,j,dir"
  const seen = new Set();
  const rand = rng(5000 + s * 97);
  // Start beside the first shaft's lower landing so the maze grows from the way in
  const stack = [[0, 0]];
  seen.add("0,0");
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([di, dj]) => [i + di, j + dj, di, dj])
      .filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(`${a},${b}`) && !inShaft(a, b));
    if (!next.length) { stack.pop(); continue; }
    const [a, b, di, dj] = next[Math.floor(rand() * next.length)];
    open.add(`${Math.min(i, a)},${Math.min(j, b)},${di !== 0 ? "x" : "z"}`);
    seen.add(`${a},${b}`);
    stack.push([a, b]);
  }
  const cells = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!inShaft(i, j)) cells.push([center(i), center(j)]);
  // Doorways into the shafts: below the bottom landing of the way up, and beyond the top of the way in
  const doors = [];
  const up = stairOf(s), down = stairOf(s - 1);
  if (up) doors.push({ x: up.x, z: up.dir < 0 ? 8 : -8 }); // bottom landing opens away from the climb
  if (down) doors.push({ x: down.x, z: down.dir < 0 ? -8 : 8 }); // you arrive at the top end and step off it
  MAZES.set(s, { M, n, open, cells, doors, center });
  return MAZES.get(s);
}

/** Is (dx, dz) a maze wall block on story s? */
function mazeWall(s, dx, dz) {
  const mz = MAZES.get(s);
  const { M, open, center, doors } = mz;
  if (Math.abs(dx) > M || Math.abs(dz) > M) return true; // thick outer wall between the maze and the palace wall
  const onX = (dx + M) % 4 === 0, onZ = (dz + M) % 4 === 0;
  if (!onX && !onZ) return false;
  if (doors.some((d) => d.z === dz && Math.abs(dx - d.x) <= 1)) return false;
  if (onX && onZ) return true; // posts
  if (Math.abs(dx) === M || Math.abs(dz) === M) return true;
  if (onX) { // a wall between cell i-1 and i along x, in row j
    const i = (dx + M) / 4, j = Math.floor((dz + M) / 4);
    return !open.has(`${i - 1},${j},x`);
  }
  const j = (dz + M) / 4, i = Math.floor((dx + M) / 4);
  return !open.has(`${i},${j - 1},z`);
}

/** A random walkable maze cell center on story s, 6-22 blocks from `near` (for spawning yokai). */
export function interiorSpawn(s, near, rand = Math.random) {
  const mz = MAZES.get(s);
  if (!mz || STORIES[s].role !== "maze") return undefined;
  const ok = mz.cells.filter(([dx, dz]) => {
    const d = Math.hypot(C.x + dx - near.x, C.z + dz - near.z);
    return d >= 6 && d <= 22;
  });
  if (!ok.length) return undefined;
  const [dx, dz] = ok[Math.floor(rand() * ok.length)];
  return { x: C.x + dx + 0.5, y: STORIES[s].y + 1, z: C.z + dz + 0.5 };
}

export const NPC_SPOTS = {};

function buildTerrace() {
  // A dressed-stone terrace, mossy at the foot, with a white parapet and the grand stair to the south
  for (let dx = -TERRACE; dx <= TERRACE; dx++) for (let dz = -TERRACE; dz <= TERRACE; dz++) {
    const edge = Math.max(Math.abs(dx), Math.abs(dz)) === TERRACE;
    PO(hash(dx, dz, 621) < 0.2 ? "mossy_bricks" : "bricks", dx, Y0, dz);
    if (edge && !(Math.abs(dx) <= 4 && dz === TERRACE)) PO("calcite", dx, Y0 + 1, dz);
  }
  for (let k = 0; k < 16; k++) {
    const level = 8 - k / 2; // the stair descends south from the terrace in half-block steps (walk height above the garden)
    const dz = TERRACE + 1 + k;
    for (let dx = -4; dx <= 4; dx++) {
      const full = Math.floor(level);
      if (full >= 1) PB("bricks", dx, GROUND + 1, dz, dx, GROUND + full, dz);
      if (level % 1) PO("brick_slab", dx, GROUND + 1 + full, dz);
    }
    PB("calcite", -5, GROUND + 1, dz, -5, GROUND + Math.ceil(level) + 1, dz);
    PB("calcite", 5, GROUND + 1, dz, 5, GROUND + Math.ceil(level) + 1, dz);
  }
  for (const dx of [-7, 7]) { // guardian lanterns flanking the stair
    PB("bricks", dx, GROUND + 1, TERRACE + 10, dx, GROUND + 3, TERRACE + 10);
    PO("lantern", dx, GROUND + 4, TERRACE + 10);
  }
}

/** One story: floor, walls with lattice windows, ceiling, and the tiled roof skirt around it. */
function buildStory(st) {
  const { s, R, y } = st;
  const top = y + 6;
  // floor and ceiling
  PB(s === 0 ? "polished_andesite" : "dark_oak_planks", -R, y, -R, R, y, R);
  PB("dark_oak_planks", -R, top, -R, R, top, R);
  // walls: dark log pillars every 4, red-brown timber, white plaster, lattice windows
  for (let i = -R; i <= R; i++) for (const [dx, dz] of [[i, -R], [i, R], [-R, i], [R, i]]) {
    const pillar = (i + R) % 4 === 0 || Math.abs(i) === R;
    for (let h = 1; h <= 5; h++) {
      let key = pillar ? "dark_oak_log" : h === 1 || h === 5 ? "mangrove_planks" : h === 4 ? "white_concrete" : "dark_oak_fence";
      if (!pillar && h >= 2 && h <= 3 && ((i + R) % 8) >= 4) key = "white_concrete"; // alternate plaster and lattice bays
      PO(key, dx, y + h, dz);
    }
  }
  if (s === 0) PB("air", -2, y + 1, R, 2, y + 4, R); // the entrance
  // Roofs. Every story but the top has an eave that flares down and out from the top of its wall,
  // with upturned white-trimmed corners; where the tier above is narrower, the ledge between is a flat
  // tiled roof. The top story gets a full hipped roof rising to a gilded finial.
  const peak = s === STORIES.length - 1;
  const inner = peak ? 0 : STORIES[s + 1].R + 1;
  const outer = R + 3;
  for (let dx = -outer; dx <= outer; dx++) for (let dz = -outer; dz <= outer; dz++) {
    const m = Math.max(Math.abs(dx), Math.abs(dz));
    if (m < inner || m > outer) continue;
    const corner = Math.abs(Math.abs(dx) - Math.abs(dz)) <= 1 && m > R;
    if (peak) {
      const h = top + 1 + Math.round((outer - m) * 0.75) + (corner ? m - R : 0);
      if (m <= R && h > top + 1) PB("deepslate_tiles", dx, top + 1, dz, dx, h - 1, dz);
      PO(m === outer || corner ? "calcite" : "deepslate_tiles", dx, h, dz);
      continue;
    }
    if (m <= R) { PO("deepslate_tiles", dx, top + 1, dz); continue; } // flat ledge roof where the tier steps in
    const out = m - R; // 1..3 blocks beyond the wall
    const h = corner ? top + out - 1 : top + 2 - out; // eaves drop away from the wall; corners sweep up
    PO(m === outer || corner ? "calcite" : "deepslate_tiles", dx, h, dz);
    if (!corner && out < 3) PO("deepslate_tile_slab", dx, h - 1, dz);
  }
  if (peak) { // the crown: a gilded finial on the topmost roof
    const h = top + 1 + Math.round(outer * 0.75);
    PB("gold_block", 0, h + 1, 0, 0, h + 3, 0);
    PO("lantern", 0, h + 4, 0);
  }
  // ceiling lights
  for (let dx = -R + 3; dx <= R - 3; dx += 6) for (let dz = -R + 3; dz <= R - 3; dz += 6) PO("froglight", dx, top, dz);
}

function buildStair(st) {
  const { s, x, dir } = st;
  const y = SY(s);
  for (let k = 0; k < 14; k++) {
    const dz = stepZ(st, k);
    const level = (k + 1) / 2;
    for (let dx = x - 1; dx <= x + 1; dx++) {
      if (k >= 5) { PO("air", dx, y + 6, dz); PO("air", dx, y + 7, dz); } // the opening into the story above
      const full = Math.floor(level);
      if (full >= 1) PB("polished_andesite", dx, y + 1, dz, dx, y + full, dz);
      if (level % 1) PO("andesite_slab", dx, y + 1 + full, dz);
      if (y + 1 + Math.ceil(level) <= y + 5) PB("air", dx, y + 1 + Math.ceil(level), dz, dx, y + 5, dz);
      if (k >= 8) PB("air", dx, y + 8, dz, dx, y + 10, dz); // headroom where the climb rises into the story above
    }
  }
  // rails along the opening on the story above (open-plan stories have no maze walls to do it)
  const upper = SY(s + 1);
  for (let k = 5; k < 13; k++) for (const dx of [x - 2, x + 2]) PO("dark_oak_fence", dx, upper + 1, stepZ(st, k));
  PO("dark_oak_fence", x - 1, upper + 1, stepZ(st, 4)); PO("dark_oak_fence", x, upper + 1, stepZ(st, 4)); PO("dark_oak_fence", x + 1, upper + 1, stepZ(st, 4));
}

function buildMazeStory(st) {
  const { s, R, y } = st;
  buildMaze(s);
  for (let dx = -(R - 1); dx <= R - 1; dx++) for (let dz = -(R - 1); dz <= R - 1; dz++) {
    if (!mazeWall(s, dx, dz)) continue;
    const post = (dx + st.M) % 4 === 0 && (dz + st.M) % 4 === 0;
    for (let h = 1; h <= 5; h++) PO(post ? "dark_oak_log" : h === 1 ? "dark_oak_planks" : h === 5 ? "mangrove_planks" : "white_concrete", dx, y + h, dz);
  }
}

function buildHub(st) {
  const y = st.y;
  // tatami-floored hall with a red carpet from the door to Sayo's shrine
  PB("birch_planks", -20, y, -20, 20, y, 20);
  PB("red_wool", -1, y, -26, 1, y, 29);
  for (const [dx, dz] of [[-12, -12], [12, -12], [-12, 12], [12, 12], [-12, 0], [12, 0]]) PB("mangrove_log", dx, y + 1, dz, dx, y + 5, dz);
  // Sayo's shrine at the north end
  PB("red_concrete", -4, y + 1, -26, -4, y + 4, -26); PB("red_concrete", 4, y + 1, -26, 4, y + 4, -26);
  PB("polished_blackstone", -5, y + 5, -26, 5, y + 5, -26);
  PO("gold_block", 0, y + 1, -28);
  PO("infusion_table", 6, y + 1, -24); PO("soul_lantern", 7, y + 1, -25); // an Infusion Table beside Sayo's shrine
  NPC_SPOTS["ponce:npc_shrine"] = { x: C.x + 0.5, y: y + 1, z: C.z - 23.5 };
  // Bram's corner (west), Pip's kitchen (east), Wren's stall (south-east)
  PO("forge", -20, y + 1, -8); PO("anvil", -20, y + 1, -10); PO("furnace", -22, y + 1, -8);
  NPC_SPOTS["ponce:npc_smith"] = { x: C.x - 17.5, y: y + 1, z: C.z - 7.5 };
  PO("pot", 20, y + 1, -8); PO("barrel", 22, y + 1, -8); PO("campfire", 22, y + 1, -10);
  NPC_SPOTS["ponce:npc_cook"] = { x: C.x + 17.5, y: y + 1, z: C.z - 7.5 };
  for (const [dx, dz] of [[0, 0], [3, 0], [0, 2], [3, 2]]) PB("dark_oak_fence", 12 + dx, y + 1, 18 + dz, 12 + dx, y + 2, 18 + dz);
  PB("red_wool", 12, y + 3, 18, 15, y + 3, 20);
  PB("barrel", 13, y + 1, 18, 14, y + 1, 18);
  NPC_SPOTS["ponce:npc_merchant"] = { x: C.x + 13.5, y: y + 1, z: C.z + 19.5 };
  for (const [dx, dz] of [[-6, 26], [6, 26], [-25, -25], [25, -25]]) { PB("bricks", dx, y + 1, dz, dx, y + 2, dz); PO("lantern", dx, y + 3, dz); }
}

function buildHall(st) {
  const { y, R, role } = st;
  const shafts = shaftCells(st.s);
  for (let dx = -R + 4; dx <= R - 4; dx += 8) for (let dz = -R + 4; dz <= R - 4; dz += 8) {
    if (Math.abs(dx) < 6 && Math.abs(dz) < 6) continue;
    if (shafts.some((sx) => Math.abs(dx - sx) <= 3 && Math.abs(dz) <= 9)) continue; // keep the stairwells clear
    PB(role === "kappa" ? "mossy_bricks" : "mangrove_log", dx, y + 1, dz, dx, y + 5, dz);
  }
  if (role === "kitsune") { // a fox shrine: red seal ringed in white, blue foxfire lanterns
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const r = Math.hypot(dx, dz);
      if (r <= 3.3) PO(r <= 1.2 ? "gold_block" : r <= 2.3 ? "red_concrete" : "calcite", dx, y, dz);
    }
    for (const [dx, dz] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) { PO("bricks", dx, y + 1, dz); PO("soul_lantern", dx, y + 2, dz); }
  }
  if (role === "kappa") { // a shallow pool with a mossy island in the middle
    for (let dx = -8; dx <= 8; dx++) for (let dz = -8; dz <= 8; dz++) {
      const r = Math.hypot(dx, dz);
      if (r <= 8.3) PO(r <= 2.3 ? "mossy_bricks" : "water", dx, y, dz);
    }
    PO("lily", 5, y + 1, 4); PO("lily", -4, y + 1, -5);
  }
  if (role === "tengu") { // a mountain shrine: gravel, bamboo, an open sky-well above the seal
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) PO(Math.hypot(dx, dz) <= 1.5 ? "chiseled" : "gravel", dx, y, dz);
    for (const [dx, dz] of [[-12, -3], [-12, 3], [12, -3], [12, 3]]) PB("bamboo", dx, y + 1, dz, dx, y + 5, dz);
  }
  if (role === "oni") { // the throne room: a red carpet to the seal, a black throne before the gate, four oil lanterns
    PB("red_wool", -1, y, -R + 2, 1, y, R - 1);
    for (let dx = -2; dx <= 2; dx++) for (let dz = 1; dz <= 3; dz++) PO("polished_blackstone", dx, y, dz);
    PO("gold_block", 0, y, 2);
    for (const l of LANTERNS) { PB("polished_blackstone", l.x - C.x, y + 1, l.z - C.z, l.x - C.x, y + 1, l.z - C.z); PO("campfire", l.x - C.x, y + 2, l.z - C.z); }
    // the Stair Gate in the north wall
    for (const dx of [-3, 3]) PB("red_concrete", dx, y + 1, GATE.z - C.z, dx, y + 5, GATE.z - C.z);
    PB("stair_gate", -2, y + 1, GATE.z - C.z, 2, y + 4, GATE.z - C.z);
    PB("polished_blackstone", -3, y + 5, GATE.z - C.z, 3, y + 5, GATE.z - C.z);
  }
}

function buildPalace() {
  buildTerrace();
  for (const st of STORIES) {
    buildStory(st);
    if (st.role === "maze") buildMazeStory(st);
    else if (st.role === "hub") buildHub(st);
    else buildHall(st);
  }
  for (const st of STORIES) { const up = stairOf(st.s); if (up) buildStair(up); }
}

function buildGardens() {
  // The courtyard below the stair, a path with torii gates, stone lanterns along it
  for (let x = -PLAZA.r; x <= PLAZA.r; x++) for (let z = -PLAZA.r; z <= PLAZA.r; z++) {
    if (Math.hypot(x, z) <= PLAZA.r) P(hash(x, z, 631) < 0.3 ? "andesite" : "gravel", PLAZA.x + x, GROUND, PLAZA.z + z);
  }
  for (let dz = TERRACE + 17; dz < 74 - PLAZA.r + 1; dz++) for (let dx = -2; dx <= 2; dx++) PO("gravel", dx, GROUND, dz);
  for (const dz of [62, 92]) { // torii gates: two pillars, a tie beam, and a black top beam with upturned ends
    for (const dx of [-3, 3]) PB("red_concrete", dx, GROUND + 1, dz, dx, GROUND + 6, dz);
    PB("red_concrete", -4, GROUND + 5, dz, 4, GROUND + 5, dz); // the nuki (tie beam), poking through the pillars
    PB("polished_blackstone", -4, GROUND + 7, dz, 4, GROUND + 7, dz); // the kasagi (top beam)
    for (const dx of [-5, 5]) PO("polished_blackstone", dx, GROUND + 7, dz);
    for (const dx of [-6, 6]) PO("polished_blackstone", dx, GROUND + 8, dz); // upturned ends
  }
  for (let dz = TERRACE + 20; dz <= 100; dz += 8) for (const dx of [-4, 4]) { // stone lanterns
    if (dz > 60 && dz < 64) continue;
    PO("bricks", dx, GROUND + 1, dz); PO("andesite_slab", dx, GROUND + 2, dz); PO("lantern", dx, GROUND + 3, dz);
  }
}

buildPalace();
buildGardens();

const OPS_BY_CHUNK = new Map();
for (const op of OPS) {
  const key = `${op[2] >> 4},${op[4] >> 4}`;
  if (!OPS_BY_CHUNK.has(key)) OPS_BY_CHUNK.set(key, []);
  OPS_BY_CHUNK.get(key).push(op);
}

// ---------- Cherry trees, bamboo, outcrops ----------

const CELL = 7;
const nearFeature = (x, z) => cheb(x, z) <= TERRACE + 8 || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 4 || (Math.abs(x - C.x) <= 7 && z > C.z);

function treeInCell(gx, gz) {
  const x = gx * CELL + Math.floor(hash(gx, gz, 641) * CELL);
  const z = gz * CELL + Math.floor(hash(gx, gz, 643) * CELL);
  if (!onIsland(x, z) || dist(x, z) > edgeAt(x, z) - 5 || nearFeature(x, z) || isWater(x, z)) return undefined;
  const grove = fbm(x, z, 45, 647);
  const roll = hash(gx, gz, 649);
  if (grove > 0.6 && roll < 0.7) return { x, z, kind: "bamboo", height: 6 + Math.floor(hash(gx, gz, 651) * 6) };
  if (roll > 0.35) return undefined;
  return { x, z, kind: "cherry", height: 5 + Math.floor(hash(gx, gz, 653) * 3) };
}

function treeOps(t, out) {
  const y0 = surfaceY(t.x, t.z) + 1;
  if (t.kind === "bamboo") { // a little clump of stalks
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [-1, 1]]) out.push(["f", "bamboo", t.x + dx, y0, y0 + t.height - Math.abs(dx + dz), t.z + dz]);
    return;
  }
  const top = y0 + t.height - 1;
  for (const [dy, r] of [[-1, 3], [0, 3], [1, 2], [2, 1]]) { // a wide, flat cherry crown
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.hypot(dx, dz) > r + 0.4) continue;
      out.push(["s", "cherry_leaves", t.x + dx, top + dy, t.z + dz]);
    }
  }
  out.push(["f", "cherry_log", t.x, y0, top, t.z]);
  out.push(["s", "cherry_log", t.x + 1, top - 1, t.z]); // a crooked branch
}

const ROCK_CELL = 18;

function outcropInCell(bx, bz) {
  if (hash(bx, bz, 661) > 0.55) return undefined;
  const x = bx * ROCK_CELL + 3 + Math.floor(hash(bx, bz, 663) * (ROCK_CELL - 6));
  const z = bz * ROCK_CELL + 3 + Math.floor(hash(bx, bz, 667) * (ROCK_CELL - 6));
  if (!onIsland(x, z) || dist(x, z) > edgeAt(x, z) - 8 || nearFeature(x, z) || isWater(x, z) || dist(x, z) < 70) return undefined;
  const roll = hash(bx, bz, 669);
  const ore = roll < 0.4 ? "tamahagane_node" : roll < 0.55 ? "stormsteel_node" : roll < 0.7 ? "glimmer_silver_node" : undefined;
  return { x, z, r: 2 + Math.floor(hash(bx, bz, 671) * 2), h: 2 + Math.floor(hash(bx, bz, 673) * 2), ore };
}

function outcropOps(o, out) {
  let placed = false;
  for (let dx = -o.r; dx <= o.r; dx++) for (let dz = -o.r; dz <= o.r; dz++) {
    const rr = Math.hypot(dx, dz);
    if (rr > o.r + 0.3) continue;
    const g = surfaceY(o.x + dx, o.z + dz);
    const h = Math.max(1, Math.round(o.h * (1 - rr / (o.r + 1))));
    for (let y = 1; y <= h; y++) out.push(["s", hash(o.x + dx, o.z + dz, 677 + y) < 0.35 ? "mossy" : "stone", o.x + dx, g + y, o.z + dz]);
    if (o.ore && !placed && rr > 0.5 && rr < 1.6) { out.push(["s", o.ore, o.x + dx, g + h, o.z + dz]); placed = true; }
  }
}

// ---------- Chunks ----------

export function chunkHasIsland(cx, cz) {
  return Math.hypot(cx * 16 + 8 - C.x, cz * 16 + 8 - C.z) < FLOOR.radius + 16;
}

const FLOWERS = ["pink_petals", "azure_bluet", "oxeye_daisy", "poppy"];

export function chunkOps(cx, cz) {
  const ops = [];
  const x0 = cx * 16, z0 = cz * 16;
  for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) {
    if (!onIsland(x, z)) continue;
    const top = surfaceY(x, z);
    const bottom = undersideY(x, z, top);
    ops.push(["f", "stone", x, bottom, top - 4, z]);
    if (cheb(x, z) <= TERRACE) { ops.push(["f", "bricks", x, top - 3, top - 1, z]); continue; } // the terrace is solid stone
    ops.push(["f", "dirt", x, top - 3, top - 1, z]);
    if (top < POND) {
      ops.push(["s", "dirt", x, top, z]);
      ops.push(["f", "water", x, top + 1, POND, z]);
      if (hash(x, z, 681) < 0.04) ops.push(["s", "lily", x, POND + 1, z]);
      continue;
    }
    ops.push(["s", "grass", x, top, z]);
    if (nearFeature(x, z) || pathDistance(x, z) === 0) continue;
    const r = hash(x, z, 683);
    if (r < 0.06) ops.push(["s", FLOWERS[Math.floor(hash(x, z, 685) * FLOWERS.length)], x, top + 1, z]);
    else if (r < 0.3) ops.push(["s", "short_grass", x, top + 1, z]);
  }
  for (const op of OPS_BY_CHUNK.get(`${cx},${cz}`) ?? []) ops.push(op);
  const inChunk = (op) => (op[2] >> 4) === cx && (op[op[0] === "f" ? 5 : 4] >> 4) === cz;
  const features = [];
  for (let bx = Math.floor((x0 - 4) / ROCK_CELL); bx <= Math.floor((x0 + 19) / ROCK_CELL); bx++)
    for (let bz = Math.floor((z0 - 4) / ROCK_CELL); bz <= Math.floor((z0 + 19) / ROCK_CELL); bz++) {
      const o = outcropInCell(bx, bz);
      if (o) outcropOps(o, features);
    }
  for (let gx = Math.floor((x0 - 4) / CELL); gx <= Math.floor((x0 + 19) / CELL); gx++)
    for (let gz = Math.floor((z0 - 4) / CELL); gz <= Math.floor((z0 + 19) / CELL); gz++) {
      const t = treeInCell(gx, gz);
      if (t) treeOps(t, features);
    }
  for (const op of features) if (inChunk(op)) ops.push(op);
  return ops;
}

export const CHUNK_BOUNDS = {
  min: { x: (C.x - FLOOR.radius - 16) >> 4, z: (C.z - FLOOR.radius - 16) >> 4 },
  max: { x: (C.x + FLOOR.radius + 16) >> 4, z: (C.z + FLOOR.radius + 16) >> 4 },
};

export function isOnFloor(loc) {
  return onIsland(Math.floor(loc.x), Math.floor(loc.z)) && loc.y > BASE - 60 && loc.y < BASE + 120;
}

/** For tests: is the maze cell grid of story s connected from its way in to its way up? */
export function mazeInfo(s) {
  return MAZES.get(s);
}
export { mazeWall, stairOf, stepZ };
