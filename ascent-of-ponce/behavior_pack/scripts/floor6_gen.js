// Floor 6 generator: Hearthvale, the Heartland Kingdom. An intermission floor and a home base:
// no guardian and no hostile creatures. A larger island of rolling farmland: a walled market town
// with twelve cottages to claim as your home, the Great Forge and the Hearth & Kettle (a restaurant
// of cooking pots), a patchwork of walled crop fields, a deep terraced open-pit mine rich in every ore,
// a lake with a fishery and docks, and an old stone keep on a hill holding the Stair Gate onward.
// Same interface as the other floor modules, plus HOMES and FLOOR.intermission / FLOOR.peaceful. Pure code.

import { directionText, fbm, hash, smooth, trailBlend, TRAIL_BLEND, valueNoise } from "./floor1_gen.js";

export { directionText };

export const FLOOR = {
  id: 6,
  name: "Hearthvale",
  title: "Hearthvale, the Heartland Kingdom",
  center: { x: 0, z: -20000 },
  base: 200,
  radius: 320,
  townRadius: 64,
  intermission: true, // the Stair Gate onward is open from the moment you arrive
  peaceful: true, // no creatures spawn here
};

const C = FLOOR.center;
const BASE = FLOOR.base;
const GROUND = BASE + 2;
const TOWN_R = FLOOR.townRadius;
const TOWN_Y = GROUND + 1;
const WATER_Y = GROUND; // the lake's surface

const dist = (x, z) => Math.hypot(x - C.x, z - C.z);
const at = (angle, d) => ({ x: C.x + Math.round(Math.cos(angle) * d), z: C.z + Math.round(Math.sin(angle) * d) });

function edgeAt(x, z) {
  const a = Math.atan2(z - C.z, x - C.x);
  return FLOOR.radius * (0.9 + 0.1 * valueNoise(Math.cos(a) * 60, Math.sin(a) * 60, 24, 703));
}
export const onIsland = (x, z) => dist(x, z) <= edgeAt(x, z);
export const inTown = (x, z) => dist(x, z) <= TOWN_R;

// ---------- Landmarks ----------

export const KEEP = { ...at(-Math.PI / 2, 125), r: 18 };
export const MINE = { ...at(0, 175), r: 22 };
export const LAKE = { ...at(2.4, 160), r: 32 };
export const ARENA = { x: KEEP.x, z: KEEP.z, y: GROUND + 10, radius: KEEP.r }; // the keep's courtyard (no guardian)
export const GATE = { x: KEEP.x, y: GROUND + 11, z: KEEP.z - KEEP.r + 2 };
export const arenaDistance = (x, z) => Math.hypot(x - ARENA.x, z - ARENA.z);
const keepDist = (x, z) => Math.hypot(x - KEEP.x, z - KEEP.z);
const mineDist = (x, z) => Math.hypot(x - MINE.x, z - MINE.z);
const lakeDist = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z);
const KEEP_Y = ARENA.y;
const DOCK = (() => { // the dock juts into the lake from its eastern shore
  const dx = C.x - LAKE.x, dz = (LAKE.z) - LAKE.z, len = Math.hypot(dx, dz) || 1;
  return { x: LAKE.x + Math.round((dx / len) * (LAKE.r - 2)), z: LAKE.z + Math.round((dz / len) * (LAKE.r - 2)), dirX: -Math.sign(dx) || -1 };
})();

export const LANDMARKS = [
  { name: "The Deep Mine", x: MINE.x, z: MINE.z },
  { name: "Fishery", x: DOCK.x, z: DOCK.z },
  { name: "The Old Keep (Stair Gate)", x: KEEP.x, z: KEEP.z },
];

// ---------- Roads: straight kingdom roads between the town and the landmarks ----------

const SEG = [
  [{ x: C.x, z: C.z - TOWN_R }, { x: KEEP.x, z: KEEP.z + KEEP.r + 2 }],
  [{ x: C.x, z: C.z + TOWN_R }, { x: C.x, z: C.z + 290 }],
  [{ x: C.x + TOWN_R, z: C.z }, { x: MINE.x - MINE.r - 4, z: MINE.z }],
  [{ x: C.x - TOWN_R, z: C.z }, { x: C.x - 290, z: C.z }],
  [{ x: C.x, z: LAKE.z }, { x: DOCK.x + 6, z: LAKE.z }],
];

function segDist(x, z, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
  return Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
}
function roadDistance(x, z) {
  if (dist(x, z) < TOWN_R - 2) return 99;
  let best = 99;
  for (const [a, b] of SEG) best = Math.min(best, segDist(x, z, a, b));
  return best;
}

