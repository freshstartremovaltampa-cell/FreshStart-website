// Floor 7 generator: the Canyon Badlands. Red-sand flats cut by trails, flat-topped mesas striped in
// bands of terracotta, cactus and dead brush, bleached fossil ribs, a palm-ringed oasis; the adobe
// town of Dustwell around its well; and the Scorpion's Hollow, a sunken sand bowl with three
// spring-fed pools, where Venomaw, the Sand Tyrant, guards the next gate.
// Same interface as the other floor modules. Pure code.

import { directionText, fbm, hash, smooth, trailBlend, TRAIL_BLEND, valueNoise } from "./floor1_gen.js";

export { directionText };

export const FLOOR = {
  id: 7,
  name: "Dustwell",
  title: "the Canyon Badlands",
  center: { x: -20000, z: 0 },
  base: 200,
  radius: 260,
  townRadius: 36,
};

const C = FLOOR.center;
const BASE = FLOOR.base;
const TOWN_R = FLOOR.townRadius;
const FLAT = BASE + 4; // the desert floor
const TOWN_Y = FLAT;

const dist = (x, z) => Math.hypot(x - C.x, z - C.z);

function edgeAt(x, z) {
  const a = Math.atan2(z - C.z, x - C.x);
  return FLOOR.radius * (0.88 + 0.12 * valueNoise(Math.cos(a) * 60, Math.sin(a) * 60, 24, 803));
}

export const onIsland = (x, z) => dist(x, z) <= edgeAt(x, z);
export const inTown = (x, z) => dist(x, z) <= TOWN_R;

// ---------- Trails (they wind through the canyons between the mesas) ----------

const ROAD_ANGLES = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
function trailAngle(k, d) {
  const wobble = d > TOWN_R ? (valueNoise(d, k * 50, 50, 811) - 0.5) * 0.5 * Math.min(1, (d - TOWN_R) / 40) : 0;
  return ROAD_ANGLES[k] + wobble;
}

const ARENA_D = 180;
export const ARENA = (() => {
  const a = trailAngle(0, ARENA_D - 26);
  return { x: C.x + Math.round(Math.cos(a) * ARENA_D), z: C.z + Math.round(Math.sin(a) * ARENA_D), y: BASE - 2, radius: 22 };
})();
export const GATE = { x: ARENA.x, y: ARENA.y + 1, z: ARENA.z - 24 };
export const arenaDistance = (x, z) => Math.hypot(x - ARENA.x, z - ARENA.z);

/** The Hollow's three spring-fed pools (centers). Standing in one washes the scorpion's venom out. */
export const OASES = [90, 210, 330].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { x: ARENA.x + Math.round(Math.cos(a) * 14), y: ARENA.y, z: ARENA.z + Math.round(Math.sin(a) * 14), r: 2.2 };
});

export function trailPoint(k, d) {
  const a = trailAngle(k, d);
  return { x: Math.round(C.x + Math.cos(a) * d), z: Math.round(C.z + Math.sin(a) * d) };
}

function roadDistance(x, z) {
  const d = dist(x, z);
  if (d < 12) return 99;
  let best = 99;
  ROAD_ANGLES.forEach((_, k) => {
    const a = trailAngle(k, d);
    const along = (x - C.x) * Math.cos(a) + (z - C.z) * Math.sin(a);
    if (along <= 0) return;
    if (k === 0 && along > ARENA_D - 26) return; // ends at the Scorpion's Hollow
    best = Math.min(best, Math.abs(-(x - C.x) * Math.sin(a) + (z - C.z) * Math.cos(a)));
  });
  return best;
}

// ---------- Landmarks ----------

export const OASIS = (() => { const a = 2.5, d = 120; return { x: C.x + Math.round(Math.cos(a) * d), z: C.z + Math.round(Math.sin(a) * d), r: 9 }; })();
export const FOSSIL = (() => { const a = 0.75, d = 140; return { x: C.x + Math.round(Math.cos(a) * d), z: C.z + Math.round(Math.sin(a) * d) }; })();
const oasisDistance = (x, z) => Math.hypot(x - OASIS.x, z - OASIS.z);
const fossilDistance = (x, z) => Math.hypot(x - FOSSIL.x, z - FOSSIL.z);

