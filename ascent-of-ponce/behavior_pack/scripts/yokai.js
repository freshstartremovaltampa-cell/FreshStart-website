// Floor 5: the yokai of the palace. Three great yokai guard the palace's upper halls, and the
// Oni warlord waits on the top floor. Each is called by stepping onto the seal in the middle of
// its hall. Each yokai's first defeat gives a piece of the Yokai Regalia (later defeats: 25%).
// The Oni only answers someone who has defeated all three.
//
//  Kasumi the Kitsune (story 4): foxfire marks under you (move out), blinks around the hall, and at
//    70% and 35% splits into illusions. Only the real fox trails blue flame; striking an illusion
//    makes it burst into foxfire.
//  Mizuchi the Kappa (story 7): the water in the dish on his head makes him shrug off 80% of every
//    blow. A kappa can't refuse a bow: crouch in front of him and he bows back, spilling the water,
//    which leaves him open for 7 s. He spins in his shell, and drags the farthest fighter in.
//  Hayate the Tengu (story 9): flies. His fan's gust throws back everyone in front of him; feather
//    volleys rain on marked circles; and he dives at a marked spot, then lies stunned on the floor
//    for 4 s, taking double damage.
//  Akagane the Oni (story 10, the floor guardian): kanabo slams in front of him, charges, and a roar
//    that slows. Below half health he lights the four oil lanterns and rings of fire roll out from
//    them: jump over them. Enraged below 25%.
//
// The lesser yokai have their own bites: lantern ghosts set you alight, kamaitachi cuts bleed,
// and a tanuki's belly-bump sends you flying.

import { world, system, ItemStack, EntityDamageCause, GameMode } from "@minecraft/server";
import * as F5 from "./floor5_gen.js";
import { getData, markDirty } from "./data.js";
import { hudHoldUntil, push } from "./combat.js";
import { rewardGuardian } from "./bosses.js";
import { notify } from "./quests.js";
import { give } from "./inventory.js";

const C = F5.FLOOR.center;
const IGNORED_MODES = [GameMode?.Creative ?? GameMode?.creative, GameMode?.Spectator ?? GameMode?.spectator].filter(Boolean);
const ARENA_TAG = "ponce_arena";
const ILLUSION = "ponce:kitsune_illusion";

export const YOKAI = {
  "ponce:kitsune": { key: "kitsune", story: 3, name: "Kasumi, the Nine-Tailed Kitsune", piece: "ponce:kitsune_mask", col: 300 },
  "ponce:kappa": { key: "kappa", story: 6, name: "Mizuchi, the River Kappa", piece: "ponce:kappa_cuirass", col: 320 },
  "ponce:tengu": { key: "tengu", story: 8, name: "Hayate, the Mountain Tengu", piece: "ponce:tengu_hakama", col: 340 },
  "ponce:oni": { key: "oni", story: 9, name: "Akagane, the Oni Warlord", piece: "ponce:oni_greaves", col: 700, guardian: true },
};
const MINIS = ["kitsune", "kappa", "tengu"];

export const TUNING = {
  repeatPieceChance: 0.25, soulChance: 0.15, leashTicks: 20 * 60, sealCooldown: 100,
  // Kitsune
  foxfireEvery: 110, foxfireWindup: 25, foxfireRadius: 2, foxfireDamage: 8, blinkEvery: 160, illusionsAt: [0.7, 0.35], illusions: 2, illusionBurst: 5,
  // Kappa
  dishBlock: 0.8, bowTicks: 10, bowRange: 6, openTicks: 140, refillCooldown: 60, spinEvery: 200, spinWindup: 20, spinTicks: 30, spinDamage: 9,
  grabEvery: 260,
  // Tengu
  gustEvery: 160, gustWindup: 15, gustRange: 8, gustDamage: 6, diveEvery: 220, diveWindup: 30, diveRadius: 2.5, diveDamage: 12, groundedTicks: 80,
  volleyEvery: 300, volleyWindup: 30, volleyRadius: 2, volleyDamage: 7,
  // Oni
  slamEvery: 150, slamWindup: 25, slamRange: 7, slamDamage: 14, chargeEvery: 230, chargeWindup: 20, chargeTicks: 14, chargeDamage: 12,
  roarEvery: 320, roarWindup: 15, fireAt: 0.5, fireEvery: 140, ringSpeed: 0.5, ringMax: 15, ringDamage: 8, enrageAt: 0.25,
};

