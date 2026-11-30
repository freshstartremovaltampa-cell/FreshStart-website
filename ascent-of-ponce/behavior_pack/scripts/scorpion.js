// Floor 7 guardian: Venomaw, the Sand Tyrant. A giant scorpion fought in the Scorpion's Hollow.
// Tuned for a player around Lv 35-40: the toughest guardian yet, built around defense and poison.
//
//  - Carapace: its shell turns most blows (it takes 40% damage; hammers, axes and greatsword 60%).
//  - Tail Strike: it cocks its tail over a fighter (1.5 s warning, a ring marks the spot) and drives it
//    down: 14 damage and +2 Venom, and the spot becomes a venom pool for 10 s. Then the tail is STUCK
//    in the sand for 3.5 s: its weak point is open and it takes 150% damage. That's your window.
//  - Venom: builds from its stings, claws and pools. At 5 stacks it surges: 8 damage and strong poison.
//    Wade into one of the Hollow's three spring pools to wash it out. A Sunfire Roast halves how fast it builds.
//  - Claw Snap: get close in front of it and it throws its claws open (0.6 s): 12 damage and a shove.
//  - Burrow (below 75%): it dives under the sand (untouchable) and erupts under a fighter after a
//    1.5 s rumble: 16 damage and a toss into the air. Keep moving when the sand shakes.
//  - Below 50% it calls three Sand Vipers; below 25% it enrages: faster, stronger, quicker strikes, wider pools.

import { world, system, EntityDamageCause, GameMode } from "@minecraft/server";
import * as F7 from "./floor7_gen.js";
import { directionText } from "./floor1_gen.js";
import { getData } from "./data.js";
import { hudHoldUntil, killWithCredit } from "./combat.js";
import { getHeldItem, weaponTypeOf } from "./progression.js";
import { rewardGuardian } from "./bosses.js";

const BOSS = "ponce:venomaw";
const IDOL = "ponce:scorpion_idol";
const ARENA_TAG = "ponce_arena";
const VIPER_TAG = "ponce_tyrant_viper";
const A = F7.ARENA;
const CENTER = { x: A.x + 0.5, y: A.y + 1, z: A.z + 0.5 };
const IGNORED_MODES = [GameMode?.Creative ?? GameMode?.creative, GameMode?.Spectator ?? GameMode?.spectator].filter(Boolean);

export const TUNING = {
  armored: 0.4, armoredHeavy: 0.6, exposed: 1.5,
  strikeEvery: 160, strikeEveryEnraged: 110, strikeWindup: 30, strikeRadius: 2.5, strikeDamage: 14, strikeVenom: 2, stuckTicks: 70,
  poolTicks: 200, poolRadius: 2.5, poolRadiusEnraged: 3.5,
  venomMax: 5, surgeDamage: 8, surgeResetTo: 1, cleanseEvery: 20, springRadius: 2.7,
  snapEvery: 120, snapWindup: 12, snapRange: 5, snapDamage: 12, snapTrigger: 5,
  burrowAt: 0.75, burrowEvery: 500, burrowDive: 40, burrowWarn: 30, burrowRadius: 3, burrowDamage: 16,
  vipersAt: 0.5, vipers: 3, enrageAt: 0.25, leashTicks: 20 * 60, col: 900,
};
const HEAVY = new Set(["hammer", "axe", "greatsword"]);

const state = new Map();
export const venom = new Map(); // player id -> venom (fractional: a Sunfire Roast adds half stacks)
const now = () => system.currentTick;

function S(boss) {
  let s = state.get(boss.id);
  if (!s) {
    s = { enraged: false, vipersCalled: false, lastNear: now(), attack: undefined, stuckUntil: 0, pools: [],
      nextStrike: now() + 100, nextSnap: now() + 60, nextBurrow: 0 };
    state.set(boss.id, s);
  }
  return s;
}
export { state as scorpionState };