export const LANDMARKS = [
  { name: "Palm Oasis", x: OASIS.x, z: OASIS.z },
  { name: "The Great Fossil", x: FOSSIL.x, z: FOSSIL.z },
];

// ---------- Terrain ----------

/** How "mesa" a column is: 0 on the flats, rising past the cliff thresholds. Kept off the trails, town and landmarks. */
function mesaness(x, z) {
  const d = dist(x, z);
  let m = fbm(x, z, 75, 801) + (valueNoise(x, z, 18, 805) - 0.5) * 0.08;
  const clear = Math.min(
    smooth(Math.min(1, Math.max(0, (roadDistance(x, z) - 6) / 16))),
    smooth(Math.min(1, Math.max(0, (d - TOWN_R - 14) / 24))),
    smooth(Math.min(1, Math.max(0, (arenaDistance(x, z) - ARENA.radius - 12) / 18))),
    smooth(Math.min(1, Math.max(0, (oasisDistance(x, z) - OASIS.r - 20) / 16))),
    smooth(Math.min(1, Math.max(0, (fossilDistance(x, z) - 16) / 10))),
    smooth(Math.min(1, Math.max(0, (edgeAt(x, z) - d - 4) / 14))),
  );
  return m * (0.55 + 0.45 * clear) - (1 - clear) * 0.3;
}

/** Natural height: dunes on the flats, and stepped mesas with sheer sides. */
function rawHeight(x, z) {
  const dunes = Math.round((fbm(x, z, 26, 807) - 0.5) * 3);
  const m = mesaness(x, z);
  let h = FLAT + Math.max(-1, dunes);
  if (m > 0.56) h = FLAT + 12 + Math.round((m - 0.56) * 20);
  if (m > 0.65) h = FLAT + 24 + Math.round((m - 0.65) * 20);
  if (m > 0.73) h = FLAT + 34 + Math.round((m - 0.73) * 30);
  return h;
}

function terrainY(x, z) {
  const d = dist(x, z);
  if (d <= TOWN_R + 2) return TOWN_Y;
  const da = arenaDistance(x, z);
  if (da <= ARENA.radius + 3) return ARENA.y;
  let h = rawHeight(x, z);
  if (da < ARENA.radius + 16) h = Math.round(ARENA.y + (Math.min(h, FLAT + 2) - ARENA.y) * smooth((da - ARENA.radius - 3) / 13));
  const doa = oasisDistance(x, z);
  if (doa <= OASIS.r) return FLAT - 3;
  if (doa < OASIS.r + 3) return FLAT;
  if (d < TOWN_R + 10) h = Math.min(h, TOWN_Y + 1);
  return h;
}

export function surfaceY(x, z) {
  let h = terrainY(x, z);
  const d = dist(x, z), da = arenaDistance(x, z);
  if (d <= TOWN_R + 2 || da <= ARENA.radius + 3 || oasisDistance(x, z) <= OASIS.r + 3) return h;
  const road = roadDistance(x, z);
  if (road < TRAIL_BLEND) h = trailBlend(x, z, h, road, terrainY);
  return h;
}

const isOasisWater = (x, z) => oasisDistance(x, z) <= OASIS.r;

function steep(x, z, h) {
  return Math.max(Math.abs(surfaceY(x + 1, z) - h), Math.abs(surfaceY(x, z + 1) - h), Math.abs(surfaceY(x - 1, z) - h), Math.abs(surfaceY(x, z - 1) - h)) >= 3;
}

function undersideY(x, z, top) {
  const inner = Math.max(0, 1 - dist(x, z) / edgeAt(x, z));
  return Math.round(Math.min(top, ARENA.y - 2, FLAT - 4) - (6 + Math.pow(inner, 1.4) * 44 * (0.65 + 0.35 * fbm(x, z, 20, 819))));
}