// ---------- Fields: a patchwork of walled plots (Voronoi cells around jittered seeds) ----------

const FCELL = 22;
const CROPS = ["wheat", "carrots", "potatoes", "beetroot", "wheat", "meadow"];
function plotSeed(gx, gz) {
  return { gx, gz, x: gx * FCELL + 3 + Math.floor(hash(gx, gz, 711) * (FCELL - 6)), z: gz * FCELL + 3 + Math.floor(hash(gx, gz, 713) * (FCELL - 6)) };
}
/** How far (x, z) is inside the farmland: negative outside it (town, roads, mine, lake, keep, the island's edge). */
function farmMargin(x, z) {
  const d = dist(x, z);
  return Math.min(roadDistance(x, z) - 3, d - (TOWN_R + 12), edgeAt(x, z) - 12 - d, mineDist(x, z) - (MINE.r + 10),
    lakeDist(x, z) - (LAKE.r + 6), keepDist(x, z) - (KEEP.r + 26));
}
const fieldCache = new Map();
/** The field a column belongs to, if any: { crop, level, rowsAlongX, seed, wall }. */
function fieldAt(x, z) {
  const ck = x * 100003 + z;
  if (fieldCache.has(ck)) return fieldCache.get(ck);
  let res;
  const m = farmMargin(x, z);
  if (m >= 0) {
    const gx = Math.floor(x / FCELL), gz = Math.floor(z / FCELL);
    let a, b, da = Infinity, db = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const sd = plotSeed(gx + i, gz + j), dd = (x - sd.x) ** 2 + (z - sd.z) ** 2;
      if (dd < da) { b = a; db = da; a = sd; da = dd; } else if (dd < db) { b = sd; db = dd; }
    }
    const sep = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const toEdge = (db - da) / (2 * sep); // distance to the boundary with the neighbouring plot
    if (hash(a.gx, a.gz, 717) < 0.88) {
      res = { crop: CROPS[Math.floor(hash(a.gx, a.gz, 721) * CROPS.length)], level: Math.round(rawHeight(a.x, a.z)),
        rowsAlongX: hash(a.gx, a.gz, 719) < 0.5, seed: a, wall: toEdge < 0.75 || m < 1 };
    }
  }
  if (fieldCache.size > 200000) fieldCache.clear();
  fieldCache.set(ck, res);
  return res;
}

// ---------- Terrain ----------

function rawHeight(x, z) {
  const hills = (fbm(x, z, 90, 701) - 0.45) * 9 + (valueNoise(x, z, 30, 707) - 0.5) * 3;
  const keepHill = 10 * smooth(Math.max(0, 1 - keepDist(x, z) / 60));
  return GROUND + hills + keepHill;
}

let rimY;
/** Mine depth below the rim by distance from its center: four terraces stepping down. */
function mineDepth(dm) {
  if (dm < 7) return 16;
  if (dm < 11) return 12;
  if (dm < 15) return 8;
  if (dm < 19) return 4;
  return 0;
}

function terrainY(x, z) {
  const d = dist(x, z);
  if (d <= TOWN_R + 2) return TOWN_Y;
  const dk = keepDist(x, z);
  if (dk <= KEEP.r + 2) return KEEP_Y;
  rimY ??= Math.round(Math.max(GROUND, Math.min(GROUND + 4, rawHeight(MINE.x, MINE.z))));
  const dm = mineDist(x, z);
  if (dm <= MINE.r) return rimY - mineDepth(dm);
  const dl = lakeDist(x, z);
  if (dl <= LAKE.r) return dl < LAKE.r - 4 ? WATER_Y - 4 : WATER_Y - 1 - Math.round((LAKE.r - dl) * 0.6);
  const field = fieldAt(x, z);
  if (field) return field.level;
  let h = rawHeight(x, z);
  if (dk < KEEP.r + 22) h = KEEP_Y + (h - KEEP_Y) * smooth((dk - KEEP.r - 2) / 20);
  if (dm < MINE.r + 12) h = rimY + (h - rimY) * smooth((dm - MINE.r) / 12);
  if (dl < LAKE.r + 10) h = Math.max(WATER_Y + 1, WATER_Y + 1 + (h - WATER_Y - 1) * smooth((dl - LAKE.r) / 10));
  if (d < TOWN_R + 24) h = TOWN_Y + (h - TOWN_Y) * smooth((d - TOWN_R - 2) / 22);
  return Math.round(h);
}