const fights = new Map(); // boss entity id -> fight state
const now = () => system.currentTick;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ratio = (e) => { const h = e.getComponent("minecraft:health"); return h ? h.currentValue / h.effectiveMax : 1; };
const fx = (dim, id, loc) => { try { dim.spawnParticle(id, loc); } catch { /* ignore */ } };
const hallCenter = (s) => ({ x: C.x + 0.5, y: F5.STORIES[s].y + 1, z: C.z + 0.5 });
const setPose = (e, n) => { try { e.setProperty("ponce:pose", n); } catch { /* ignore */ } };

/** Players on a given story of the palace. */
function playersOn(s) {
  return world.getAllPlayers().filter((p) => p.isValid && F5.isOnFloor(p.location) && F5.storyAt(p.location) === s
    && !IGNORED_MODES.includes(p.getGameMode?.()));
}

/** Everyone in the hall when a yokai falls, whatever their game mode (creative players count for rewards too). */
function presentOn(s) {
  return world.getAllPlayers().filter((p) => p.isValid && F5.isOnFloor(p.location) && F5.storyAt(p.location) === s);
}

function warnAll(s, text, ticks) { for (const p of playersOn(s)) { p.onScreenDisplay.setActionBar(text); hudHoldUntil.set(p.id, now() + ticks); } }
function tellAll(s, text) { for (const p of playersOn(s)) p.sendMessage(text); }

function nearest(boss, s) {
  let best, bd = Infinity;
  for (const p of playersOn(s)) { const d = flat(p.location, boss.location); if (d < bd) { best = p; bd = d; } }
  return best;
}

function hit(p, amount, boss, cause = EntityDamageCause.entityAttack) {
  p.applyDamage(amount, { cause, damagingEntity: boss });
}

function facing(e) {
  const v = e.getViewDirection?.() ?? { x: 0, z: 1 };
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}

function inFront(e, loc, cos = 0.5) {
  const f = facing(e);
  const dx = loc.x - e.location.x, dz = loc.z - e.location.z, len = Math.hypot(dx, dz) || 1;
  return (dx * f.x + dz * f.z) / len >= cos;
}

/** A circle of particles on the floor: the warning for something about to land there. */
function markCircle(dim, c, r, particle = "minecraft:villager_angry") {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    fx(dim, particle, { x: c.x + Math.cos(a) * r, y: c.y + 0.3, z: c.z + Math.sin(a) * r });
  }
}

// ---------- Seals: calling the yokai ----------

const sealCooldown = new Map();

export function yokaiProgress(d) {
  d.yokai ??= {};
  return d.yokai;
}