/** Terracotta bands by height, the same across every mesa (with a little wobble), like real badlands. */
const BANDS = ["terracotta", "orange_terracotta", "terracotta", "red_terracotta", "yellow_terracotta", "terracotta", "white_terracotta",
  "orange_terracotta", "brown_terracotta", "terracotta", "red_terracotta", "light_gray_terracotta"];
export function bandAt(x, y, z) {
  const wobble = Math.round((valueNoise(x, z, 40, 821) - 0.5) * 3);
  return BANDS[(((Math.floor((y + wobble) / 2)) % BANDS.length) + BANDS.length) % BANDS.length];
}

// ---------- Structures ----------

const OPS = [];
const P = (key, x, y, z) => OPS.push(["s", key, x, y, z]);
function box(key, x1, y1, z1, x2, y2, z2) {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++)
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++)
      for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) P(key, x, y, z);
}

/** An adobe house: sandstone walls, a flat roof with a terracotta lip, acacia beams poking out. (x, z) = NW corner. */
function adobe(x, z, w, d, h, { door = "s", wall = "smooth_sandstone" } = {}) {
  const Y = TOWN_Y;
  box("cut_sandstone", x, Y, z, x + w - 1, Y, z + d - 1);
  for (let y = 1; y <= h; y++) {
    for (let i = 0; i < w; i++) { P(wall, x + i, Y + y, z); P(wall, x + i, Y + y, z + d - 1); }
    for (let j = 0; j < d; j++) { P(wall, x, Y + y, z + j); P(wall, x + w - 1, Y + y, z + j); }
  }
  box("air", x + 1, Y + 1, z + 1, x + w - 2, Y + h, z + d - 2);
  for (let i = 2; i < w - 2; i += 3) { P("glass", x + i, Y + 2, z); P("glass", x + i, Y + 2, z + d - 1); }
  for (let j = 2; j < d - 2; j += 3) { P("glass", x, Y + 2, z + j); P("glass", x + w - 1, Y + 2, z + j); }
  box("smooth_sandstone", x, Y + h + 1, z, x + w - 1, Y + h + 1, z + d - 1);
  for (let i = 0; i < w; i++) { P("orange_terracotta", x + i, Y + h + 2, z); P("orange_terracotta", x + i, Y + h + 2, z + d - 1); }
  for (let j = 0; j < d; j++) { P("orange_terracotta", x, Y + h + 2, z + j); P("orange_terracotta", x + w - 1, Y + h + 2, z + j); }
  for (let i = 1; i < w - 1; i += 2) { P("acacia_log", x + i, Y + h, z - 1); P("acacia_log", x + i, Y + h, z + d); } // vigas
  const mx = x + Math.floor(w / 2), mz = z + Math.floor(d / 2);
  const [dx, dz] = { n: [mx, z], s: [mx, z + d - 1], w: [x, mz], e: [x + w - 1, mz] }[door];
  P("air", dx, Y + 1, dz); P("air", dx, Y + 2, dz);
  P("lantern", x + 1, Y + 1, z + 1);
  return { x: mx + 0.5, y: Y + 1, z: mz + 0.5 };
}

function palm(x, y, z, h) {
  for (let i = 0; i < h; i++) P("jungle_log", x + (i > h - 3 ? 1 : 0), y + i, z);
  const tx = x + 1, ty = y + h;
  P("jungle_leaves", tx, ty, z);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    P("jungle_leaves", tx + dx, ty, z + dz); P("jungle_leaves", tx + dx * 2, ty, z + dz * 2); P("jungle_leaves", tx + dx * 3, ty - 1, z + dz * 3);
  }
}

export const NPC_SPOTS = {};