export function surfaceY(x, z) {
  let h = terrainY(x, z);
  const d = dist(x, z);
  if (d <= TOWN_R + 2 || keepDist(x, z) <= KEEP.r + 2 || mineDist(x, z) <= MINE.r || lakeDist(x, z) <= LAKE.r || fieldAt(x, z)) return h;
  const road = roadDistance(x, z);
  if (road < TRAIL_BLEND) h = trailBlend(x, z, h, road, terrainY);
  return Math.max(h, WATER_Y + 1);
}

export const isWater = (x, z) => lakeDist(x, z) <= LAKE.r && surfaceY(x, z) < WATER_Y;

function undersideY(x, z, top) {
  const inner = Math.max(0, 1 - dist(x, z) / edgeAt(x, z));
  return Math.round(Math.min(top, WATER_Y - 4) - (6 + Math.pow(inner, 1.3) * 50 * (0.65 + 0.35 * fbm(x, z, 22, 729))));
}

// ---------- Structures ----------

const OPS = [];
const P = (key, x, y, z) => OPS.push(["s", key, x, y, z]);
function box(key, x1, y1, z1, x2, y2, z2) {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++)
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++)
      for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) P(key, x, y, z);
}
const TP = (key, dx, y, dz) => P(key, C.x + dx, y, C.z + dz);
const TB = (key, dx1, y1, dz1, dx2, y2, dz2) => box(key, C.x + dx1, y1, C.z + dz1, C.x + dx2, y2, C.z + dz2);

export const NPC_SPOTS = {};
export const HOMES = [];

/** A timber hall with a stone footing and a pitched roof. Door in the middle of the given side. Returns the center. */
function hall(x1, z1, x2, z2, h, door, { wall = "spruce_planks", roof = "dark_oak_planks", floor = "oak_planks" } = {}) {
  const Y = TOWN_Y;
  TB(floor, x1, Y, z1, x2, Y, z2);
  for (let y = 1; y <= h; y++) {
    const k = y === 1 ? "cobble" : wall;
    for (let x = x1; x <= x2; x++) { TP(k, x, Y + y, z1); TP(k, x, Y + y, z2); }
    for (let z = z1; z <= z2; z++) { TP(k, x1, Y + y, z); TP(k, x2, Y + y, z); }
    for (const [x, z] of [[x1, z1], [x2, z1], [x1, z2], [x2, z2]]) TP("spruce_log", x, Y + y, z);
  }
  TB("air", x1 + 1, Y + 1, z1 + 1, x2 - 1, Y + h, z2 - 1);
  for (let x = x1 + 2; x < x2 - 1; x += 3) { TP("glass", x, Y + 2, z1); TP("glass", x, Y + 2, z2); }
  for (let z = z1 + 2; z < z2 - 1; z += 3) { TP("glass", x1, Y + 2, z); TP("glass", x2, Y + 2, z); }
  const mx = Math.round((x1 + x2) / 2), mz = Math.round((z1 + z2) / 2);
  const [dx, dz] = { n: [mx, z1], s: [mx, z2], w: [x1, mz], e: [x2, mz] }[door];
  for (const o of [-1, 0, 1]) {
    const [ox, oz] = door === "n" || door === "s" ? [dx + o, dz] : [dx, dz + o];
    TB("air", ox, Y + 1, oz, ox, Y + 3, oz);
  }
  // pitched roof along the longer side
  const alongX = x2 - x1 >= z2 - z1;
  const half = alongX ? Math.ceil((z2 - z1) / 2) + 1 : Math.ceil((x2 - x1) / 2) + 1;
  for (let i = 0; i <= half; i++) {
    if (alongX) {
      TB(roof, x1 - 1, Y + h + 1 + i, z1 - 1 + i, x2 + 1, Y + h + 1 + i, z1 - 1 + i);
      TB(roof, x1 - 1, Y + h + 1 + i, z2 + 1 - i, x2 + 1, Y + h + 1 + i, z2 + 1 - i);
      if (z2 + 1 - i - (z1 - 1 + i) > 1) { TB(wall, x1, Y + h + 1 + i, z1 + i, x1, Y + h + 1 + i, z2 - i); TB(wall, x2, Y + h + 1 + i, z1 + i, x2, Y + h + 1 + i, z2 - i); }
    } else {
      TB(roof, x1 - 1 + i, Y + h + 1 + i, z1 - 1, x1 - 1 + i, Y + h + 1 + i, z2 + 1);
      TB(roof, x2 + 1 - i, Y + h + 1 + i, z1 - 1, x2 + 1 - i, Y + h + 1 + i, z2 + 1);
      if (x2 + 1 - i - (x1 - 1 + i) > 1) { TB(wall, x1 + i, Y + h + 1 + i, z1, x2 - i, Y + h + 1 + i, z1); TB(wall, x1 + i, Y + h + 1 + i, z2, x2 - i, Y + h + 1 + i, z2); }
    }
  }
  for (const [lx, lz] of [[x1 + 1, z1 + 1], [x2 - 1, z1 + 1], [x1 + 1, z2 - 1], [x2 - 1, z2 - 1]]) TP("lantern", lx, Y + 1, lz);
  return { x: C.x + mx + 0.5, y: Y + 1, z: C.z + mz + 0.5 };
}

