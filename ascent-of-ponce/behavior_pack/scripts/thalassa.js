// Floor 8 guardian: Thalassa, the Lake Serpent. Fought in the Serpent's Grotto under the dungeon isle.
// Tuned for a player around Lv 40-46.
//
//  - It never leaves the water: it rises out of one of the Grotto's five pools and fights from there.
//    Melee it from the pool's edge, or keep your distance and dodge.
//  - Bite: get close in front of it and it rears (0.7 s), then lunges: 15 damage.
//  - Water Jet: it draws its head back (1.25 s), a line of bubbles marks the jet's path, then it spits:
//    12 damage, a hard shove along the line and slowness. Step sideways out of the line.
//  - Dive: every so often it sinks out of sight (untouchable) and resurfaces in a different pool 2 s later.
//  - Tidal Surge (below 75%): it roars (2.5 s): climb onto one of the four raised platforms! The wave
//    sweeps the Grotto floor: 14 damage and a shove. A Lakeshore Skewer halves jet and wave damage.
//  - Below 50% it calls two Lake Eels into the pools; below 25% it enrages: faster jets and dives, harder bites.

import { world, system, EntityDamageCause, GameMode } from "@minecraft/server";
import * as F8 from "./floor8_gen.js";
import { directionText } from "./floor1_gen.js";
import { getData } from "./data.js";
import { hudHoldUntil } from "./combat.js";
import { rewardGuardian } from "./bosses.js";

const BOSS = "ponce:thalassa";
const CONCH = "ponce:tidal_conch";
const EEL_TAG = "ponce_serpent_eel";
const A = F8.ARENA;
const IGNORED_MODES = [GameMode?.Creative ?? GameMode?.creative, GameMode?.Spectator ?? GameMode?.spectator].filter(Boolean);
const poolSpot = (i) => ({ x: F8.POOLS[i].x + 0.5, y: F8.CAVE_Y, z: F8.POOLS[i].z + 0.5 });

export const TUNING = {
  biteRange: 6.5, biteWindup: 14, biteDamage: 15, biteEvery: 50,
  jetEvery: 150, jetEveryEnraged: 100, jetWindup: 25, jetLength: 26, jetWidth: 1.6, jetDamage: 12,
  diveEvery: 360, diveEveryEnraged: 260, diveTicks: 40,
  surgeAt: 0.75, surgeEvery: 420, surgeWindup: 50, surgeDamage: 14, safeHeight: 3.5,
  eelsAt: 0.5, eels: 2, enrageAt: 0.25, leashTicks: 20 * 60, col: 1100,
};

const state = new Map();
export { state as serpentState };
const now = () => system.currentTick;

function S(boss) {
  let s = state.get(boss.id);
  if (!s) {
    s = { enraged: false, eelsCalled: false, lastNear: now(), attack: undefined, pool: 0,
      nextBite: now() + 40, nextJet: now() + 80, nextDive: now() + 300, nextSurge: 0, surgeArmed: false };
    state.set(boss.id, s);
  }
  return s;
}