function buildTown() {
  const Y = TOWN_Y;
  for (let x = -TOWN_R; x <= TOWN_R; x++) for (let z = -TOWN_R; z <= TOWN_R; z++) {
    const r = Math.hypot(x, z);
    if (r <= 10) P(hash(C.x + x, C.z + z, 823) < 0.3 ? "cut_sandstone" : "smooth_sandstone", C.x + x, Y, C.z + z);
    else if (r <= TOWN_R && (Math.abs(x) <= 1 || Math.abs(z) <= 1)) P("path", C.x + x, Y, C.z + z);
    else if (r <= TOWN_R) P(hash(C.x + x, C.z + z, 825) < 0.7 ? "sand" : "red_sand", C.x + x, Y, C.z + z);
  }
  // The well: the reason there's a town here at all
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    const r = Math.hypot(x, z);
    if (r > 1.6 && r <= 2.9) P("cut_sandstone", C.x + x, Y + 1, C.z + z);
    else if (r <= 1.6) box("water", C.x + x, Y - 3, C.z + z, C.x + x, Y, C.z + z);
  }
  for (const [x, z] of [[-2, 0], [2, 0]]) box("acacia_fence", C.x + x, Y + 2, C.z + z, C.x + x, Y + 3, C.z + z);
  box("acacia_planks", C.x - 2, Y + 4, C.z, C.x + 2, Y + 4, C.z);
  P("lantern", C.x, Y + 3, C.z);
  // Palms around the plaza
  for (const [x, z] of [[7, 7], [-7, 7], [7, -7], [-7, -7]]) palm(C.x + x, Y + 1, C.z + z, 6);
  // Buildings
  NPC_SPOTS["ponce:npc_scout"] = adobe(C.x + 5, C.z - 24, 13, 9, 5, { door: "s" });
  const smithy = adobe(C.x + 12, C.z + 7, 9, 9, 4, { door: "w", wall: "cut_sandstone" });
  P("forge", C.x + 18, Y + 1, C.z + 9); P("furnace", C.x + 19, Y + 1, C.z + 11); P("anvil", C.x + 15, Y + 1, C.z + 13);
  NPC_SPOTS["ponce:npc_smith"] = { ...smithy, x: smithy.x - 1 };
  const kitchen = adobe(C.x - 21, C.z - 15, 9, 9, 4, { door: "e" });
  P("pot", C.x - 17, Y + 1, C.z - 13); P("barrel", C.x - 20, Y + 1, C.z - 8);
  NPC_SPOTS["ponce:npc_cook"] = { ...kitchen, x: kitchen.x - 1 };
  // Wren's stall under an awning
  for (const [dx, dz] of [[0, 0], [3, 0], [0, 2], [3, 2]]) box("acacia_fence", C.x + 3 + dx, Y + 1, C.z + 4 + dz, C.x + 3 + dx, Y + 2, C.z + 4 + dz);
  box("orange_wool", C.x + 3, Y + 3, C.z + 4, C.x + 6, Y + 3, C.z + 6);
  box("barrel", C.x + 4, Y + 1, C.z + 4, C.x + 5, Y + 1, C.z + 4);
  NPC_SPOTS["ponce:npc_merchant"] = { x: C.x + 4.5, y: Y + 1, z: C.z + 5.5 };
  adobe(C.x - 23, C.z + 5, 8, 7, 4, { door: "e" });
  adobe(C.x - 12, C.z + 17, 7, 7, 4, { door: "n" });
  adobe(C.x + 3, C.z + 19, 7, 7, 4, { door: "n" });
  adobe(C.x - 11, C.z - 29, 7, 7, 4, { door: "s" });
  adobe(C.x + 23, C.z - 10, 7, 7, 4, { door: "w" });
  // A low sandstone wall around town, with gates on the streets
  for (let a = 0; a < 360; a += 0.4) {
    const rad = (a * Math.PI) / 180;
    const x = Math.round(Math.cos(rad) * TOWN_R), z = Math.round(Math.sin(rad) * TOWN_R);
    if (Math.abs(x) <= 2 || Math.abs(z) <= 2) continue;
    box("sandstone", C.x + x, Y + 1, C.z + z, C.x + x, Y + 2, C.z + z);
  }
  for (const [x, z] of [[3, -TOWN_R], [-3, -TOWN_R], [3, TOWN_R], [-3, TOWN_R], [TOWN_R, 3], [TOWN_R, -3], [-TOWN_R, 3], [-TOWN_R, -3]]) {
    box("chiseled_sandstone", C.x + x, Y + 1, C.z + z, C.x + x, Y + 4, C.z + z);
    P("lantern", C.x + x, Y + 5, C.z + z);
  }
}
buildTown();

