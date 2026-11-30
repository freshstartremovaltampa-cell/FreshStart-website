// Floor 8 generator: the Shining Lake. A giant lake ringed by wooded shores; in its middle, on a rocky
// islet, a white castle with blue-roofed towers (the floor's town), joined to the south shore by a long
// arched bridge. Across the water to the north lies a small island with a ruined chapel: the way down
// into the Drowned Halls (a flooded dungeon) and, below them, the Serpent's Grotto, a domed cavern of
// pools where Thalassa, the Lake Serpent, guards the next Stair Gate. Ferries link the castle and the island.
// Same interface as the other floor modules, plus storyAt / interiorSpawn for the dungeon. Pure code.

import { directionText, fbm, hash, smooth, valueNoise } from "./floor1_gen.js";

export { directionText };

export const FLOOR = {
  id: 8,
  name: "Lake Castle",
  title: "the Shining Lake",
  center: { x: 0, z: 20000 },
  base: 200,
  radius: 280,
  townRadius: 46,
};

const C = FLOOR.center;
const BASE = FLOOR.base;
export const WATER = BASE + 2; // the lake's surface
const TOWN_R = FLOOR.townRadius;
const TOWN_Y = BASE + 5; // the castle islet's top

const dist = (x, z) => Math.hypot(x - C.x, z - C.z);
function edgeAt(x, z) {
  const a = Math.atan2(z - C.z, x - C.x);
  return FLOOR.radius * (0.9 + 0.1 * valueNoise(Math.cos(a) * 60, Math.sin(a) * 60, 24, 903));
}
/** Where the lake ends and the shore begins, by angle. */
function shoreAt(x, z) {
  const a = Math.atan2(z - C.z, x - C.x);
  return edgeAt(x, z) - 55 - 25 * valueNoise(Math.cos(a) * 40 + 7, Math.sin(a) * 40, 12, 905);
}
export const onIsland = (x, z) => dist(x, z) <= edgeAt(x, z);
export const inTown = (x, z) => dist(x, z) <= TOWN_R;

// ---------- The dungeon island ----------

export const ISLE = { x: C.x, z: C.z - 150, r: 30 };
const ISLE_Y = BASE + 5;
const isleDist = (x, z) => Math.hypot(x - ISLE.x, z - ISLE.z);
export const HALL_Y = BASE - 8; // floor of the Drowned Halls
export const CAVE_Y = BASE - 26; // floor of the Serpent's Grotto
const CAVE_R = 22;
const ROOM = 13; // spacing of the halls' 3x3 rooms
export const ARENA = { x: ISLE.x, z: ISLE.z, y: CAVE_Y, radius: CAVE_R };
export const arenaDistance = (x, z) => Math.hypot(x - ARENA.x, z - ARENA.z);
export const GATE = { x: ISLE.x, y: CAVE_Y + 1, z: ISLE.z - CAVE_R + 1 };
/** The Grotto's pools: the serpent surfaces in one of these. [0] is the center. */
export const POOLS = [{ x: ISLE.x, z: ISLE.z }, ...[0, 90, 180, 270].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: ISLE.x + Math.round(Math.cos(a) * 11), z: ISLE.z + Math.round(Math.sin(a) * 11) };
})].map((p) => ({ ...p, y: CAVE_Y, r: 3 }));
/** Raised stone platforms in the Grotto: above the reach of the serpent's tidal surge. */
export const PILLARS = [30, 150, 210, 330].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: ISLE.x + Math.round(Math.cos(a) * 17), z: ISLE.z + Math.round(Math.sin(a) * 17), top: CAVE_Y + 4 };
});
const caveHeight = (r) => (r > CAVE_R ? 0 : Math.round(6 + 8 * Math.sqrt(Math.max(0, 1 - (r / (CAVE_R + 1)) ** 2))));