// A cottage, 9x9, with its door facing the given side. Local coords (lx, lz) in -4..4, door at (0, +4).
const FACE_T = {
  s: (lx, lz) => [lx, lz], n: (lx, lz) => [-lx, -lz], e: (lx, lz) => [lz, -lx], w: (lx, lz) => [-lz, lx],
};
const BED_DIR = { s: "bed_head_n", n: "bed_head_s", e: "bed_head_w", w: "bed_head_e" }; // the bed's head points away from the door

function cottage(id, cx, cz, face) {
  const T = (lx, lz) => { const [a, b] = FACE_T[face](lx, lz); return [cx + a, cz + b]; };
  const Y = TOWN_Y;
  const put = (key, lx, y, lz) => { const [x, z] = T(lx, lz); TP(key, x, Y + y, z); };
  for (let lx = -4; lx <= 4; lx++) for (let lz = -4; lz <= 4; lz++) {
    const edge = Math.abs(lx) === 4 || Math.abs(lz) === 4, corner = Math.abs(lx) === 4 && Math.abs(lz) === 4;
    put(edge ? "cobble" : "oak_planks", lx, 0, lz);
    for (let y = 1; y <= 4; y++) {
      if (!edge) { put("air", lx, y, lz); continue; }
      put(corner ? "oak_log" : y === 1 ? "cobble" : (y === 2 && (lx === 0 || lz === 0)) ? "glass" : (id % 3 === 0 ? "birch_planks" : id % 3 === 1 ? "spruce_planks" : "oak_planks"), lx, y, lz);
    }
  }
  put("air", 0, 1, 4); put("air", 0, 2, 4); // the doorway
  put("lantern", 0, 3, 5); put("oak_fence", 0, 4, 5); // a lamp over the door
  for (let i = 0; i <= 5; i++) for (let lx = -5; lx <= 5; lx++) { // a pitched roof
    put(id % 2 ? "spruce_planks" : "dark_oak_planks", lx, 5 + i, -5 + i);
    put(id % 2 ? "spruce_planks" : "dark_oak_planks", lx, 5 + i, 5 - i);
    if (5 - i - (-5 + i) > 1 && Math.abs(lx) === 4) for (let lz = -4 + i; lz <= 4 - i; lz++) put("oak_planks", lx, 5 + i, lz);
  }
  // Inside: a bed, two chests, a crafting table, a furnace, a barrel, a lantern, a rug
  put("bed_foot_" + BED_DIR[face].slice(-1), -2, 1, -2); put(BED_DIR[face], -2, 1, -3);
  put("chest", 2, 1, -3); put("chest", 3, 1, -1);
  put("crafting_table", 3, 1, 1); put("furnace", 3, 1, 2);
  put("barrel", -3, 1, 2); put("lantern", -3, 1, 0);
  put("red_carpet", 0, 1, 0); put("red_carpet", 0, 1, 1); put("red_carpet", -1, 1, 0); put("red_carpet", 1, 1, 0);
  const [ix, iz] = T(0, 1), [bx, bz] = T(-2, -2), [dx, dz] = T(0, 6);
  const compass = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"][Math.round(((Math.atan2(cz, cx) / Math.PI) * 4 + 8)) % 8];
  HOMES.push({ id, name: `Cottage ${id}`, where: `${compass} side of town`, inside: { x: C.x + ix + 0.5, y: Y + 1, z: C.z + iz + 0.5 },
    bed: { x: C.x + bx, y: Y + 1, z: C.z + bz }, door: { x: C.x + dx + 0.5, y: Y + 1, z: C.z + dz + 0.5 } });
}