function buildOasis() {
  const O = OASIS;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3, r = O.r + 1.5;
    const x = O.x + Math.round(Math.cos(a) * r), z = O.z + Math.round(Math.sin(a) * r);
    palm(x, FLAT + 1, z, 5 + (i % 3));
  }
}
buildOasis();

/** A giant's bleached ribcage half-buried in the sand. */
function buildFossil() {
  const F = FOSSIL;
  const Y = surfaceY(F.x, F.z);
  box("bone_block", F.x - 12, Y, F.z, F.x + 12, Y + 1, F.z); // the spine
  for (let i = -10; i <= 10; i += 3) {
    const h = 9 - Math.abs(i) * 0.4;
    for (const s of [-1, 1]) for (let t = 0; t <= 10; t++) {
      const a = (t / 10) * Math.PI * 0.55;
      P("bone_block", F.x + i, Y + Math.round(Math.sin(a) * h), F.z + s * Math.round(1 + Math.cos(a) * -1 + t * 0.7));
    }
  }
  for (let x = -16; x <= -13; x++) box("bone_block", F.x + x, Y, F.z - 2, F.x + x, Y + 3, F.z + 2); // the skull
  box("air", F.x - 15, Y + 1, F.z - 1, F.x - 14, Y + 2, F.z + 1);
}
buildFossil();

function buildArena() {
  const A = ARENA, Y = A.y;
  for (let x = -26; x <= 26; x++) for (let z = -26; z <= 26; z++) {
    const r = Math.hypot(x, z);
    if (r <= A.radius) P(hash(A.x + x, A.z + z, 827) < 0.3 ? "red_sand" : "sand", A.x + x, Y, A.z + z);
    else if (r <= A.radius + 1.5) P("cut_sandstone", A.x + x, Y, A.z + z);
  }
  // The three spring pools: shallow water ringed in sandstone, a palm leaning over each
  for (const o of OASES) {
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      const r = Math.hypot(x, z);
      if (r <= o.r) P("water", o.x + x, Y, o.z + z);
      else if (r <= o.r + 1) P("smooth_sandstone", o.x + x, Y, o.z + z);
    }
    P("lily", o.x, Y + 1, o.z + 1);
  }
  // Leaning sandstone pillars around the bowl
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const x = A.x + Math.round(Math.cos(a) * 24), z = A.z + Math.round(Math.sin(a) * 24);
    if (z < A.z - 19 && Math.abs(x - A.x) <= 4) continue; // leave room for the gate
    const h = 7 + Math.floor(hash(x, z, 829) * 5);
    for (let y = 1; y <= h; y++) P(y % 4 === 0 ? "red_terracotta" : "sandstone", x, Y + y, z);
    P("chiseled_sandstone", x, Y + h + 1, z);
  }
  // Bones of the scorpion's past meals
  for (const [dx, dz] of [[-8, 6], [9, -4], [3, 11], [-12, -7]]) { P("bone_block", A.x + dx, Y + 1, A.z + dz); P("bone_block", A.x + dx + 1, Y + 1, A.z + dz); }
  // Stair Gate on the north side, carved into a sandstone arch
  for (const dx of [-3, 3]) box("chiseled_sandstone", A.x + dx, Y + 1, GATE.z, A.x + dx, Y + 7, GATE.z);
  box("red_terracotta", A.x - 3, Y + 8, GATE.z, A.x + 3, Y + 8, GATE.z);
  box("stair_gate", A.x - 2, Y + 1, GATE.z, A.x + 2, Y + 5, GATE.z);
  box("cut_sandstone", A.x - 2, Y + 6, GATE.z, A.x + 2, Y + 7, GATE.z);
  for (let i = 0; i < 7; i++) box("sandstone", A.x - 2, Y - 2, GATE.z - 1 - i, A.x + 2, Y + 1 + i, GATE.z - 1 - i);
  // A ramp down into the Hollow from the end of the north trail
  const a = trailAngle(0, ARENA_D - 26);
  const end = { x: C.x + Math.cos(a) * (ARENA_D - 26), z: C.z + Math.sin(a) * (ARENA_D - 26) };
  for (let t = 0; t <= 1; t += 0.02) {
    const x = Math.round(end.x + (A.x - end.x) * t), z = Math.round(end.z + (A.z + 24 - end.z) * t);
    for (let dx = -1; dx <= 1; dx++) { const y = surfaceY(x + dx, z); P("path", x + dx, y, z); P("air", x + dx, y + 1, z); P("air", x + dx, y + 2, z); }
  }
}
buildArena();