/** The part of the dungeon a location is in: 0 the Drowned Halls, 1 the Serpent's Grotto (no creatures spawn there). */
export function storyAt(loc) {
  const d = isleDist(loc.x, loc.z);
  if (d <= 22 && loc.y >= HALL_Y && loc.y <= HALL_Y + 6) return 0;
  if (d <= CAVE_R + 1 && loc.y >= CAVE_Y - 4 && loc.y <= CAVE_Y + 15) return 1;
  return undefined;
}

const ROOMS = [];
for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) ROOMS.push({ x: ISLE.x + gx * ROOM, z: ISLE.z + gz * ROOM, gx, gz });

/** A spot for a creature in the Drowned Halls: in a room 8-24 blocks from the player. */
export function interiorSpawn(story, loc) {
  if (story !== 0) return undefined;
  const ok = ROOMS.filter((r) => { const d = Math.hypot(r.x - loc.x, r.z - loc.z); return d >= 8 && d <= 24 && !(r.gx === 0 && r.gz === 0); });
  if (!ok.length) return undefined;
  const r = ok[Math.floor(Math.random() * ok.length)];
  const dx = r.gx === 1 && r.gz === 1 ? 3 : Math.floor(Math.random() * 7) - 3; // keep clear of the stair down
  return { x: r.x + dx + 0.5, y: HALL_Y + 1, z: r.z + (Math.floor(Math.random() * 7) - 3) + 0.5 };
}

// ---------- Terrain ----------

function lakeBottom(x, z) {
  const toLand = Math.min(shoreAt(x, z) - dist(x, z), dist(x, z) - TOWN_R - 6, isleDist(x, z) - ISLE.r - 6);
  return WATER - 2 - Math.round(8 * smooth(Math.min(1, Math.max(0, toLand / 22)))) + Math.round((valueNoise(x, z, 14, 907) - 0.5) * 2);
}

function terrainY(x, z) {
  const d = dist(x, z);
  if (d <= TOWN_R) return TOWN_Y;
  if (d <= TOWN_R + 6) return Math.round(TOWN_Y + (lakeBottom(x, z) - TOWN_Y) * smooth((d - TOWN_R) / 6)); // the islet's rocky skirt
  const di = isleDist(x, z);
  if (di <= ISLE.r) return ISLE_Y + (di < ISLE.r - 6 && di > 9 ? Math.round((fbm(x, z, 20, 909) - 0.5) * 2) : 0);
  if (di <= ISLE.r + 6) return Math.round(ISLE_Y + (lakeBottom(x, z) - ISLE_Y) * smooth((di - ISLE.r) / 6));
  const s = shoreAt(x, z);
  if (d >= s) { // the shore: a sandy beach rising into wooded hills
    const up = d - s;
    return Math.round(WATER + 1 + Math.min(up * 0.25, 4) + Math.max(0, up - 16) * 0.12 + (fbm(x, z, 40, 911) - 0.45) * 8 * smooth(Math.min(1, up / 20)));
  }
  return lakeBottom(x, z);
}
export const surfaceY = terrainY;
export const isWater = (x, z) => onIsland(x, z) && terrainY(x, z) < WATER;

function undersideY(x, z, top) {
  const inner = Math.max(0, 1 - dist(x, z) / edgeAt(x, z));
  let u = Math.round(Math.min(top, WATER - 10) - (6 + Math.pow(inner, 1.3) * 40 * (0.65 + 0.35 * fbm(x, z, 20, 913))));
  if (isleDist(x, z) < ISLE.r + 8) u = Math.min(u, CAVE_Y - 8); // room for the dungeon under the island
  return u;
}

// ---------- The bridge ----------