function buildTown() {
  const Y = TOWN_Y;
  for (let x = -TOWN_R; x <= TOWN_R; x++) for (let z = -TOWN_R; z <= TOWN_R; z++) {
    const r = Math.hypot(x, z);
    if (r <= 12) TP(hash(C.x + x, C.z + z, 731) < 0.25 ? "cobble" : "bricks", x, Y, z);
    else if (r <= TOWN_R && (Math.abs(x) <= 2 || Math.abs(z) <= 2)) TP("path", x, Y, z);
    else if (r <= TOWN_R && Math.abs(r - 34) <= 1.5) TP("path", x, Y, z); // the ring street
  }
  // The fountain
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    const r = Math.hypot(x, z);
    if (r > 3.2 && r <= 4.3) TP("bricks", x, Y + 1, z);
    else if (r <= 3.2) TP("water", x, Y, z);
  }
  TB("bricks", 0, Y, 0, 0, Y + 3, 0); TP("water", 0, Y + 4, 0);
  // The Steward's Hall (north): claim a cottage here
  NPC_SPOTS["ponce:npc_steward"] = hall(-8, -34, 8, -22, 5, "s");
  TP("red_carpet", 0, Y + 1, -25); TP("red_carpet", 0, Y + 1, -26); TP("red_carpet", 0, Y + 1, -27);
  TB("bookshelf", -7, Y + 1, -33, -3, Y + 2, -33); TB("bookshelf", 3, Y + 1, -33, 7, Y + 2, -33);
  // The Great Forge (east): four forges, anvils, a quench trough, an Infusion Table
  hall(20, -9, 40, 9, 6, "w", { wall: "cobble", roof: "deepslate_tiles", floor: "polished_andesite" });
  for (const [fx, fz] of [[24, -7], [30, -7], [36, -7], [36, 7]]) { TP("forge", fx, Y + 1, fz); TP("anvil", fx, Y + 1, fz + (fz < 0 ? 2 : -2)); }
  for (let x = 26; x <= 34; x++) TP("water", x, Y, 6); // the quench trough
  TB("furnace", 38, Y + 1, -3, 38, Y + 1, 3);
  TP("infusion_table", 24, Y + 1, 7);
  NPC_SPOTS["ponce:npc_forgemaster"] = { x: C.x + 30.5, y: Y + 1, z: C.z + 0.5 };
  NPC_SPOTS["ponce:npc_smith"] = { x: C.x + 34.5, y: Y + 1, z: C.z - 3.5 };
  // The Hearth & Kettle (west): a restaurant of cooking pots and tables
  hall(-40, -9, -20, 9, 5, "e", { wall: "spruce_planks", roof: "spruce_planks", floor: "spruce_planks" });
  for (const [px, pz] of [[-38, -7], [-34, -7], [-30, -7], [-38, 7]]) { TP("pot", px, Y + 1, pz); TP("campfire", px + 1, Y + 1, pz); }
  for (const [tx, tz] of [[-30, 2], [-26, 2], [-26, -3], [-34, 3]]) { TP("oak_fence", tx, Y + 1, tz); TP("oak_pressure_plate", tx, Y + 2, tz); } // tables
  TB("barrel", -39, Y + 1, -2, -39, Y + 1, 2);
  NPC_SPOTS["ponce:npc_cook"] = { x: C.x - 34.5, y: Y + 1, z: C.z - 3.5 };
  // The market (south of the plaza)
  for (const [sx, sz, wool] of [[-9, 16, "red_wool"], [5, 16, "yellow_wool"], [-2, 22, "blue_wool"]]) {
    for (const [dx, dz] of [[0, 0], [3, 0], [0, 2], [3, 2]]) TB("oak_fence", sx + dx, Y + 1, sz + dz, sx + dx, Y + 2, sz + dz);
    TB(wool, sx, Y + 3, sz, sx + 3, Y + 3, sz + 2);
    TB("barrel", sx + 1, Y + 1, sz, sx + 2, Y + 1, sz);
  }
  NPC_SPOTS["ponce:npc_merchant"] = { x: C.x - 7.5, y: Y + 1, z: C.z + 17.5 };
  // Twelve cottages around the ring street, each with its door toward the plaza
  const angles = [25, 45, 65, 115, 135, 155, 205, 225, 245, 295, 315, 335];
  angles.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const cx = Math.round(Math.cos(a) * 46), cz = Math.round(Math.sin(a) * 46);
    const face = Math.abs(cx) > Math.abs(cz) ? (cx > 0 ? "w" : "e") : (cz > 0 ? "n" : "s");
    cottage(i + 1, cx, cz, face);
  });
  // Lamp posts along the streets and the town wall with four gates
  const inHall = (x, z) => (Math.abs(x) <= 9 && z >= -35 && z <= -21) || (Math.abs(x) >= 19 && Math.abs(x) <= 41 && Math.abs(z) <= 10);
  for (const r of [16, 28, 44, 56]) for (const [x, z] of [[3, r], [-3, -r], [r, -3], [-r, 3]]) { if (inHall(x, z)) continue; TB("oak_fence", x, Y + 1, z, x, Y + 3, z); TP("lantern", x, Y + 4, z); }
  for (let a = 0; a < 360; a += 0.35) {
    const rad = (a * Math.PI) / 180;
    const x = Math.round(Math.cos(rad) * TOWN_R), z = Math.round(Math.sin(rad) * TOWN_R);
    if (Math.abs(x) <= 3 || Math.abs(z) <= 3) continue;
    TB("bricks", x, Y + 1, z, x, Y + 3, z);
    if ((Math.round(a * 4) % 3) === 0) TP("bricks", x, Y + 4, z);
  }
}