export const ARRIVAL = { x: C.x + 0.5, y: TOWN_Y + 1, z: C.z + 12.5 };

const OPS_BY_CHUNK = new Map();
for (const op of OPS) {
  const key = `${op[2] >> 4},${op[4] >> 4}`;
  if (!OPS_BY_CHUNK.has(key)) OPS_BY_CHUNK.set(key, []);
  OPS_BY_CHUNK.get(key).push(op);
}

// ---------- Cacti, brush and ore outcrops ----------

const CELL = 6;
function cactusInCell(gx, gz) {
  const x = gx * CELL + 1 + Math.floor(hash(gx, gz, 831) * (CELL - 2));
  const z = gz * CELL + 1 + Math.floor(hash(gx, gz, 833) * (CELL - 2));
  const d = dist(x, z);
  if (hash(gx, gz, 835) > 0.22 || d < TOWN_R + 4 || d > edgeAt(x, z) - 4 || roadDistance(x, z) < 3) return undefined;
  if (arenaDistance(x, z) < ARENA.radius + 6 || oasisDistance(x, z) < OASIS.r + 5 || fossilDistance(x, z) < 18) return undefined;
  const h = surfaceY(x, z);
  if (h > FLAT + 3 || steep(x, z, h)) return undefined; // only on the flats
  return { x, z, y: h + 1, height: 1 + Math.floor(hash(gx, gz, 837) * 3) };
}

const ROCK_CELL = 22;
function outcropInCell(bx, bz) {
  if (hash(bx, bz, 841) > 0.55) return undefined;
  const x = bx * ROCK_CELL + 3 + Math.floor(hash(bx, bz, 843) * (ROCK_CELL - 6));
  const z = bz * ROCK_CELL + 3 + Math.floor(hash(bx, bz, 845) * (ROCK_CELL - 6));
  const d = dist(x, z);
  if (d < TOWN_R + 10 || d > edgeAt(x, z) - 8 || roadDistance(x, z) < 5 || arenaDistance(x, z) < ARENA.radius + 14) return undefined;
  if (oasisDistance(x, z) < OASIS.r + 8 || fossilDistance(x, z) < 20 || surfaceY(x, z) > FLAT + 3) return undefined;
  const roll = hash(bx, bz, 847);
  const ore = roll < 0.25 ? "tamahagane_node" : roll < 0.5 ? "stormsteel_node" : roll < 0.65 ? "glimmer_silver_node" : roll < 0.75 ? "ironheart_node" : undefined;
  return { x, z, r: 2 + Math.floor(hash(bx, bz, 849) * 2), h: 2 + Math.floor(hash(bx, bz, 851) * 3), ore };
}

function outcropOps(o, out) {
  let placedOre = false;
  for (let dx = -o.r; dx <= o.r; dx++) for (let dz = -o.r; dz <= o.r; dz++) {
    const rr = Math.hypot(dx, dz);
    if (rr > o.r + 0.3) continue;
    const g = surfaceY(o.x + dx, o.z + dz);
    const h = Math.max(1, Math.round(o.h * (1 - rr / (o.r + 1))));
    for (let y = 1; y <= h; y++) out.push(["s", hash(o.x + dx, o.z + dz, 853 + y) < 0.35 ? "red_terracotta" : "sandstone", o.x + dx, g + y, o.z + dz]);
    if (o.ore && !placedOre && rr > 0.5 && rr < 1.6) { out.push(["s", o.ore, o.x + dx, g + h, o.z + dz]); placedOre = true; }
  }
}