/** Step onto a hall's seal to call its yokai. Returns the boss, or undefined. */
export function trySummon(player, seal) {
  const t = now();
  if (t < (sealCooldown.get(player.id) ?? 0)) return undefined;
  sealCooldown.set(player.id, t + TUNING.sealCooldown);
  const info = YOKAI[seal.boss];
  const dim = player.dimension;
  const present = dim.getEntities({ type: seal.boss, location: hallCenter(info.story), maxDistance: 40 }).filter((e) => e.isValid);
  if (present.length) return undefined;
  if (info.guardian) {
    const done = yokaiProgress(getData(player));
    const left = MINIS.filter((k) => !done[k]).map((k) => Object.values(YOKAI).find((y) => y.key === k).name.split(",")[0]);
    if (left.length) {
      player.sendMessage(`§c[Ponce] The seal stays dark. §7The Oni answers only one who has defeated all three yokai. Still to face: §f${left.join(", ")}§7.`);
      player.playSound("note.bass", { pitch: 0.5 });
      return undefined;
    }
  }
  const at = { x: seal.x + 0.5, y: seal.y, z: seal.z - 6 + 0.5 };
  const boss = dim.spawnEntity(seal.boss, at);
  boss.addTag(ARENA_TAG);
  dim.playSound(info.guardian ? "raid.horn" : "mob.evocation_illager.prepare_summon", at, { volume: 3, pitch: info.guardian ? 0.5 : 0.8 });
  for (const p of playersOn(info.story)) {
    p.onScreenDisplay.setTitle(`§c${info.name.split(",")[0]}`, { subtitle: `§7${info.name.split(", ")[1]}${info.guardian ? ", Guardian of Floor 5" : ""}`, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
  }
  return boss;
}

function sealTick() {
  for (const p of world.getAllPlayers()) {
    if (!p.isValid || !F5.isOnFloor(p.location)) continue;
    const s = F5.storyAt(p.location);
    const seal = F5.SEALS.find((x) => x.story === s);
    if (!seal) continue;
    if (Math.hypot(p.location.x - (seal.x + 0.5), p.location.z - (seal.z + 0.5)) <= 1.6 && Math.abs(p.location.y - seal.y) < 1.5) trySummon(p, seal);
  }
}

// ---------- State ----------

function S(boss) {
  let s = fights.get(boss.id);
  if (!s) {
    const info = YOKAI[boss.typeId];
    s = { info, story: info.story, lastNear: now(), attack: undefined, enraged: false, n: {}, illusionsAt: [...TUNING.illusionsAt],
      dish: 1, openUntil: 0, nextRefill: 0, bowSince: new Map(), grounded: 0, fireOn: false, rings: [] };
    const t = now();
    Object.assign(s.n, { foxfire: t + 60, blink: t + 120, spin: t + 120, grab: t + 200, gust: t + 80, dive: t + 140, volley: t + 220,
      slam: t + 60, charge: t + 140, roar: t + 260, fire: 0 });
    fights.set(boss.id, s);
  }
  return s;
}

// ---------- Kitsune ----------

function kitsuneTick(boss, s, target) {
  const dim = boss.dimension;
  if (now() % 20 === 0) fx(dim, "minecraft:blue_flame_particle", { x: boss.location.x, y: boss.location.y + 2.2, z: boss.location.z }); // the tell: only she trails flame
  const r = ratio(boss);
  if (s.illusionsAt.length && r <= s.illusionsAt[0]) {
    s.illusionsAt.shift();
    const spots = [];
    for (let i = 0; i < TUNING.illusions + 1; i++) {
      const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 8;
      spots.push({ x: C.x + 0.5 + Math.cos(a) * d, y: F5.STORIES[s.story].y + 1, z: C.z + 0.5 + Math.sin(a) * d });
    }
    try { boss.teleport(spots[0]); } catch { /* ignore */ }
    for (const sp of spots.slice(1)) { try { dim.spawnEntity(ILLUSION, sp).addTag("ponce_illusion"); } catch { /* blocked */ } }
    dim.playSound("mob.fox.screech", boss.location, { volume: 3, pitch: 0.7 });
    tellAll(s.story, "§b[Kasumi] §fThe kitsune splits into foxfire illusions! §7Only the real one trails blue flame.");
  }
  const a = s.attack;
  if (a?.kind === "foxfire") {
    if (now() % 5 === 0) for (const c of a.spots) markCircle(dim, c, TUNING.foxfireRadius, "minecraft:blue_flame_particle");
    if (now() < a.until) return;
    s.attack = undefined;
    setPose(boss, 0);
    for (const c of a.spots) {
      fx(dim, "minecraft:knockback_roar_particle", c);
      for (const p of dim.getPlayers({ location: c, maxDistance: TUNING.foxfireRadius + 0.5 })) {
        hit(p, TUNING.foxfireDamage, boss, EntityDamageCause.fire ?? EntityDamageCause.magic);
        try { p.setOnFire(3, true); } catch { /* ignore */ }
      }
    }
    return;
  }
  if (!target) return;
  if (now() >= s.n.foxfire) {
    s.n.foxfire = now() + Math.round(TUNING.foxfireEvery * (r < 0.35 ? 0.7 : 1));
    s.attack = { kind: "foxfire", until: now() + TUNING.foxfireWindup, spots: playersOn(s.story).map((p) => ({ ...p.location })) };
    setPose(boss, 1);
    warnAll(s.story, "§b§l! Foxfire gathers beneath you - move !", TUNING.foxfireWindup + 10);
    return;
  }
  if (now() >= s.n.blink) {
    s.n.blink = now() + TUNING.blinkEvery;
    const a2 = Math.random() * Math.PI * 2, d = 6 + Math.random() * 8;
    fx(dim, "minecraft:large_explosion", boss.location);
    try { boss.teleport({ x: C.x + 0.5 + Math.cos(a2) * d, y: F5.STORIES[s.story].y + 1, z: C.z + 0.5 + Math.sin(a2) * d }); } catch { /* ignore */ }
    dim.playSound("mob.endermen.portal", boss.location, { volume: 1.5, pitch: 1.4 });
  }
}

// ---------- Kappa ----------

function setDish(boss, s, full) {
  s.dish = full ? 1 : 0;
  try { boss.setProperty("ponce:dish", s.dish); } catch { /* ignore */ }
}

function kappaTick(boss, s, target) {
  const dim = boss.dimension;
  // The bow: crouch in front of him and he must bow back, spilling his dish
  if (s.dish === 1 && now() >= s.nextRefill && !s.attack) {
    for (const p of playersOn(s.story)) {
      const ok = p.isSneaking && flat(p.location, boss.location) <= TUNING.bowRange && inFront(boss, p.location, 0.3);
      if (!ok) { s.bowSince.delete(p.id); continue; }
      if (!s.bowSince.has(p.id)) s.bowSince.set(p.id, now());
      if (now() - s.bowSince.get(p.id) >= TUNING.bowTicks) {
        s.bowSince.clear();
        s.attack = { kind: "bow", until: now() + 30 };
        setPose(boss, 1);
        dim.playSound("mob.frog.ambient", boss.location, { volume: 2, pitch: 0.5 });
        tellAll(s.story, "§a[Mizuchi] §fThe kappa bows back politely... §7and the water spills from his dish! He's open - strike!");
        return;
      }
    }
  }
  if (s.dish === 0 && now() >= s.openUntil && !s.attack) {
    setDish(boss, s, true);
    s.nextRefill = now() + TUNING.refillCooldown;
    tellAll(s.story, "§a[Mizuchi] §7The kappa refills his dish from the pool. §fBow to him again.");
  }
  const a = s.attack;
  if (a?.kind === "bow") {
    if (now() < a.until) return;
    s.attack = undefined;
    setPose(boss, 0);
    setDish(boss, s, false);
    s.openUntil = now() + (s.enraged ? 100 : TUNING.openTicks);
    fx(dim, "minecraft:water_splash_particle_manual", { x: boss.location.x, y: boss.location.y + 2.5, z: boss.location.z });
    return;
  }
  if (a?.kind === "spin") {
    if (now() < a.start) return;
    if (a.target?.isValid) {
      const dx = a.target.location.x - boss.location.x, dz = a.target.location.z - boss.location.z, len = Math.hypot(dx, dz) || 1;
      try { boss.applyImpulse({ x: (dx / len) * 0.5, y: 0, z: (dz / len) * 0.5 }); } catch { /* ignore */ }
    }
    for (const p of dim.getPlayers({ location: boss.location, maxDistance: 2.5 })) {
      if (a.hit.has(p.id)) continue;
      a.hit.add(p.id);
      hit(p, TUNING.spinDamage, boss);
      push(p, { x: p.location.x - boss.location.x, z: p.location.z - boss.location.z }, 1.8, 0.5);
    }
    if (now() >= a.until) { s.attack = undefined; setPose(boss, 0); }
    return;
  }
  if (!target) return;
  if (now() >= s.n.spin) {
    s.n.spin = now() + Math.round(TUNING.spinEvery * (s.enraged ? 0.7 : 1));
    s.attack = { kind: "spin", start: now() + TUNING.spinWindup, until: now() + TUNING.spinWindup + TUNING.spinTicks, target, hit: new Set() };
    setPose(boss, 2);
    warnAll(s.story, "§a§l! The kappa tucks into his shell - get clear !", TUNING.spinWindup + 10);
    return;
  }
  if (now() >= s.n.grab) {
    s.n.grab = now() + TUNING.grabEvery;
    let far, fd = 0;
    for (const p of playersOn(s.story)) { const d = flat(p.location, boss.location); if (d > fd) { far = p; fd = d; } }
    if (far && fd > 4) {
      push(far, { x: boss.location.x - far.location.x, z: boss.location.z - far.location.z }, Math.min(2.5, fd / 4), 0.3);
      far.addEffect("slowness", 40, { amplifier: 1 });
      far.sendMessage("§a[Mizuchi] §7A cold, webbed hand drags you through the water toward him.");
    }
  }
}

// ---------- Tengu ----------

function tenguTick(boss, s, target) {
  const dim = boss.dimension;
  const a = s.attack;
  if (s.grounded > now()) { if (now() % 10 === 0) fx(dim, "minecraft:villager_angry", { x: boss.location.x, y: boss.location.y + 3, z: boss.location.z }); return; }
  if (s.grounded && s.grounded <= now()) { s.grounded = 0; setPose(boss, 0); }
  if (a?.kind === "gust") {
    if (now() < a.until) return;
    s.attack = undefined;
    setPose(boss, 0);
    dim.playSound("mob.breeze.wind_burst", boss.location, { volume: 2, pitch: 0.7 });
    const f = facing(boss);
    for (const p of playersOn(s.story)) {
      if (flat(p.location, boss.location) > TUNING.gustRange || !inFront(boss, p.location, 0.4)) continue;
      hit(p, TUNING.gustDamage, boss);
      push(p, f, 3.2, 0.7);
    }
    return;
  }
  if (a?.kind === "dive") {
    if (now() % 5 === 0) markCircle(dim, a.at, TUNING.diveRadius);
    if (now() < a.until) return;
    s.attack = undefined;
    try { boss.teleport({ x: a.at.x, y: a.at.y, z: a.at.z }); } catch { /* ignore */ }
    dim.playSound("random.explode", a.at, { volume: 1.5, pitch: 0.8 });
    fx(dim, "minecraft:huge_explosion_emitter", a.at);
    for (const p of dim.getPlayers({ location: a.at, maxDistance: TUNING.diveRadius + 0.5 })) { hit(p, TUNING.diveDamage, boss); push(p, { x: p.location.x - a.at.x, z: p.location.z - a.at.z }, 1.5, 0.5); }
    s.grounded = now() + TUNING.groundedTicks;
    setPose(boss, 3);
    tellAll(s.story, "§8[Hayate] §fThe tengu crashes into the floor, stunned! §7Strike now - he takes double damage.");
    return;
  }
  if (a?.kind === "volley") {
    if (now() % 5 === 0) for (const c of a.spots) markCircle(dim, c, TUNING.volleyRadius);
    if (now() < a.until) return;
    s.attack = undefined;
    for (const c of a.spots) {
      dim.playSound("random.bowhit", c, { volume: 1.2, pitch: 0.7 });
      for (const p of dim.getPlayers({ location: c, maxDistance: TUNING.volleyRadius + 0.5 })) hit(p, TUNING.volleyDamage, boss, EntityDamageCause.projectile ?? EntityDamageCause.entityAttack);
    }
    return;
  }
  if (!target) return;
  if (now() >= s.n.dive) {
    s.n.dive = now() + TUNING.diveEvery;
    s.attack = { kind: "dive", until: now() + TUNING.diveWindup, at: { ...target.location } };
    setPose(boss, 1);
    warnAll(s.story, "§8§l! Hayate marks you from above - dodge the dive !", TUNING.diveWindup + 10);
    return;
  }
  if (now() >= s.n.volley) {
    s.n.volley = now() + TUNING.volleyEvery;
    const spots = playersOn(s.story).map((p) => ({ ...p.location }));
    for (let i = 0; i < 3; i++) {
      const a2 = Math.random() * Math.PI * 2, d = 3 + Math.random() * 10;
      spots.push({ x: C.x + 0.5 + Math.cos(a2) * d, y: F5.STORIES[s.story].y + 1, z: C.z + 0.5 + Math.sin(a2) * d });
    }
    s.attack = { kind: "volley", until: now() + TUNING.volleyWindup, spots };
    warnAll(s.story, "§8§l! Black feathers fill the air - leave the marked circles !", TUNING.volleyWindup + 10);
    return;
  }
  if (now() >= s.n.gust && flat(target.location, boss.location) <= TUNING.gustRange) {
    s.n.gust = now() + TUNING.gustEvery;
    s.attack = { kind: "gust", until: now() + TUNING.gustWindup };
    setPose(boss, 2);
    warnAll(s.story, "§8§l! Hayate raises his fan - get out from in front of him !", TUNING.gustWindup + 10);
  }
}

// ---------- Oni ----------

function oniTick(boss, s, target) {
  const dim = boss.dimension;
  const r = ratio(boss);
  if (!s.enraged && r <= TUNING.enrageAt) {
    s.enraged = true;
    try { boss.triggerEvent("ponce:enrage"); } catch { /* ignore */ }
    dim.playSound("mob.ravager.roar", boss.location, { volume: 3, pitch: 0.4 });
    tellAll(s.story, "§c[Akagane] §fThe Oni's rage boils over! §7He's faster and hits harder.");
  }
  if (!s.fireOn && r <= TUNING.fireAt) {
    s.fireOn = true;
    s.n.fire = now() + 40;
    tellAll(s.story, "§c[Akagane] §fThe Oni hurls oil onto the lanterns - §6rings of fire roll across the hall! §7Jump over them.");
    for (const p of playersOn(s.story)) p.onScreenDisplay.setTitle("§6Lantern Fire", { subtitle: "§7jump the rings of flame", fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 10 });
  }
  // Rings of fire roll outward from the lanterns; standing on the ring (and not jumping) burns
  if (s.fireOn && now() >= s.n.fire) {
    s.n.fire = now() + Math.round(TUNING.fireEvery * (s.enraged ? 0.75 : 1));
    for (const l of F5.LANTERNS) s.rings.push({ x: l.x + 0.5, z: l.z + 0.5, y: F5.STORIES[s.story].y + 1, r: 0, hit: new Set() });
  }
  for (const ring of s.rings) {
    ring.r += TUNING.ringSpeed;
    if (now() % 2 === 0) for (let i = 0; i < 12; i++) {
      const a2 = (i / 12) * Math.PI * 2;
      fx(dim, "minecraft:basic_flame_particle", { x: ring.x + Math.cos(a2) * ring.r, y: ring.y + 0.2, z: ring.z + Math.sin(a2) * ring.r });
    }
    for (const p of playersOn(s.story)) {
      if (ring.hit.has(p.id) || p.isOnGround === false) continue;
      if (Math.abs(Math.hypot(p.location.x - ring.x, p.location.z - ring.z) - ring.r) <= 0.6) {
        ring.hit.add(p.id);
        hit(p, TUNING.ringDamage, boss, EntityDamageCause.fire ?? EntityDamageCause.magic);
        try { p.setOnFire(2, true); } catch { /* ignore */ }
      }
    }
  }
  s.rings = s.rings.filter((x) => x.r < TUNING.ringMax);

  const a = s.attack;
  if (a?.kind === "slam") {
    if (now() < a.until) return;
    s.attack = undefined;
    setPose(boss, 2);
    system.runTimeout(() => boss.isValid && setPose(boss, 0), 10);
    dim.playSound("random.explode", boss.location, { volume: 2, pitch: 0.5 });
    const f = facing(boss);
    fx(dim, "minecraft:huge_explosion_emitter", { x: boss.location.x + f.x * 3, y: boss.location.y, z: boss.location.z + f.z * 3 });
    for (const p of playersOn(s.story)) {
      const d = flat(p.location, boss.location);
      if ((d <= TUNING.slamRange && inFront(boss, p.location, 0.55)) || d <= 2.5) { hit(p, TUNING.slamDamage, boss); push(p, f, 2, 0.6); }
    }
    return;
  }
  if (a?.kind === "roar") {
    if (now() < a.until) return;
    s.attack = undefined;
    setPose(boss, 0);
    dim.playSound("mob.ravager.roar", boss.location, { volume: 3, pitch: 0.5 });
    for (const p of playersOn(s.story)) if (flat(p.location, boss.location) <= 12) { p.addEffect("slowness", 60, { amplifier: 1 }); p.addEffect("weakness", 60, { amplifier: 0 }); }
    return;
  }
  if (a?.kind === "charge") {
    if (a.phase === "windup") {
      if (now() < a.until) return;
      const t = a.target?.isValid ? a.target.location : boss.location;
      const dx = t.x - boss.location.x, dz = t.z - boss.location.z, len = Math.hypot(dx, dz) || 1;
      a.dir = { x: dx / len, z: dz / len }; a.phase = "dash"; a.until = now() + TUNING.chargeTicks;
      try { boss.applyImpulse({ x: a.dir.x * 1.8, y: 0.1, z: a.dir.z * 1.8 }); } catch { /* ignore */ }
      return;
    }
    try { boss.applyImpulse({ x: a.dir.x * 0.3, y: 0, z: a.dir.z * 0.3 }); } catch { /* ignore */ }
    for (const p of dim.getPlayers({ location: boss.location, maxDistance: 3 })) {
      if (a.hit.has(p.id)) continue;
      a.hit.add(p.id); hit(p, TUNING.chargeDamage, boss); push(p, a.dir, 3, 0.6);
    }
    if (now() >= a.until) s.attack = undefined;
    return;
  }
  if (!target) return;
  const k = s.enraged ? 0.7 : 1;
  if (now() >= s.n.slam && flat(target.location, boss.location) <= TUNING.slamRange) {
    s.n.slam = now() + Math.round(TUNING.slamEvery * k);
    s.attack = { kind: "slam", until: now() + TUNING.slamWindup };
    setPose(boss, 1);
    warnAll(s.story, "§c§l! Akagane raises his kanabo - get out from in front of him !", TUNING.slamWindup + 10);
    return;
  }
  if (now() >= s.n.charge) {
    s.n.charge = now() + Math.round(TUNING.chargeEvery * k);
    s.attack = { kind: "charge", phase: "windup", until: now() + TUNING.chargeWindup, target, hit: new Set() };
    boss.addEffect("slowness", TUNING.chargeWindup, { amplifier: 10, showParticles: false });
    warnAll(s.story, "§c§l! The Oni lowers his horns - move sideways !", TUNING.chargeWindup + 10);
    return;
  }
  if (now() >= s.n.roar) {
    s.n.roar = now() + TUNING.roarEvery;
    s.attack = { kind: "roar", until: now() + TUNING.roarWindup };
    setPose(boss, 3);
    warnAll(s.story, "§c§l! Akagane draws breath to roar !", TUNING.roarWindup + 10);
  }
}

// ---------- Damage rules ----------

/** Called from entityHurt: the kappa's full dish shrugs off blows; a grounded tengu takes double. */
export function onYokaiHurt(boss, damage) {
  const s = fights.get(boss.id);
  if (!s) return;
  const h = boss.getComponent("minecraft:health");
  if (!h || h.currentValue <= 0) return;
  if (boss.typeId === "ponce:kappa" && s.dish === 1) h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + damage * TUNING.dishBlock));
  if (boss.typeId === "ponce:tengu" && s.grounded > now()) h.setCurrentValue(Math.max(1, h.currentValue - damage));
}