function buildKeep() {
  const K = KEEP, Y = KEEP_Y;
  for (let x = -K.r; x <= K.r; x++) for (let z = -K.r; z <= K.r; z++) {
    const r = Math.hypot(x, z);
    if (r > K.r + 0.5) continue;
    P(hash(K.x + x, K.z + z, 741) < 0.2 ? "mossy" : "cobble", K.x + x, Y, K.z + z);
    if (r > K.r - 0.8 && !(Math.abs(x) <= 2 && z > 0)) box("bricks", K.x + x, Y + 1, K.z + z, K.x + x, Y + 4, K.z + z); // the curtain wall
  }
  // The tower: 11x11, 20 tall, with crenellations and a red banner on top
  for (let y = 1; y <= 20; y++) for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
    const edge = Math.abs(x) === 5 || Math.abs(z) === 5;
    P(edge ? (hash(x, y, 743 + z) < 0.15 ? "mossy_bricks" : "bricks") : y % 6 === 0 ? "spruce_planks" : "air", K.x + x, Y + y, K.z + z + 2);
  }
  box("air", K.x, Y + 1, K.z + 7, K.x, Y + 3, K.z + 7);
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if ((Math.abs(x) === 5 || Math.abs(z) === 5) && (x + z) % 2 === 0) P("bricks", K.x + x, Y + 21, K.z + z + 2);
  box("oak_fence", K.x, Y + 21, K.z + 2, K.x, Y + 25, K.z + 2); box("red_wool", K.x + 1, Y + 23, K.z + 2, K.x + 3, Y + 25, K.z + 2);
  // The Stair Gate in the courtyard's north wall
  for (const dx of [-3, 3]) box("bricks", K.x + dx, Y + 1, GATE.z, K.x + dx, Y + 7, GATE.z);
  box("chiseled", K.x - 3, Y + 8, GATE.z, K.x + 3, Y + 8, GATE.z);
  box("stair_gate", K.x - 2, Y + 1, GATE.z, K.x + 2, Y + 5, GATE.z);
  box("bricks", K.x - 2, Y + 6, GATE.z, K.x + 2, Y + 7, GATE.z);
}

/** The Deep Mine: an open pit stepping down in four terraces, every ore in its walls, richer the deeper. */
function buildMine() {
  const M = MINE;
  rimY ??= Math.round(Math.max(GROUND, Math.min(GROUND + 4, rawHeight(MINE.x, MINE.z))));
  const RINGS = [[19, ["ember_copper_node", "ironheart_node"]], [15, ["ironheart_node", "glimmer_silver_node"]],
    [11, ["glimmer_silver_node", "stormsteel_node"]], [7, ["stormsteel_node", "tamahagane_node"]]];
  for (const [rb, ores] of RINGS) {
    const innerFloor = rimY - mineDepth(rb - 0.5);
    const n = Math.round(rb * Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (Math.abs(Math.cos(a) + 1) < 0.08) continue; // keep the ladders' face clear (west)
      const x = M.x + Math.round(Math.cos(a) * (rb + 0.5)), z = M.z + Math.round(Math.sin(a) * (rb + 0.5));
      for (let row = 1; row <= 3; row++) if (hash(x, z, 751 + row) < 0.32) P(ores[Math.floor(hash(x, row, 757 + z) * 2)], x, innerFloor + row, z);
    }
    // ladders down each terrace face on the west side
    const lx = M.x - rb + 1;
    for (let y = innerFloor + 1; y <= innerFloor + 4; y++) P("ladder_east", lx, y, M.z);
  }
  for (let i = 0; i < 8; i++) { // tamahagane nodes on the pit floor
    const a = (i / 8) * Math.PI * 2 + 0.4;
    P("tamahagane_node", M.x + Math.round(Math.cos(a) * 3), rimY - 15, M.z + Math.round(Math.sin(a) * 3));
  }
  // The headframe over the pit, a rail line, lamp posts and crates on the rim; the foreman's shack
  for (const dz of [-3, 3]) box("dark_oak_log", M.x - M.r - 2, rimY + 1, M.z + dz, M.x - M.r - 2, rimY + 8, M.z + dz);
  box("dark_oak_planks", M.x - M.r - 2, rimY + 9, M.z - 3, M.x - M.r - 2, rimY + 9, M.z + 3);
  P("lantern", M.x - M.r - 2, rimY + 8, M.z);
  for (let a = 0; a < 360; a += 30) {
    const rad = (a * Math.PI) / 180;
    const x = M.x + Math.round(Math.cos(rad) * (M.r + 2)), z = M.z + Math.round(Math.sin(rad) * (M.r + 2));
    box("oak_fence", x, rimY + 1, z, x, rimY + 2, z); P("lantern", x, rimY + 3, z);
  }
  for (let dz = -12; dz <= 12; dz++) P("rail", M.x - M.r - 5, rimY + 1, M.z + dz);
  for (const dz of [-8, -6, 6, 8]) P("barrel", M.x - M.r - 7, rimY + 1, M.z + dz);
  const sx = M.x - M.r - 14, sz = M.z - 4;
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) {
    P("spruce_planks", sx + x, rimY, sz + z);
    const edge = x === 0 || x === 6 || z === 0 || z === 6;
    for (let y = 1; y <= 3; y++) P(edge ? "spruce_planks" : "air", sx + x, rimY + y, sz + z);
    P("dark_oak_planks", sx + x, rimY + 4, sz + z);
  }
  box("air", sx + 6, rimY + 1, sz + 3, sx + 6, rimY + 2, sz + 3);
  P("lantern", sx + 1, rimY + 1, sz + 1); P("chest", sx + 1, rimY + 1, sz + 5); P("barrel", sx + 2, rimY + 1, sz + 5);
  NPC_SPOTS["ponce:npc_foreman"] = { x: sx + 3.5, y: rimY + 1, z: sz + 3.5 };
}