// ---------- Chunks ----------

export function chunkHasIsland(cx, cz) {
  return Math.hypot(cx * 16 + 8 - C.x, cz * 16 + 8 - C.z) < FLOOR.radius + 16;
}

export function chunkOps(cx, cz) {
  const ops = [];
  const x0 = cx * 16, z0 = cz * 16;
  for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) {
    if (!onIsland(x, z)) continue;
    const top = surfaceY(x, z);
    const bottom = undersideY(x, z, top);
    const d = dist(x, z), road = roadDistance(x, z);
    if (isOasisWater(x, z)) {
      ops.push(["f", "stone", x, bottom, top - 1, z]);
      ops.push(["s", "sand", x, top, z]);
      ops.push(["f", "water", x, top + 1, FLAT - 1, z]);
      if (hash(x, z, 855) < 0.05) ops.push(["s", "lily", x, FLAT, z]);
      continue;
    }
    if (top > FLAT + 4) { // a mesa: banded terracotta all the way up, runs of the same band merged
      ops.push(["f", "stone", x, bottom, FLAT - 2, z]);
      let start = FLAT - 1, key = bandAt(x, start, z);
      for (let y = FLAT; y <= top; y++) {
        const k = y === top ? null : bandAt(x, y, z);
        if (k !== key) { ops.push(["f", key, x, start, y - 1, z]); start = y; key = k; }
      }
      const flatTop = !steep(x, z, top);
      ops.push(["s", flatTop ? (hash(x, z, 857) < 0.6 ? "red_sand" : "coarse") : bandAt(x, top, z), x, top, z]);
      if (flatTop && hash(x, z, 859) < 0.03) ops.push(["s", "dead_bush", x, top + 1, z]);
      continue;
    }
    ops.push(["f", "stone", x, bottom, top - 4, z]);
    ops.push(["f", "sandstone", x, top - 3, top - 1, z]);
    if (arenaDistance(x, z) <= ARENA.radius + 3 || d <= TOWN_R + 2) { ops.push(["s", "sand", x, top, z]); continue; }
    let surface = hash(x, z, 861) < 0.75 ? "red_sand" : "sand";
    if (road < 1.6) surface = hash(x, z, 863) < 0.6 ? "path" : "coarse";
    else if (edgeAt(x, z) - d < 2 || steep(x, z, top)) surface = bandAt(x, top, z);
    ops.push(["s", surface, x, top, z]);
    if ((surface === "red_sand" || surface === "sand") && road > 2.5 && oasisDistance(x, z) > OASIS.r + 2 && hash(x, z, 865) < 0.012) ops.push(["s", "dead_bush", x, top + 1, z]);
    else if (oasisDistance(x, z) <= OASIS.r + 3 && hash(x, z, 867) < 0.3) ops.push(["s", "short_grass", x, top + 1, z]);
  }
  for (const op of OPS_BY_CHUNK.get(`${cx},${cz}`) ?? []) ops.push(op);
  const inChunk = (op) => (op[2] >> 4) === cx && (op[op[0] === "f" ? 5 : 4] >> 4) === cz;
  const features = [];
  for (let bx = Math.floor((x0 - 4) / ROCK_CELL); bx <= Math.floor((x0 + 19) / ROCK_CELL); bx++)
    for (let bz = Math.floor((z0 - 4) / ROCK_CELL); bz <= Math.floor((z0 + 19) / ROCK_CELL); bz++) {
      const o = outcropInCell(bx, bz);
      if (o) outcropOps(o, features);
    }
  for (let gx = Math.floor(x0 / CELL); gx <= Math.floor((x0 + 15) / CELL); gx++)
    for (let gz = Math.floor(z0 / CELL); gz <= Math.floor((z0 + 15) / CELL); gz++) {
      const c = cactusInCell(gx, gz);
      if (c) features.push(["f", "cactus", c.x, c.y, c.y + c.height - 1, c.z]);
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
export { roadDistance as trailDistance };