const ratio = (e) => { const h = e.getComponent("minecraft:health"); return h ? h.currentValue / h.effectiveMax : 1; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function players(boss, range) { return boss.dimension.getPlayers({ location: boss.location, maxDistance: range, excludeGameModes: IGNORED_MODES }); }
function warn(p, text, ticks) { p.onScreenDisplay.setActionBar(text); hudHoldUntil.set(p.id, now() + ticks); }
function warnAll(boss, text, ticks) { for (const p of players(boss, 40)) warn(p, text, ticks); }
function tellAll(boss, text) { for (const p of players(boss, 48)) p.sendMessage(text); }
function fx(dim, id, loc) { try { dim.spawnParticle(id, loc); } catch { /* ignore */ } }
function setPose(boss, n) { try { boss.setProperty("ponce:pose", n); } catch { /* ignore */ } }
function nearest(boss, range) {
  let best, bd = range;
  for (const p of players(boss, range + 4)) { const d = flat(p.location, boss.location); if (d <= bd) { best = p; bd = d; } }
  return best;
}

export function inHollow(loc) {
  return flat(loc, A) <= A.radius + 1 && Math.abs(loc.y - (A.y + 1)) <= 10;
}
/** Standing in one of the Hollow's spring pools. */
export function inSpring(loc) {
  return F7.OASES.some((o) => flat(loc, { x: o.x + 0.5, z: o.z + 0.5 }) <= TUNING.springRadius && loc.y <= A.y + 1.6);
}
/** True while the tail is stuck in the sand and its weak point is open. */
export const isExposed = (boss) => now() < (state.get(boss.id)?.stuckUntil ?? 0);

/** Share of a blow that gets through the carapace. */
export function carapaceMult(boss, player) {
  if (isExposed(boss)) return TUNING.exposed;
  return HEAVY.has(weaponTypeOf(getHeldItem(player))) ? TUNING.armoredHeavy : TUNING.armored;
}

// ---------- Venom ----------

function sunfire(player) {
  const b = getData(player).foodBuff;
  return !!b && b.name === "Sunfire Roast" && b.until > world.getAbsoluteTime();
}
function venomBar(n) {
  const f = Math.floor(n);
  return `§aVenom ${"§a☠".repeat(f)}${"§8☠".repeat(Math.max(0, TUNING.venomMax - f))}`;
}
export function addVenom(player, n) {
  if (IGNORED_MODES.includes(player.getGameMode?.())) return;
  const v = Math.min(TUNING.venomMax, (venom.get(player.id) ?? 0) + (sunfire(player) ? n / 2 : n));
  venom.set(player.id, v);
  if (v >= TUNING.venomMax) surge(player);
  else warn(player, venomBar(v) + (v >= 3 ? "  §f- wash it out in a spring pool!" : ""), 30);
}
function surge(player) {
  venom.set(player.id, TUNING.surgeResetTo);
  player.applyDamage(TUNING.surgeDamage, { cause: EntityDamageCause.magic });
  player.addEffect("poison", 100, { amplifier: 1, showParticles: true });
  player.addEffect("nausea", 80, { amplifier: 0, showParticles: false });
  warn(player, "§2§lVENOM SURGE! §r§fWade into a spring pool to wash it out.", 50);
}

function venomTick(boss, s) {
  const dim = boss.dimension;
  s.pools = s.pools.filter((pl) => now() < pl.until);
  if (now() % 10 === 0) for (const pl of s.pools) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + now() * 0.05;
    fx(dim, "minecraft:villager_happy", { x: pl.x + Math.cos(a) * pl.r * 0.7, y: pl.y + 0.2, z: pl.z + Math.sin(a) * pl.r * 0.7 });
  }
  if (now() % TUNING.cleanseEvery !== 0) return;
  for (const p of players(boss, 48)) {
    if (!inHollow(p.location)) continue;
    if (inSpring(p.location)) {
      if ((venom.get(p.id) ?? 0) > 0) {
        venom.set(p.id, Math.max(0, venom.get(p.id) - 1));
        try { p.removeEffect("poison"); } catch { /* ignore */ }
        warn(p, venomBar(venom.get(p.id)) + "  §bthe spring washes it out...", 25);
      }
      continue;
    }
    if (s.pools.some((pl) => flat(p.location, pl) <= pl.r && Math.abs(p.location.y - pl.y) <= 2)) {
      p.addEffect("poison", 40, { amplifier: 0, showParticles: true });
      addVenom(p, 1);
    }
  }
}