const ratio = (e) => { const h = e.getComponent("minecraft:health"); return h ? h.currentValue / h.effectiveMax : 1; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function players(boss, range) { return boss.dimension.getPlayers({ location: boss.location, maxDistance: range, excludeGameModes: IGNORED_MODES }); }
function warn(p, text, ticks) { p.onScreenDisplay.setActionBar(text); hudHoldUntil.set(p.id, now() + ticks); }
function warnAll(boss, text, ticks) { for (const p of grottoPlayers(boss)) warn(p, text, ticks); }
function tellAll(boss, text) { for (const p of players(boss, 48)) p.sendMessage(text); }
function fx(dim, id, loc) { try { dim.spawnParticle(id, loc); } catch { /* ignore */ } }
function setPose(boss, n) { try { boss.setProperty("ponce:pose", n); } catch { /* ignore */ } }
function push(p, x, z, strength, up = 0.3) {
  try { p.applyKnockback({ x: x * strength, z: z * strength }, up); } catch { try { p.applyKnockback(x, z, strength, up); } catch { /* ignore */ } }
}

export function inGrotto(loc) {
  return flat(loc, A) <= A.radius + 1 && loc.y >= F8.CAVE_Y - 4 && loc.y <= F8.CAVE_Y + 15;
}
const grottoPlayers = (boss) => players(boss, 48).filter((p) => inGrotto(p.location));
function nearest(boss, range) {
  let best, bd = range;
  for (const p of grottoPlayers(boss)) { const d = flat(p.location, boss.location); if (d <= bd) { best = p; bd = d; } }
  return best;
}
/** A Lakeshore Skewer halves the jet's and the wave's damage. */
function seaLegs(player) {
  const b = getData(player).foodBuff;
  return !!b && b.name === "Lakeshore Skewer" && b.until > world.getAbsoluteTime();
}
const waterDamage = (p, n) => (seaLegs(p) ? n / 2 : n);
export const isSubmerged = (boss) => state.get(boss.id)?.attack?.kind === "dive";

function facing(boss) {
  const v = boss.getViewDirection?.() ?? { x: 0, z: 1 };
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}

// ---------- Attacks ----------

function startBite(boss, s) {
  s.attack = { kind: "bite", until: now() + TUNING.biteWindup };
  setPose(boss, 1);
  warnAll(boss, "§3§l! Thalassa rears back - get away from its jaws !", TUNING.biteWindup + 6);
}
function bite(boss, s) {
  s.attack = undefined;
  s.nextBite = now() + TUNING.biteEvery;
  setPose(boss, 4);
  s.poseReset = now() + 10;
  const f = facing(boss);
  boss.dimension.playSound("mob.elderguardian.hit", boss.location, { volume: 2, pitch: 0.6 });
  for (const p of grottoPlayers(boss)) {
    const dx = p.location.x - boss.location.x, dz = p.location.z - boss.location.z, len = Math.hypot(dx, dz) || 1;
    if (len > TUNING.biteRange || (dx * f.x + dz * f.z) / len < 0.3) continue;
    p.applyDamage(TUNING.biteDamage * (s.enraged ? 1.3 : 1), { cause: EntityDamageCause.entityAttack, damagingEntity: boss });
  }
}

function startJet(boss, s, target) {
  const dx = target.location.x - boss.location.x, dz = target.location.z - boss.location.z, len = Math.hypot(dx, dz) || 1;
  s.attack = { kind: "jet", until: now() + TUNING.jetWindup, from: { x: boss.location.x, z: boss.location.z }, dir: { x: dx / len, z: dz / len } };
  setPose(boss, 1);
  boss.dimension.playSound("mob.guardian.attack", boss.location, { volume: 2, pitch: 0.5 });
  warn(target, "§b§l! A water jet is coming down the line of bubbles - step aside !", TUNING.jetWindup + 8);
}
/** Distance from a point to the jet's line (and whether it's within the jet's reach). */
export function jetLineDistance(jet, loc) {
  const rx = loc.x - jet.from.x, rz = loc.z - jet.from.z;
  const along = rx * jet.dir.x + rz * jet.dir.z;
  if (along < 0 || along > TUNING.jetLength) return Infinity;
  return Math.abs(-rx * jet.dir.z + rz * jet.dir.x);
}
function jetMarks(dim, jet) {
  for (let d = 2; d <= TUNING.jetLength; d += 2) fx(dim, "minecraft:water_evaporation_bucket_emitter", { x: jet.from.x + jet.dir.x * d, y: F8.CAVE_Y + 1.2, z: jet.from.z + jet.dir.z * d });
}
function jet(boss, s) {
  const j = s.attack;
  s.attack = undefined;
  s.nextJet = now() + (s.enraged ? TUNING.jetEveryEnraged : TUNING.jetEvery);
  setPose(boss, 0);
  boss.dimension.playSound("bucket.empty_water", boss.location, { volume: 3, pitch: 0.5 });
  for (let d = 1; d <= TUNING.jetLength; d += 1.5) fx(boss.dimension, "minecraft:water_splash_particle_manual", { x: j.from.x + j.dir.x * d, y: F8.CAVE_Y + 1.5, z: j.from.z + j.dir.z * d });
  for (const p of grottoPlayers(boss)) {
    if (jetLineDistance(j, p.location) > TUNING.jetWidth) continue;
    p.applyDamage(waterDamage(p, TUNING.jetDamage), { cause: EntityDamageCause.entityAttack, damagingEntity: boss });
    push(p, j.dir.x, j.dir.z, seaLegs(p) ? 0.8 : 1.6);
    p.addEffect("slowness", 60, { amplifier: 1, showParticles: true });
  }
}

function startDive(boss, s) {
  s.attack = { kind: "dive", until: now() + TUNING.diveTicks };
  s.nextDive = now() + TUNING.diveTicks + (s.enraged ? TUNING.diveEveryEnraged : TUNING.diveEvery);
  setPose(boss, 2);
  boss.addEffect("resistance", TUNING.diveTicks + 5, { amplifier: 4, showParticles: false });
  boss.dimension.playSound("random.splash", boss.location, { volume: 3, pitch: 0.5 });
  tellAll(boss, "§3[Thalassa] §bThe serpent sinks out of sight... §7Watch the other pools.");
}
function resurface(boss, s) {
  s.attack = undefined;
  const choices = F8.POOLS.map((_, i) => i).filter((i) => i !== s.pool);
  s.pool = choices[Math.floor(Math.random() * choices.length)];
  try { boss.teleport(poolSpot(s.pool)); } catch { /* ignore */ }
  setPose(boss, 0);
  boss.dimension.playSound("random.splash", poolSpot(s.pool), { volume: 3, pitch: 0.7 });
  fx(boss.dimension, "minecraft:water_splash_particle_manual", poolSpot(s.pool));
}

function startSurge(boss, s) {
  s.attack = { kind: "surge", until: now() + TUNING.surgeWindup };
  s.nextSurge = now() + TUNING.surgeWindup + TUNING.surgeEvery;
  setPose(boss, 3);
  boss.dimension.playSound("mob.elderguardian.curse", boss.location, { volume: 3, pitch: 0.6 });
  for (const p of grottoPlayers(boss)) {
    p.onScreenDisplay.setTitle("§bTidal Surge", { subtitle: "§fClimb onto a raised platform!", fadeInDuration: 2, stayDuration: 40, fadeOutDuration: 8 });
    warn(p, "§b§l! A wave is coming - get up on a platform !", TUNING.surgeWindup + 10);
  }
}
/** Standing high enough (on one of the four platforms) to let the wave pass under you. */
export const aboveTheWave = (loc) => loc.y >= F8.CAVE_Y + 1 + TUNING.safeHeight;
function surge(boss, s) {
  s.attack = undefined;
  setPose(boss, 0);
  boss.dimension.playSound("random.splash", A, { volume: 4, pitch: 0.4 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    fx(boss.dimension, "minecraft:water_splash_particle_manual", { x: A.x + 0.5 + Math.cos(a) * 12, y: F8.CAVE_Y + 1.5, z: A.z + 0.5 + Math.sin(a) * 12 });
  }
  for (const p of grottoPlayers(boss)) {
    if (aboveTheWave(p.location)) continue;
    p.applyDamage(waterDamage(p, TUNING.surgeDamage), { cause: EntityDamageCause.entityAttack, damagingEntity: boss });
    const dx = p.location.x - A.x, dz = p.location.z - A.z, len = Math.hypot(dx, dz) || 1;
    push(p, dx / len, dz / len, seaLegs(p) ? 0.6 : 1.2, 0.4);
    p.addEffect("slowness", 60, { amplifier: 1, showParticles: true });
  }
}

function callEels(boss, s) {
  s.eelsCalled = true;
  for (let i = 0; i < TUNING.eels; i++) {
    const p = F8.POOLS[(s.pool + 1 + i) % F8.POOLS.length];
    try { boss.dimension.spawnEntity("ponce:lake_eel", { x: p.x + 0.5, y: F8.CAVE_Y - 1, z: p.z + 0.5 }).addTag(EEL_TAG); } catch { /* blocked */ }
  }
  for (const p of players(boss, 48)) {
    p.onScreenDisplay.setTitle("§3The Deep Stirs", { subtitle: "§7Lake Eels rise from the pools", fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 10 });
  }
}

function endFight(boss) {
  for (const e of boss.dimension.getEntities({ type: "ponce:lake_eel", tags: [EEL_TAG] })) e.remove();
}

// ---------- Tick ----------

function tick(boss) {
  const s = S(boss);
  const dim = boss.dimension;
  const target = nearest(boss, 40);
  if (target) s.lastNear = now();
  else if (now() - s.lastNear > TUNING.leashTicks) { endFight(boss); state.delete(boss.id); boss.remove(); return; }

  // It stays in its pool
  if (s.attack?.kind !== "dive" && flat(boss.location, poolSpot(s.pool)) > 1.5) { try { boss.teleport(poolSpot(s.pool)); } catch { /* ignore */ } }
  if (s.poseReset && now() >= s.poseReset) { s.poseReset = 0; if (!s.attack) setPose(boss, 0); }

  const r = ratio(boss);
  if (!s.eelsCalled && r <= TUNING.eelsAt) callEels(boss, s);
  if (!s.enraged && r <= TUNING.enrageAt) {
    s.enraged = true;
    boss.triggerEvent("ponce:enrage");
    dim.playSound("mob.elderguardian.death", boss.location, { volume: 3, pitch: 0.6 });
    tellAll(boss, "§3[Thalassa] §bThe Lake Serpent is enraged! §7Faster jets, quicker dives, harder bites.");
  }
  if (!s.surgeArmed && r <= TUNING.surgeAt) { s.surgeArmed = true; s.nextSurge = now() + 80; }

  const a = s.attack;
  if (a?.kind === "bite") { if (now() >= a.until) bite(boss, s); return; }
  if (a?.kind === "jet") { if (now() % 4 === 0) jetMarks(dim, a); if (now() >= a.until) jet(boss, s); return; }
  if (a?.kind === "dive") { if (now() >= a.until) resurface(boss, s); return; }
  if (a?.kind === "surge") { if (now() >= a.until) surge(boss, s); return; }

  if (!target) return;
  if (s.surgeArmed && now() >= s.nextSurge) return startSurge(boss, s);
  if (now() >= s.nextDive) return startDive(boss, s);
  if (now() >= s.nextBite && flat(target.location, boss.location) <= TUNING.biteRange) return startBite(boss, s);
  if (now() >= s.nextJet) return startJet(boss, s, target);
}

// ---------- Summoning and victory ----------

export function blowConch(player) {
  if ((getData(player).highestFloor ?? 1) < 8) {
    player.sendMessage("§7[Ponce] The conch makes no sound. §fYou haven't reached Floor 8 yet.");
    return false;
  }
  if (!inGrotto(player.location)) {
    const where = F8.isOnFloor(player.location)
      ? `It's under the dungeon isle, ${directionText(player.location, A)}: take the ferry from the castle's north dock, then go down through the Drowned Halls.`
      : "It's on Floor 8, under the dungeon isle north of the castle.";
    player.sendMessage(`§7[Ponce] The conch hums, then falls silent. §fBlow it in the Serpent's Grotto. §7${where}`);
    return false;
  }
  if (player.dimension.getEntities({ type: BOSS, location: A, maxDistance: 64 }).length > 0) {
    player.sendMessage("§c[Ponce] Thalassa is already here.");
    return false;
  }
  const boss = player.dimension.spawnEntity(BOSS, poolSpot(0));
  boss.addTag("ponce_arena");
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (inv && inv.getItem(player.selectedSlotIndex)?.typeId === CONCH) inv.setItem(player.selectedSlotIndex, undefined);
  player.dimension.playSound("mob.elderguardian.curse", A, { volume: 4, pitch: 0.5 });
  for (const p of player.dimension.getPlayers({ location: A, maxDistance: 48 })) {
    p.onScreenDisplay.setTitle("§3Thalassa", { subtitle: "§7the Lake Serpent, Guardian of Floor 8", fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
    p.sendMessage("§3[Thalassa] §bThe pools churn. §7Dodge its jets, watch where it resurfaces, and climb a platform when it calls the tide.");
  }
  return true;
}

export function registerThalassa() {
  world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
    if (itemStack?.typeId === CONCH && source.typeId === "minecraft:player") blowConch(source);
  });
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    if (deadEntity.typeId !== BOSS) return;
    endFight(deadEntity);
    state.delete(deadEntity.id);
    rewardGuardian(deadEntity.dimension, deadEntity.location, { floor: 8, type: BOSS, fallen: "Thalassa, the Lake Serpent has fallen", col: TUNING.col });
  });
  system.runInterval(() => {
    for (const boss of world.getDimension("overworld").getEntities({ type: BOSS })) {
      try { tick(boss); } catch (e) { console.warn(`[Ponce] thalassa: ${e}`); }
    }
  }, 1);
}