/** The fishery: a dock into the lake and a fisher's shack on the shore. */
function buildFishery() {
  const D = DOCK, s = D.dirX; // s: the way the dock runs (into the lake)
  for (let i = 0; i < 16; i++) for (let w = -1; w <= 1; w++) {
    const x = D.x + s * i, z = D.z + w;
    P("spruce_planks", x, WATER_Y + 1, z);
    if (i % 4 === 0 && w !== 0) box("spruce_log", x, WATER_Y - 4, z, x, WATER_Y, z);
  }
  for (let i = 0; i < 16; i += 2) { P("oak_fence", D.x + s * i, WATER_Y + 2, D.z - 2); P("oak_fence", D.x + s * i, WATER_Y + 2, D.z + 2); }
  P("lantern", D.x + s * 15, WATER_Y + 2, D.z); P("barrel", D.x + s * 14, WATER_Y + 2, D.z + 1);
  NPC_SPOTS["ponce:npc_fisher"] = { x: D.x + s * 13 + 0.5, y: WATER_Y + 2, z: D.z + 0.5 };
  const sx = D.x - s * 9, sz = D.z - 3;
  const g = WATER_Y + 1;
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) {
    P("spruce_planks", sx + x * -s, g, sz + z);
    const edge = x === 0 || x === 5 || z === 0 || z === 5;
    for (let y = 1; y <= 3; y++) P(edge ? "spruce_planks" : "air", sx + x * -s, g + y, sz + z);
    P("spruce_planks", sx + x * -s, g + 4, sz + z);
  }
  box("air", sx, g + 1, sz + 2, sx, g + 2, sz + 2);
  P("barrel", sx + 2 * -s, g + 1, sz + 1); P("barrel", sx + 3 * -s, g + 1, sz + 1); P("lantern", sx + 4 * -s, g + 1, sz + 4);
}

buildTown();
buildKeep();
buildMine();
buildFishery();

export const ARRIVAL = { x: C.x + 0.5, y: TOWN_Y + 1, z: C.z + 8.5 };

const OPS_BY_CHUNK = new Map();
for (const op of OPS) {
  const key = `${op[2] >> 4},${op[4] >> 4}`;
  if (!OPS_BY_CHUNK.has(key)) OPS_BY_CHUNK.set(key, []);
  OPS_BY_CHUNK.get(key).push(op);
}

// ---------- Trees: orchards and copses between the fields ----------