const BRIDGE_END = Math.round(shoreAt(C.x, C.z + 200) + 8);
/** Distance from the bridge's center line (south from the castle gate), for trail-style checks. */
function bridgeDistance(x, z) {
  if (z < C.z + 26 || z > C.z + BRIDGE_END) return 99;
  return Math.abs(x - C.x);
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
const white = (x, y, z) => (hash(x, y, 915 + z) < 0.2 ? "quartz_bricks" : "quartz_block");

/** A round white tower with a conical blue roof and a gold finial. (cx, cz) absolute. */
function tower(cx, cz, r, y0, h, roofH) {
  for (let x = -r - 1; x <= r + 1; x++) for (let z = -r - 1; z <= r + 1; z++) {
    const d = Math.hypot(x, z);
    if (d > r + 0.5) continue;
    P("quartz_block", cx + x, y0, cz + z);
    for (let y = 1; y <= h; y++) {
      if (d > r - 0.7) P(y % 6 === 3 && (Math.abs(x) < 1 || Math.abs(z) < 1) ? "glass" : white(cx + x, y0 + y, cz + z), cx + x, y0 + y, cz + z);
      else P(y % 7 === 0 ? "oak_planks" : "air", cx + x, y0 + y, cz + z);
    }
  }
  for (let i = 0; i <= roofH; i++) { // the cone, in two blues, slightly flared at the eaves
    const rr = (r + 1.2) * (1 - i / roofH);
    for (let x = -r - 2; x <= r + 2; x++) for (let z = -r - 2; z <= r + 2; z++) {
      const d = Math.hypot(x, z);
      if (d <= rr + 0.5 && d > rr - 1.2) P(i % 3 === 2 ? "light_blue_concrete" : "blue_concrete", cx + x, y0 + h + 1 + i, cz + z);
    }
  }
  P("gold_block", cx, y0 + h + roofH + 2, cz);
  box("oak_fence", cx, y0 + h + roofH + 3, cz, cx, y0 + h + roofH + 4, cz);
  P("blue_wool", cx + 1, y0 + h + roofH + 4, cz);
}

export const NPC_SPOTS = {};

function buildCastle() {
  const Y = TOWN_Y, W = 26;
  // The courtyard: lawns, a cross of paths, a fountain
  for (let x = -W; x <= W; x++) for (let z = -W; z <= W; z++) {
    if (Math.abs(x) <= 2 || Math.abs(z - 6) <= 1) TP("path", x, Y, z);
  }
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    const r = Math.hypot(x, z);
    if (r > 3.2 && r <= 4.3) TP("quartz_block", x, Y + 1, z + 6);
    else if (r <= 3.2) TP("water", x, Y, z + 6);
  }
  TB("quartz_bricks", 0, Y, 6, 0, Y + 3, 6); TP("water", 0, Y + 4, 6);
  // Curtain walls: 12 high, 2 thick, with a wall walk and crenellations
  for (let i = -W; i <= W; i++) for (const [x, z] of [[i, -W], [i, W], [-W, i], [W, i]]) {
    const inner = [[x, z + (z < 0 ? 1 : -1)], [x + (x < 0 ? 1 : -1), z]];
    for (let y = 1; y <= 12; y++) TP(white(C.x + x, Y + y, C.z + z), x, Y + y, z);
    if (Math.abs(z) === W) TB("quartz_block", x, Y + 1, inner[0][1], x, Y + 12, inner[0][1]);
    if (Math.abs(x) === W) TB("quartz_block", inner[1][0], Y + 1, z, inner[1][0], Y + 12, z);
    if ((i + W) % 2 === 0) TP("quartz_block", x, Y + 13, z);
  }
  TB("air", -2, Y + 1, W - 1, 2, Y + 6, W); // the main gate (south)
  TB("air", -1, Y + 1, -W, 1, Y + 4, -W + 1); // the water gate (north)
  for (const [x, z] of [[-W, -W], [W, -W], [-W, W], [W, W]]) tower(C.x + x, C.z + z, 5, Y, 20, 12);
  for (const x of [-6, 6]) tower(C.x + x, C.z + W + 1, 3, Y, 16, 8);
  // The keep, with the great tower rising from its heart
  const k = { x1: -12, x2: 12, z1: -21, z2: -7 };
  for (let x = k.x1; x <= k.x2; x++) for (let z = k.z1; z <= k.z2; z++) {
    const edge = x === k.x1 || x === k.x2 || z === k.z1 || z === k.z2;
    TP("quartz_bricks", x, Y, z);
    for (let y = 1; y <= 16; y++) TP(edge ? (y % 5 === 3 && (x + z) % 3 === 0 ? "glass" : white(C.x + x, Y + y, C.z + z)) : y === 8 ? "oak_planks" : "air", x, Y + y, z);
    TP(edge && (x + z) % 2 === 0 ? "quartz_block" : edge ? "air" : "quartz_bricks", x, Y + 17, z);
  }
  TB("air", -1, Y + 1, k.z2, 1, Y + 4, k.z2); // keep door
  for (let z = k.z2 - 1; z >= k.z1 + 2; z--) TP("blue_wool", 0, Y, z); // a blue runner to the hall's end
  for (const [x, z] of [[-10, -19], [10, -19], [-10, -9], [10, -9]]) TP("lantern", x, Y + 1, z);
  tower(C.x, C.z - 14, 5, Y + 17, 18, 14);
  NPC_SPOTS["ponce:npc_knight"] = { x: C.x + 0.5, y: Y + 1, z: C.z - 17.5 };
  // Market stalls, the smith's forge and the cook's pot in the courtyard
  for (const [sx, sz, wool] of [[8, 14, "blue_wool"], [-12, 14, "light_blue_concrete"]]) {
    for (const [dx, dz] of [[0, 0], [3, 0], [0, 2], [3, 2]]) TB("oak_fence", sx + dx, Y + 1, sz + dz, sx + dx, Y + 2, sz + dz);
    TB(wool, sx, Y + 3, sz, sx + 3, Y + 3, sz + 2);
    TB("barrel", sx + 1, Y + 1, sz, sx + 2, Y + 1, sz);
  }
  NPC_SPOTS["ponce:npc_merchant"] = { x: C.x + 9.5, y: Y + 1, z: C.z + 15.5 };
  TP("forge", 18, Y + 1, 0); TP("anvil", 18, Y + 1, 3); TP("furnace", 18, Y + 1, -2);
  NPC_SPOTS["ponce:npc_smith"] = { x: C.x + 16.5, y: Y + 1, z: C.z + 1.5 };
  TP("pot", -18, Y + 1, 0); TP("campfire", -18, Y + 1, 1); TP("barrel", -18, Y + 1, -2);
  NPC_SPOTS["ponce:npc_cook"] = { x: C.x - 16.5, y: Y + 1, z: C.z + 1.5 };
  for (const [x, z] of [[-20, 20], [20, 20], [-20, -2], [20, -2]]) { TB("oak_fence", x, Y + 1, z, x, Y + 3, z); TP("lantern", x, Y + 4, z); }
  // The north dock, out from the water gate
  for (let z = -W - 2; z >= -TOWN_R - 12; z--) for (let x = -1; x <= 1; x++) { // a path, then a ramp down onto the planks
    const y = Math.max(WATER + 1, TOWN_Y - Math.max(0, -TOWN_R + 1 - z));
    TP(y === TOWN_Y ? "path" : "spruce_planks", x, y, z);
    TB("air", x, y + 1, z, x, y + 3, z);
  }
  for (let z = -TOWN_R; z >= -TOWN_R - 12; z -= 4) for (const x of [-2, 2]) TB("spruce_log", x, WATER - 4, z, x, WATER + 2, z);
  TP("lantern", -2, WATER + 3, -TOWN_R - 12); TP("lantern", 2, WATER + 3, -TOWN_R - 12);
  NPC_SPOTS["ponce:npc_ferryman"] = { x: C.x + 0.5, y: WATER + 2, z: C.z - TOWN_R - 9.5 };
}