// ---------- Attacks ----------

function startStrike(boss, s, target) {
  const spot = { x: target.location.x, y: target.location.y, z: target.location.z };
  s.attack = { kind: "strike", until: now() + TUNING.strikeWindup, spot };
  setPose(boss, 1);
  boss.dimension.playSound("mob.spider.say", boss.location, { volume: 2, pitch: 0.5 });
  warn(target, "§c§l! Venomaw's tail rises over you - get out of the ring !", TUNING.strikeWindup + 10);
}

function strikeMark(dim, c) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    fx(dim, "minecraft:redstone_ore_dust_particle", { x: c.x + Math.cos(a) * TUNING.strikeRadius, y: c.y + 0.3, z: c.z + Math.sin(a) * TUNING.strikeRadius });
  }
}

function strike(boss, s) {
  const dim = boss.dimension, c = s.attack.spot;
  s.attack = undefined;
  s.nextStrike = now() + (s.enraged ? TUNING.strikeEveryEnraged : TUNING.strikeEvery);
  s.stuckUntil = now() + TUNING.stuckTicks;
  setPose(boss, 2);
  boss.addEffect("slowness", TUNING.stuckTicks, { amplifier: 10, showParticles: false });
  dim.playSound("random.explode", c, { volume: 1.2, pitch: 1.4 });
  fx(dim, "minecraft:knockback_roar_particle", c);
  for (const p of dim.getPlayers({ location: c, maxDistance: TUNING.strikeRadius + 0.5, excludeGameModes: IGNORED_MODES })) {
    p.applyDamage(TUNING.strikeDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: boss });
    addVenom(p, TUNING.strikeVenom);
  }
  s.pools.push({ x: c.x, y: c.y, z: c.z, r: s.enraged ? TUNING.poolRadiusEnraged : TUNING.poolRadius, until: now() + TUNING.poolTicks });
  warnAll(boss, "§e§lIts tail is stuck in the sand! §r§fStrike now - its weak point is open.", TUNING.stuckTicks);
}

function facing(boss) {
  const v = boss.getViewDirection?.() ?? { x: 0, z: 1 };
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}

function startSnap(boss, s) {
  s.attack = { kind: "snap", until: now() + TUNING.snapWindup };
  setPose(boss, 4);
  boss.dimension.playSound("mob.spider.step", boss.location, { volume: 2, pitch: 0.5 });
  warnAll(boss, "§6§l! Its claws snap open - back off !", TUNING.snapWindup + 8);
}

function snap(boss, s) {
  s.attack = undefined;
  s.nextSnap = now() + TUNING.snapEvery;
  setPose(boss, 0);
  const dim = boss.dimension, f = facing(boss);
  dim.playSound("random.anvil_land", boss.location, { volume: 1, pitch: 1.6 });
  for (const p of dim.getPlayers({ location: boss.location, maxDistance: TUNING.snapRange + 1, excludeGameModes: IGNORED_MODES })) {
    const dx = p.location.x - boss.location.x, dz = p.location.z - boss.location.z, len = Math.hypot(dx, dz) || 1;
    if (len > TUNING.snapRange || (dx * f.x + dz * f.z) / len < 0.3) continue;
    p.applyDamage(TUNING.snapDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: boss });
    try { p.applyKnockback({ x: (dx / len) * 1.6, z: (dz / len) * 1.6 }, 0.4); } catch { try { p.applyKnockback(dx / len, dz / len, 1.6, 0.4); } catch { /* ignore */ } }
  }
}

function startBurrow(boss, s, target) {
  s.attack = { kind: "dive", until: now() + TUNING.burrowDive, target: target.id };
  s.nextBurrow = now() + TUNING.burrowEvery;
  setPose(boss, 3);
  boss.addEffect("resistance", TUNING.burrowDive + TUNING.burrowWarn + 5, { amplifier: 4, showParticles: false });
  boss.addEffect("slowness", TUNING.burrowDive, { amplifier: 10, showParticles: false });
  boss.dimension.playSound("dig.sand", boss.location, { volume: 3, pitch: 0.5 });
  tellAll(boss, "§6[Venomaw] §eThe Sand Tyrant dives beneath the sand! §7Keep moving when the ground shakes.");
}