const CELL = 8;
function treeInCell(gx, gz) {
  const x = gx * CELL + Math.floor(hash(gx, gz, 761) * CELL), z = gz * CELL + Math.floor(hash(gx, gz, 763) * CELL);
  const d = dist(x, z);
  if (!onIsland(x, z) || d < TOWN_R + 8 || d > edgeAt(x, z) - 5 || roadDistance(x, z) < 4 || fieldAt(x, z) || fieldAt(x + 2, z) || fieldAt(x - 2, z) || fieldAt(x, z + 2) || fieldAt(x, z - 2)) return undefined;
  if (mineDist(x, z) < MINE.r + 8 || lakeDist(x, z) < LAKE.r + 3 || keepDist(x, z) < KEEP.r + 6) return undefined;
  const copse = fbm(x, z, 60, 767);
  if (hash(gx, gz, 769) > (copse > 0.58 ? 0.6 : 0.05)) return undefined;
  const kind = hash(gx, gz, 771) < 0.6 ? "oak" : "birch";
  return { x, z, kind, height: 5 + Math.floor(hash(gx, gz, 773) * 3) };
}
function treeOps(t, out) {
  const y0 = surfaceY(t.x, t.z) + 1, top = y0 + t.height - 1;
  for (const [dy, r] of [[-2, 2], [-1, 2], [0, 1], [1, 1]]) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
    out.push(["s", `${t.kind}_leaves`, t.x + dx, top + dy, t.z + dz]);
  }
  out.push(["f", `${t.kind}_log`, t.x, y0, top, t.z]);
}

// ---------- Chunks ----------

export function chunkHasIsland(cx, cz) {
  return Math.hypot(cx * 16 + 8 - C.x, cz * 16 + 8 - C.z) < FLOOR.radius + 16;
}

const FLOWERS = ["poppy", "dandelion", "cornflower", "oxeye_daisy", "azure_bluet"];

export function chunkOps(cx, cz) {
  const ops = [];
  const x0 = cx * 16, z0 = cz * 16;
  for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) {
    if (!onIsland(x, z)) continue;
    const top = surfaceY(x, z);
    const bottom = undersideY(x, z, top);
    ops.push(["f", "stone", x, bottom, top - 4, z]);
    const dm = mineDist(x, z);
    if (dm <= MINE.r) { ops.push(["f", "stone", x, top - 3, top, z]); continue; } // bare stone in the pit
    ops.push(["f", "dirt", x, top - 3, top - 1, z]);
    if (lakeDist(x, z) <= LAKE.r && top < WATER_Y) {
      ops.push(["s", "dirt", x, top, z]);
      ops.push(["f", "water", x, top + 1, WATER_Y, z]);
      if (hash(x, z, 781) < 0.03) ops.push(["s", "lily", x, WATER_Y + 1, z]);
      continue;
    }
    const field = fieldAt(x, z);
    if (field) {
      if (field.wall) { ops.push(["s", "grass", x, top, z]); ops.push(["s", hash(x, z, 783) < 0.3 ? "mossy" : "cobble", x, top + 1, z]); continue; }
      if (field.crop === "meadow") { // a fenceless pasture of grass and wildflowers, with the odd hay bale
        ops.push(["s", "grass", x, top, z]);
        const r = hash(x, z, 785);
        if (r < 0.006) ops.push(["s", "hay", x, top + 1, z]);
        else if (r < 0.08) ops.push(["s", FLOWERS[Math.floor(hash(x, z, 793) * FLOWERS.length)], x, top + 1, z]);
        else if (r < 0.4) ops.push(["s", "short_grass", x, top + 1, z]);
        continue;
      }
      const row = field.rowsAlongX ? z - field.seed.z : x - field.seed.x;
      if (((row % 5) + 5) % 5 === 0) { ops.push(["s", "water", x, top, z]); continue; } // irrigation channel
      ops.push(["s", "farmland", x, top, z]);
      ops.push(["s", `${field.crop}_${4 + Math.floor(hash(x, z, 787) * 4)}`, x, top + 1, z]);
      continue;
    }
    const road = roadDistance(x, z);
    let surface = "grass";
    if (road < 1.8 && dist(x, z) > TOWN_R) surface = hash(x, z, 789) < 0.6 ? "path" : "coarse";
    ops.push(["s", surface, x, top, z]);
    if (surface === "grass" && dist(x, z) > TOWN_R + 3 && road > 2.5 && keepDist(x, z) > KEEP.r + 1) {
      const r = hash(x, z, 791);
      if (r < 0.04) ops.push(["s", FLOWERS[Math.floor(hash(x, z, 793) * FLOWERS.length)], x, top + 1, z]);
      else if (r < 0.25) ops.push(["s", "short_grass", x, top + 1, z]);
    }
  }
  for (const op of OPS_BY_CHUNK.get(`${cx},${cz}`) ?? []) ops.push(op);
  const inChunk = (op) => (op[2] >> 4) === cx && (op[op[0] === "f" ? 5 : 4] >> 4) === cz;
  const features = [];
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
  return onIsland(Math.floor(loc.x), Math.floor(loc.z)) && loc.y > BASE - 60 && loc.y < BASE + 90;
}

export { roadDistance as trailDistance, fieldAt, MINE as MINE_INFO };