function buildBridge() {
  const z0 = C.z + 27, z1 = C.z + BRIDGE_END;
  for (let z = z0; z <= z1; z++) {
    const ground = terrainY(C.x, z);
    if (ground >= TOWN_Y && z > C.z + TOWN_R + 6) break; // reached the shore
    for (let x = -2; x <= 2; x++) P("quartz_bricks", C.x + x, TOWN_Y, z);
    for (const x of [-3, 3]) { P("quartz_block", C.x + x, TOWN_Y, z); P("quartz_block", C.x + x, TOWN_Y + 1, z); }
    const k = (z - z0) % 12;
    if (k === 0) { // a pier down to the lake bed, with lamps on the parapet
      for (let x = -3; x <= 3; x++) box("quartz_bricks", C.x + x, ground, z, C.x + x, TOWN_Y - 1, z);
      for (const x of [-3, 3]) { P("oak_fence", C.x + x, TOWN_Y + 2, z); P("lantern", C.x + x, TOWN_Y + 3, z); }
    } else if (k === 1 || k === 11) {
      for (let x = -3; x <= 3; x++) P("quartz_block", C.x + x, TOWN_Y - 1, z);
    }
  }
}

function buildIsle() {
  const I = ISLE;
  // The ruined chapel over the stairway: broken white walls and two pillars
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
    const edge = Math.abs(x) === 5 || Math.abs(z) === 5;
    P("quartz_bricks", I.x + x, ISLE_Y, I.z + z);
    if (!edge || (Math.abs(x) <= 1 && z === 5)) continue;
    const h = 2 + Math.floor(hash(I.x + x, I.z + z, 917) * 5);
    for (let y = 1; y <= h; y++) P(hash(x, y, 919 + z) < 0.3 ? "mossy_bricks" : "quartz_bricks", I.x + x, ISLE_Y + y, I.z + z);
  }
  for (const x of [-3, 3]) box("quartz_block", I.x + x, ISLE_Y + 1, I.z + 6, I.x + x, ISLE_Y + 5, I.z + 6);
  // The south dock and the boatwright's hut
  for (let z = I.r - 2; z <= I.r + 10; z++) for (let x = -1; x <= 1; x++) {
    const y = Math.max(WATER + 1, ISLE_Y - Math.max(0, z - I.r));
    P("spruce_planks", I.x + x, y, I.z + z);
    box("air", I.x + x, y + 1, I.z + z, I.x + x, y + 3, I.z + z);
  }
  for (let z = I.r + 2; z <= I.r + 10; z += 4) for (const x of [-2, 2]) box("spruce_log", I.x + x, WATER - 4, I.z + z, I.x + x, WATER + 2, I.z + z);
  NPC_SPOTS["ponce:npc_boatwright"] = { x: I.x + 0.5, y: WATER + 2, z: I.z + I.r + 7.5 };
}