// ---------- Tick, leash, cleanup ----------

function tick(boss) {
  const s = S(boss);
  const st = F5.STORIES[s.story];
  const target = nearest(boss, s.story);
  if (target) s.lastNear = now();
  else if (now() - s.lastNear > TUNING.leashTicks) { cleanup(boss); boss.remove(); return; }
  // Leashed to its hall
  if (Math.abs(boss.location.y - (st.y + 1)) > 4 || Math.abs(boss.location.x - (C.x + 0.5)) > st.R - 1 || Math.abs(boss.location.z - (C.z + 0.5)) > st.R - 1) {
    try { boss.teleport(hallCenter(s.story)); } catch { /* ignore */ }
  }
  if (boss.typeId === "ponce:kitsune") kitsuneTick(boss, s, target);
  else if (boss.typeId === "ponce:kappa") kappaTick(boss, s, target);
  else if (boss.typeId === "ponce:tengu") tenguTick(boss, s, target);
  else if (boss.typeId === "ponce:oni") oniTick(boss, s, target);
}

function cleanup(boss) {
  fights.delete(boss.id);
  if (boss.typeId === "ponce:kitsune") for (const e of boss.dimension.getEntities({ type: ILLUSION })) e.remove();
}

/** The yokai halls hold only their yokai: lesser yokai that wander in are sent back into the dark. */
function clearHalls() {
  const dim = world.getDimension("overworld");
  for (const st of F5.STORIES) {
    if (st.role === "maze") continue;
    let list = [];
    try { list = dim.getEntities({ location: { x: C.x + 0.5, y: st.y + 3, z: C.z + 0.5 }, maxDistance: st.R + 2, families: ["ponce_mob"] }); } catch { continue; }
    for (const e of list) {
      if (!e.isValid || YOKAI[e.typeId] || e.typeId === ILLUSION || e.typeId.startsWith("ponce:npc_")) continue;
      if (F5.storyAt(e.location) === st.s) e.remove();
    }
  }
}