function rumble(boss, s) {
  const target = world.getEntity(s.attack.target) ?? nearest(boss, 40);
  const spot = target ? { x: target.location.x, y: target.location.y, z: target.location.z } : { ...CENTER };
  s.attack = { kind: "erupt", until: now() + TUNING.burrowWarn, spot };
  if (target) warn(target, "§6§l! The sand shakes under your feet - MOVE !", TUNING.burrowWarn + 10);
}

function erupt(boss, s) {
  const dim = boss.dimension, c = s.attack.spot;
  s.attack = undefined;
  try { boss.teleport({ x: c.x, y: A.y + 1, z: c.z }); } catch { /* ignore */ }
  setPose(boss, 0);
  dim.playSound("random.explode", c, { volume: 1.5, pitch: 0.7 });
  fx(dim, "minecraft:huge_explosion_emitter", c);
  for (const p of dim.getPlayers({ location: c, maxDistance: TUNING.burrowRadius + 0.5, excludeGameModes: IGNORED_MODES })) {
    p.applyDamage(TUNING.burrowDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: boss });
    addVenom(p, 1);
    try { p.applyKnockback({ x: 0, z: 0 }, 1.0); } catch { try { p.applyKnockback(0, 0, 0, 1.0); } catch { /* ignore */ } }
  }
}

function callVipers(boss, s) {
  s.vipersCalled = true;
  for (let i = 0; i < TUNING.vipers; i++) {
    const a = Math.random() * Math.PI * 2;
    try {
      const v = boss.dimension.spawnEntity("ponce:sand_viper", { x: A.x + 0.5 + Math.cos(a) * 9, y: A.y + 1, z: A.z + 0.5 + Math.sin(a) * 9 });
      v.addTag(VIPER_TAG);
    } catch { /* blocked */ }
  }
  boss.dimension.playSound("mob.cat.hiss", boss.location, { volume: 3, pitch: 0.6 });
  for (const p of players(boss, 48)) {
    p.onScreenDisplay.setTitle("§6The Brood Stirs", { subtitle: "§7Sand Vipers slither out of the dunes", fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 10 });
  }
}

function endFight(boss) {
  for (const v of boss.dimension.getEntities({ type: "ponce:sand_viper", tags: [VIPER_TAG] })) v.remove();
  venom.clear();
}

// ---------- Tick ----------

function tick(boss) {
  const s = S(boss);
  const dim = boss.dimension;
  const target = nearest(boss, 40);
  if (target) s.lastNear = now();
  else if (now() - s.lastNear > TUNING.leashTicks) { endFight(boss); state.delete(boss.id); boss.remove(); return; }

  if (boss.hasTag(ARENA_TAG) && flat(boss.location, A) > A.radius + 4) { try { boss.teleport(CENTER); } catch { /* ignore */ } }
  venomTick(boss, s);

  const r = ratio(boss);
  if (!s.vipersCalled && r <= TUNING.vipersAt) callVipers(boss, s);
  if (!s.enraged && r <= TUNING.enrageAt) {
    s.enraged = true;
    boss.triggerEvent("ponce:enrage");
    dim.playSound("mob.spider.death", boss.location, { volume: 3, pitch: 0.4 });
    tellAll(boss, "§6[Venomaw] §eThe Sand Tyrant is enraged! §7Faster strikes, wider venom pools.");
  }
  if (!s.burrowArmed && r <= TUNING.burrowAt) { s.burrowArmed = true; s.nextBurrow = now() + 60; }

  const a = s.attack;
  if (a?.kind === "strike") {
    if (now() % 5 === 0) strikeMark(dim, a.spot);
    if (now() >= a.until) strike(boss, s);
    return;
  }
  if (a?.kind === "snap") { if (now() >= a.until) snap(boss, s); return; }
  if (a?.kind === "dive") {
    if (now() % 4 === 0) fx(dim, "minecraft:falling_dust_sand_particle", boss.location);
    if (now() >= a.until) rumble(boss, s);
    return;
  }
  if (a?.kind === "erupt") {
    if (now() % 3 === 0) for (let i = 0; i < 4; i++) fx(dim, "minecraft:falling_dust_sand_particle", { x: a.spot.x + (Math.random() - 0.5) * 4, y: a.spot.y + 0.3, z: a.spot.z + (Math.random() - 0.5) * 4 });
    if (now() >= a.until) erupt(boss, s);
    return;
  }
  if (now() < s.stuckUntil) return; // the tail's stuck: it can't attack
  if (s.stuckUntil && now() >= s.stuckUntil) { s.stuckUntil = 0; setPose(boss, 0); }

  if (!target) return;
  if (s.burrowArmed && now() >= s.nextBurrow) return startBurrow(boss, s, target);
  if (now() >= s.nextStrike) return startStrike(boss, s, target);
  if (now() >= s.nextSnap && flat(target.location, boss.location) <= TUNING.snapTrigger) return startSnap(boss, s);
}