/** A spiral stair around a central pillar, going down from standing level yTop to yBottom. (cx, cz) absolute. */
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
function spiral(cx, cz, yTop, yBottom) {
  for (const [dx, dz] of RING) box("air", cx + dx, yBottom + 1, cz + dz, cx + dx, yTop + 3, cz + dz);
  box("quartz_bricks", cx, yBottom, cz, cx, yTop + 2, cz);
  for (let k = 1; k < yTop - yBottom; k++) {
    const [dx, dz] = RING[k % 8];
    P("quartz_bricks", cx + dx, yTop - k, cz + dz);
  }
  P("sea_lantern", cx, yTop + 3, cz);
}

function buildDungeon() {
  const I = ISLE;
  // ---- The Serpent's Grotto: a dome of rock over five pools ----
  for (let x = -CAVE_R - 3; x <= CAVE_R + 3; x++) for (let z = -CAVE_R - 3; z <= CAVE_R + 3; z++) {
    const r = Math.hypot(x, z);
    if (r > CAVE_R + 3) continue;
    box("dark_prismarine", I.x + x, CAVE_Y - 4, I.z + z, I.x + x, CAVE_Y, I.z + z);
    box("stone", I.x + x, CAVE_Y + 1, I.z + z, I.x + x, CAVE_Y + 16, I.z + z);
    const h = caveHeight(r);
    if (h > 0) box("air", I.x + x, CAVE_Y + 1, I.z + z, I.x + x, CAVE_Y + h, I.z + z);
    if (h > 0 && r < CAVE_R - 1) P(hash(I.x + x, I.z + z, 921) < 0.3 ? "prismarine" : "prismarine_bricks", I.x + x, CAVE_Y, I.z + z);
    if (h > 0 && hash(I.x + x, I.z + z, 923) < 0.03) P("sea_lantern", I.x + x, CAVE_Y + h + 1, I.z + z);
  }
  for (const p of POOLS) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const r = Math.hypot(x, z);
    if (r <= p.r) box("water", p.x + x, CAVE_Y - 3, p.z + z, p.x + x, CAVE_Y, p.z + z);
    else if (r <= p.r + 1) P("sea_lantern", p.x + x, CAVE_Y, p.z + z);
  }
  for (const pl of PILLARS) {
    box("prismarine_bricks", pl.x - 1, CAVE_Y + 1, pl.z - 1, pl.x + 1, pl.top, pl.z + 1);
    P("sea_lantern", pl.x, pl.top, pl.z);
    // steps up the side facing the center
    const sx = Math.sign(I.x - pl.x), sz = Math.sign(I.z - pl.z);
    for (let i = 1; i <= 3; i++) P("prismarine_bricks", pl.x + sx * (1 + i), pl.top - i, pl.z + sz);
  }
  // The Stair Gate in the north wall
  box("air", GATE.x - 3, CAVE_Y + 1, GATE.z - 1, GATE.x + 3, CAVE_Y + 8, GATE.z + 2);
  for (const dx of [-3, 3]) box("prismarine_bricks", GATE.x + dx, CAVE_Y + 1, GATE.z, GATE.x + dx, CAVE_Y + 7, GATE.z);
  box("sea_lantern", GATE.x - 3, CAVE_Y + 8, GATE.z, GATE.x + 3, CAVE_Y + 8, GATE.z);
  box("stair_gate", GATE.x - 2, CAVE_Y + 1, GATE.z, GATE.x + 2, CAVE_Y + 5, GATE.z);
  box("prismarine_bricks", GATE.x - 2, CAVE_Y + 6, GATE.z, GATE.x + 2, CAVE_Y + 7, GATE.z);

  // ---- The Drowned Halls: nine rooms joined by corridors ----
  box("bricks", I.x - 21, HALL_Y, I.z - 21, I.x + 21, HALL_Y + 6, I.z + 21);
  for (const r of ROOMS) {
    box("air", r.x - 4, HALL_Y + 1, r.z - 4, r.x + 4, HALL_Y + 5, r.z + 4);
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
      const k = hash(r.x + x, r.z + z, 925);
      P(k < 0.25 ? "mossy_bricks" : k < 0.35 ? "prismarine" : "bricks", r.x + x, HALL_Y, r.z + z);
    }
    for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { box("prismarine_bricks", r.x + x, HALL_Y + 1, r.z + z, r.x + x, HALL_Y + 5, r.z + z); P("sea_lantern", r.x + x, HALL_Y + 3, r.z + z); }
    if ((r.gx + r.gz) % 2 !== 0) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (Math.abs(x) + Math.abs(z) <= 3) P("water", r.x + x, HALL_Y, r.z + z); // flooded rooms
    if (r.gx === 1 && r.gz === -1) { P("chest", r.x - 3, HALL_Y + 1, r.z - 3); P("cobweb", r.x + 3, HALL_Y + 5, r.z + 3); }
    if (r.gx === -1 && r.gz === 1) { P("tamahagane_node", r.x - 4, HALL_Y + 2, r.z); P("stormsteel_node", r.x + 4, HALL_Y + 2, r.z + 1); }
    if (r.gx === -1 && r.gz === -1) { P("tamahagane_node", r.x, HALL_Y + 2, r.z - 4); P("glimmer_silver_node", r.x + 1, HALL_Y + 2, r.z + 4); }
    // corridors east and south to the next room
    if (r.gx < 1) box("air", r.x + 5, HALL_Y + 1, r.z - 1, r.x + ROOM - 5, HALL_Y + 3, r.z + 1);
    if (r.gz < 1) box("air", r.x - 1, HALL_Y + 1, r.z + 5, r.x + 1, HALL_Y + 3, r.z + ROOM - 5);
  }
  spiral(I.x, I.z, ISLE_Y, HALL_Y); // down from the chapel into the middle room
  spiral(I.x + ROOM, I.z + ROOM, HALL_Y, CAVE_Y); // and from the south-east room down into the Grotto
  for (const [dx, dz] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) P("oak_fence", I.x + ROOM + dx, HALL_Y + 1, I.z + ROOM + dz);
}