function rewardYokai(boss, killer) {
  const info = YOKAI[boss.typeId];
  if (info.guardian) rewardGuardian(boss.dimension, boss.location, { floor: 5, type: boss.typeId, fallen: `${info.name} has fallen`, col: info.col });
  const winners = presentOn(info.story);
  if (killer?.typeId === "minecraft:player" && killer.isValid && !winners.includes(killer)) winners.push(killer);
  for (const p of winners) {
    const d = getData(p);
    const done = yokaiProgress(d);
    const first = !done[info.key];
    done[info.key] = (done[info.key] ?? 0) + 1;
    if (!info.guardian) {
      d.col += info.col;
      notify(p, "boss", boss.typeId);
      p.onScreenDisplay.setTitle("§6Yokai Defeated", { subtitle: `§f${info.name}`, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
      p.sendMessage(`§6[Ponce] §fVictory! §6+${info.col} Col`);
    }
    if (first || Math.random() < TUNING.repeatPieceChance) {
      give(p, new ItemStack(info.piece, 1));
      p.sendMessage(`§d[Ponce] §fThe yokai's spirit leaves you a piece of the §dYokai Regalia§f: ${info.piece === "ponce:kitsune_mask" ? "the Kitsune Mask" : info.piece === "ponce:kappa_cuirass" ? "the Kappa Shell Cuirass" : info.piece === "ponce:tengu_hakama" ? "the Tengu Hakama" : "the Oni-Iron Greaves"}.`);
      p.playSound("random.totem");
    }
    if (!info.guardian && Math.random() < TUNING.soulChance) {
      give(p, new ItemStack("ponce:yokai_soul", 1));
      p.sendMessage("§b[Ponce] §fA §bYokai Soul§f lingers where the yokai fell. §7It powers an Infusion Table.");
    }
    if (!info.guardian && MINIS.every((k) => done[k]) && first) p.sendMessage("§c[Ponce] §fAll three yokai are defeated. §7The Oni's seal on the top floor will answer you now.");
    markDirty(p);
  }
}

// ---------- The lesser yokai ----------

const bleeding = new Map(); // player id -> { left, next }

function onPlayerHurtByYokai(player, attacker) {
  if (attacker.typeId === "ponce:chochin_obake") { try { player.setOnFire(3, true); } catch { /* ignore */ } }
  if (attacker.typeId === "ponce:kamaitachi") bleeding.set(player.id, { left: 3, next: now() + 20 });
  if (attacker.typeId === "ponce:tanuki") push(player, { x: player.location.x - attacker.location.x, z: player.location.z - attacker.location.z }, 1.6, 0.5);
}

function bleedTick() {
  for (const [id, b] of bleeding) {
    if (now() < b.next) continue;
    const p = world.getEntity(id);
    if (!p?.isValid) { bleeding.delete(id); continue; }
    p.applyDamage(2, { cause: EntityDamageCause.magic });
    b.left--; b.next = now() + 20;
    if (b.left <= 0) bleeding.delete(id);
  }
}

export function registerYokai() {
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (!hurtEntity?.isValid) return;
    if (YOKAI[hurtEntity.typeId]) onYokaiHurt(hurtEntity, damage);
    // Striking an illusion makes it burst into foxfire
    if (hurtEntity.typeId === ILLUSION) {
      const at = { ...hurtEntity.location };
      fx(hurtEntity.dimension, "minecraft:knockback_roar_particle", at);
      for (const p of hurtEntity.dimension.getPlayers({ location: at, maxDistance: 3 })) { p.applyDamage(TUNING.illusionBurst, { cause: EntityDamageCause.magic }); try { p.setOnFire(2, true); } catch { /* ignore */ } }
      hurtEntity.remove();
      return;
    }
    const attacker = damageSource?.damagingEntity;
    if (hurtEntity.typeId === "minecraft:player" && attacker?.isValid) onPlayerHurtByYokai(hurtEntity, attacker);
  });
  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    if (!YOKAI[deadEntity.typeId]) return;
    cleanup(deadEntity);
    rewardYokai(deadEntity, damageSource?.damagingEntity);
  });
  system.runInterval(sealTick, 5);
  system.runInterval(clearHalls, 40);
  system.runInterval(bleedTick, 5);
  system.runInterval(() => {
    const dim = world.getDimension("overworld");
    for (const type of Object.keys(YOKAI)) {
      for (const boss of dim.getEntities({ type })) { try { tick(boss); } catch (e) { console.warn(`[Ponce] yokai: ${e}`); } }
    }
  }, 1);
}

export { fights as yokaiFights };