// ---------- Summoning and victory ----------

export function raiseIdol(player) {
  if ((getData(player).highestFloor ?? 1) < 7) {
    player.sendMessage("§7[Ponce] The idol stays silent. §fYou haven't reached Floor 7 yet.");
    return false;
  }
  if (!inHollow(player.location)) {
    const where = F7.isOnFloor(player.location) ? `It's ${directionText(player.location, A)}, at the end of the north trail.` : "It's on Floor 7, at the end of the north trail from Dustwell.";
    player.sendMessage(`§7[Ponce] The idol trembles, then stills. §fRaise it inside the Scorpion's Hollow. §7${where}`);
    return false;
  }
  if (player.dimension.getEntities({ type: BOSS, location: A, maxDistance: 64 }).length > 0) {
    player.sendMessage("§c[Ponce] Venomaw is already here.");
    return false;
  }
  player.dimension.spawnEntity(BOSS, CENTER).addTag(ARENA_TAG);
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (inv && inv.getItem(player.selectedSlotIndex)?.typeId === IDOL) inv.setItem(player.selectedSlotIndex, undefined);
  player.dimension.playSound("mob.spider.say", A, { volume: 4, pitch: 0.3 });
  for (const p of player.dimension.getPlayers({ location: A, maxDistance: 48 })) {
    p.onScreenDisplay.setTitle("§6Venomaw", { subtitle: "§7the Sand Tyrant, Guardian of Floor 7", fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
    p.sendMessage("§6[Venomaw] §eThe sand heaves. §7Its shell turns blades: strike when its tail is stuck. The spring pools wash out venom.");
  }
  return true;
}

export function registerScorpion() {
  world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
    if (itemStack?.typeId === IDOL && source.typeId === "minecraft:player") raiseIdol(source);
  });
  // The carapace: most blows glance off, unless its tail is stuck in the sand
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (hurtEntity.typeId !== BOSS || !hurtEntity.isValid) return;
    const attacker = damageSource.damagingEntity;
    if (attacker?.typeId !== "minecraft:player") return;
    const mult = carapaceMult(hurtEntity, attacker);
    const h = hurtEntity.getComponent("minecraft:health");
    if (!h || h.currentValue <= 0 || mult === 1) return;
    const adjusted = h.currentValue - damage * (mult - 1);
    if (adjusted <= 0) killWithCredit(hurtEntity, attacker);
    else h.setCurrentValue(Math.min(h.effectiveMax, adjusted));
  });
  // Its stings and claws carry venom
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    if (hurtEntity.typeId !== "minecraft:player" || damageSource.cause !== "entityAttack") return;
    if (damageSource.damagingEntity?.typeId === BOSS) addVenom(hurtEntity, 1);
  });
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    if (deadEntity.typeId !== BOSS) return;
    endFight(deadEntity);
    state.delete(deadEntity.id);
    rewardGuardian(deadEntity.dimension, deadEntity.location, { floor: 7, type: BOSS, fallen: "Venomaw, the Sand Tyrant has fallen", col: TUNING.col });
  });
  world.afterEvents.playerLeave?.subscribe(({ playerId }) => venom.delete(playerId));
  system.runInterval(() => {
    for (const boss of world.getDimension("overworld").getEntities({ type: BOSS })) {
      try { tick(boss); } catch (e) { console.warn(`[Ponce] venomaw: ${e}`); }
    }
  }, 1);
}