buildCastle();
buildBridge();
buildIsle();
buildDungeon();

export const ARRIVAL = { x: C.x + 0.5, y: TOWN_Y + 1, z: C.z + 18.5 };
export const LANDMARKS = [
  { name: "The Dungeon Isle (ferry from the north dock)", x: ISLE.x, z: ISLE.z },
  { name: "The White Bridge", x: C.x, z: C.z + 80 },
];

const OPS_BY_CHUNK = new Map();
for (const op of OPS) {
  const key = `${op[2] >> 4},${op[4] >> 4}`;
  if (!OPS_BY_CHUNK.has(key)) OPS_BY_CHUNK.set(key, []);
  OPS_BY_CHUNK.get(key).push(op);
}

// ---------- Shore woods and outcrops ----------

const CELL = 7;
function treeInCell(gx, gz) {
  const x = gx * CELL + Math.floor(hash(gx, gz, 931) * CELL), z = gz * CELL + Math.floor(hash(gx, gz, 933) * CELL);
  const d = dist(x, z);
  if (!onIsland(x, z) || d > edgeAt(x, z) - 5 || bridgeDistance(x, z) < 6) return undefined;
  const onShore = d > shoreAt(x, z) + 6, onIsle = isleDist(x, z) < ISLE.r - 8 && isleDist(x, z) > 9;
  if (!onShore && !onIsle) return undefined;
  if (hash(gx, gz, 935) > (fbm(x, z, 50, 937) > 0.5 ? 0.6 : 0.12)) return undefined;
  return { x, z, kind: hash(gx, gz, 939) < 0.55 ? "birch" : "oak", height: 5 + Math.floor(hash(gx, gz, 941) * 3) };
}
function treeOps(t, out) {
  const y0 = terrainY(t.x, t.z) + 1, top = y0 + t.height - 1;
  for (const [dy, r] of [[-2, 2], [-1, 2], [0, 1], [1, 1]]) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
    out.push(["s", `${t.kind}_leaves`, t.x + dx, top + dy, t.z + dz]);
  }
  out.push(["f", `${t.kind}_log`, t.x, y0, top, t.z]);
}

const ROCK_CELL = 24;
function outcropInCell(bx, bz) {
  if (hash(bx, bz, 943) > 0.5) return undefined;
  const x = bx * ROCK_CELL + 3 + Math.floor(hash(bx, bz, 945) * (ROCK_CELL - 6)), z = bz * ROCK_CELL + 3 + Math.floor(hash(bx, bz, 947) * (ROCK_CELL - 6));
  const d = dist(x, z);
  if (d < shoreAt(x, z) + 10 || d > edgeAt(x, z) - 8 || bridgeDistance(x, z) < 8) return undefined;
  const roll = hash(bx, bz, 949);
  const ore = roll < 0.25 ? "tamahagane_node" : roll < 0.5 ? "stormsteel_node" : roll < 0.65 ? "glimmer_silver_node" : undefined;
  return { x, z, r: 2 + Math.floor(hash(bx, bz, 951) * 2), h: 2 + Math.floor(hash(bx, bz, 953) * 2), ore };
}
function outcropOps(o, out) {
  let placed = false;
  for (let dx = -o.r; dx <= o.r; dx++) for (let dz = -o.r; dz <= o.r; dz++) {
    const rr = Math.hypot(dx, dz);
    if (rr > o.r + 0.3) continue;
    const g = terrainY(o.x + dx, o.z + dz), h = Math.max(1, Math.round(o.h * (1 - rr / (o.r + 1))));
    for (let y = 1; y <= h; y++) out.push(["s", hash(o.x + dx, o.z + dz, 955 + y) < 0.3 ? "mossy" : "stone", o.x + dx, g + y, o.z + dz]);
    if (o.ore && !placed && rr > 0.5 && rr < 1.6) { out.push(["s", o.ore, o.x + dx, g + h, o.z + dz]); placed = true; }
  }
}

// ---------- Chunks ----------

export function chunkHasIsland(cx, cz) {
  return Math.hypot(cx * 16 + 8 - C.x, cz * 16 + 8 - C.z) < FLOOR.radius + 16;
}

const FLOWERS = ["poppy", "dandelion", "cornflower", "oxeye_daisy", "azure_bluet", "blue_orchid"];

export function chunkOps(cx, cz) {
  const ops = [];
  const x0 = cx * 16, z0 = cz * 16;
  for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) {
    if (!onIsland(x, z)) continue;
    const top = terrainY(x, z);
    const bottom = undersideY(x, z, top);
    ops.push(["f", "stone", x, bottom, top - 4, z]);
    const d = dist(x, z);
    if (top < WATER) {
      ops.push(["f", "dirt", x, top - 3, top - 1, z]);
      ops.push(["s", hash(x, z, 957) < 0.5 ? "sand" : "gravel", x, top, z]);
      ops.push(["f", "water", x, top + 1, WATER, z]);
      if (hash(x, z, 959) < 0.004 && d > TOWN_R + 10) ops.push(["s", "lily", x, WATER + 1, z]);
      continue;
    }
    ops.push(["f", "dirt", x, top - 3, top - 1, z]);
    const skirt = (d > TOWN_R && d <= TOWN_R + 6) || (isleDist(x, z) > ISLE.r && isleDist(x, z) <= ISLE.r + 6);
    let surface = "grass";
    if (skirt) surface = hash(x, z, 961) < 0.4 ? "mossy" : "stone";
    else if (top <= WATER + 2 && d > TOWN_R) surface = "sand"; // the beaches
    else if (edgeAt(x, z) - d < 2) surface = "stone";
    ops.push(["s", surface, x, top, z]);
    if (surface === "grass" && d > TOWN_R + 2) {
      const r = hash(x, z, 963);
      if (r < 0.03) ops.push(["s", FLOWERS[Math.floor(hash(x, z, 965) * FLOWERS.length)], x, top + 1, z]);
      else if (r < 0.2) ops.push(["s", "short_grass", x, top + 1, z]);
    }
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
  return onIsland(Math.floor(loc.x), Math.floor(loc.z)) && loc.y > BASE - 60 && loc.y < BASE + 100;
}

/** The two ferry docks: the castle's north dock and the dungeon isle's south dock. */
export const FERRY = {
  castle: { x: C.x + 0.5, y: WATER + 2, z: C.z - TOWN_R - 8.5 },
  isle: { x: ISLE.x + 0.5, y: WATER + 2, z: ISLE.z + ISLE.r + 5.5 },
};

export { bridgeDistance as trailDistance };

/** The map page's lines for this floor. */
export function mapLines(p, open) {
  return [
    `§fYou are on §6Floor 8, ${FLOOR.title}§f.`,
    `§6${FLOOR.name}§7 (the white castle, town): ${inTown(p.x, p.z) ? "you're in the castle" : directionText(p, C)}`,
    `§bFerry§7: from the castle's north dock to the dungeon isle, ${directionText(p, FERRY.castle)}`,
    `§cThe Drowned Halls and the Serpent's Grotto§7: under the dungeon isle, ${directionText(p, ISLE)}`,
    `§dStair Gate§7: in the Grotto's north wall, ${open ? "§aopen to you" : "§csealed until the Lake Serpent falls"}`,
  ];
}
