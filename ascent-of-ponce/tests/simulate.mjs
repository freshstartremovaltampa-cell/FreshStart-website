import { world, system, ItemStack, dim } from "@minecraft/server";
import { log } from "@minecraft/server-ui";
const assert = (c, m) => { if (!c) { console.error("FAIL:", m); process.exitCode = 1; } else console.log("ok:", m); };

// Mob families come from the real entity files, like in the game
import fsMod from "node:fs";
const familyCache = new Map();
function familiesOf(typeId) {
  if (familyCache.has(typeId)) return familyCache.get(typeId);
  let fams = typeId === "minecraft:cow" ? ["mob"] : ["mob", "monster"];
  if (typeId.startsWith("ponce:")) {
    try {
      const j = JSON.parse(fsMod.readFileSync(new URL(`../behavior_pack/entities/${typeId.slice(6)}.json`, import.meta.url)));
      fams = j["minecraft:entity"].components["minecraft:type_family"].family;
    } catch { fams = ["ponce_mob", "mob", "monster"]; }
  }
  familyCache.set(typeId, fams);
  return fams;
}

function makeEntity(typeId, hp, extra = {}) {
  const health = { currentValue: hp, effectiveMax: hp, setCurrentValue(v) { this.currentValue = v; } };
  const e = { id: Math.random().toString(36), typeId, isValid: true, health, killed: false, dimension: dim,
    location: { x: 0, y: 64, z: 0 }, tagList: [], props: {}, getProperty(k) { return this.props[k]; }, events: [], effects: {}, impulses: [], damageTaken: 0,
    getComponent(n) { return n === "minecraft:health" ? health : extra[n]; },
    families: familiesOf(typeId),
    matches(o) { return !o?.families || o.families.every((f) => this.families.includes(f)); }, kill() { this.killed = true; health.currentValue = 0; },
    addTag(t) { this.tagList.push(t); }, removeTag(t) { this.tagList = this.tagList.filter((x) => x !== t); }, hasTag(t) { return this.tagList.includes(t); },
    teleport(loc) { this.location = { ...loc }; },
    dprops: {}, getDynamicProperty(k) { return this.dprops[k]; }, setDynamicProperty(k, v) { this.dprops[k] = v; },
    triggerEvent(ev) { this.events.push(ev); }, setProperty(k, v) { this.props[k] = v; }, applyImpulse(v) { this.impulses.push(v); },
    addEffect(t, d, o) { this.effects[t] = { duration: d, amplifier: o?.amplifier ?? 0 }; }, getEffect(t) { return this.effects[t]; },
    removeEffect(t) { delete this.effects[t]; }, remove() { this.isValid = false; },
    getViewDirection() { return this.view ?? { x: 0, y: 0, z: 1 }; },
    applyDamage(n, o) { this.damageTaken += n; health.currentValue -= n; globalThis.__fire?.("entityHurt", { hurtEntity: this, damage: n, damageSource: { cause: o?.cause ?? "override", damagingEntity: o?.damagingEntity } }); return true; },
    applyKnockback() { this.knocked = true; }, setOnFire(sec) { this.onFire = sec; return true; }, ...extra.self };
  return e;
}
const ARMOR_SLOTS = ["Head", "Chest", "Legs", "Feet"];
function makePlayer(name) {
  const props = {}, effects = {}, msgs = [], items = new Array(36).fill(undefined);
  let held;
  const p = makeEntity("minecraft:player", 20, {
    "minecraft:inventory": { container: { size: 36, getItem: (i) => items[i], setItem: (i, v) => (items[i] = v), addItem: (it) => { items[items.indexOf(undefined)] = it; } } },
    "minecraft:equippable": {
      getEquipment: (slot) => (slot === "Offhand" ? p.offhand : ARMOR_SLOTS.includes(slot) ? p.armor[slot] : held),
      setEquipment: (slot, item) => (slot === "Offhand" ? (p.offhand = item) : ARMOR_SLOTS.includes(slot) ? (p.armor[slot] = item) : (held = item)) },
  });
  Object.assign(p, { name, msgs, items, effects, tags: [], armor: {},
    setHeld: (i) => (held = i), getDynamicProperty: (k) => props[k], setDynamicProperty: (k, v) => (props[k] = v), props,
    getEffect: (t) => effects[t], addEffect: (t, d, o) => (effects[t] = { duration: d, amplifier: o.amplifier }), removeEffect: (t) => delete effects[t],
    selectedSlotIndex: 0, getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
    // Teleports are recorded, not applied, so tests keep players where they put them
    teleport(loc, o) { p.teleportedTo = { ...loc }; p.teleportOptions = o; }, setSpawnPoint(sp) { p.spawnPoint = sp; },
    commands: [], runCommand(c) { p.commands.push(c); return { successCount: 1 }; },
    velocity: { x: 0, y: 0, z: 0 }, getVelocity() { return p.velocity; },
    rotation: { x: 0, y: 0 }, getRotation() { return p.rotation; },
    onScreenDisplay: { setTitle: (t, o) => msgs.push("TITLE " + t + " " + (o?.subtitle ?? "")), setActionBar: (t) => (p.actionBar = t) },
    sendMessage: (m) => msgs.push(m), playSound() {}, hasTag: (t) => p.tags.includes(t) });
  return p;
}

await import("../behavior_pack/scripts/main.js");
const { sessions: forgeSessions } = await import("../behavior_pack/scripts/forging.js");
/** One hammer blow: look up (raise), then look down onto the forge `ticks` later (2 = quick and heavy, 7 = slow and light). */
function swingHammer(p, { ticks = 2 } = {}) {
  p.rotation.x = -40; system.tick(1);
  for (let i = 1; i < ticks; i++) { p.rotation.x = -5; system.tick(1); }
  p.rotation.x = 45; system.tick(1);
}
/** Look along the forge at section i (0 = tip, 8 = tang). */
function aimAt(p, st, i) {
  const dx = st.loc.x + 0.5 - p.location.x, dz = st.loc.z + 0.5 - p.location.z;
  p.rotation.y = (Math.atan2(-dx, dz) * 180) / Math.PI + (i - 4) * 8;
}
/** Crouch at the forge (the bellows) until the metal is at least `to` hot. */
function heatUp(p, to = 88) {
  const st = forgeSessions.get(p.id);
  p.isSneaking = true;
  for (let i = 0; i < 200 && st.heat < to; i++) system.tick(1);
  p.isSneaking = false;
}
/** Forge the current blade well: keep it hot, bring each section down to the outline, quench it at `quench` heat. */
function forgeIt(p, { quench = 70 } = {}) {
  for (let n = 0; n < 300 && forgeSessions.has(p.id); n++) {
    const st = forgeSessions.get(p.id);
    if (st.phase === "quench") { st.heat = quench; swingHammer(p); continue; }
    const i = st.profile.findIndex((v, k) => v > st.target[k]);
    if (st.heat < 70) heatUp(p);
    aimAt(p, st, i);
    swingHammer(p, { ticks: st.profile[i] - st.target[i] >= 2 ? 2 : 7 });
    system.tick(4);
  }
}
const { getData: getDataFor } = await import("../behavior_pack/scripts/data.js");
const fire = (n, e) => world.afterEvents[n].h.forEach((f) => f(e));
globalThis.__fire = fire;

const p = makePlayer("Tester"); world.players.push(p);
fire("playerSpawn", { player: p, initialSpawn: true });
assert(p.items.some((i) => i?.typeId === "ponce:wayfarer_compass"), "compass given on first spawn");
system.tick(60);
assert(p.msgs.some((m) => m.includes("ASCENT OF PONCE")), "welcome title shown");
assert(typeof p.props["ponce:data"] === "string", "data saved to dynamic property");
assert(p.actionBar?.includes("Lv1"), "HUD shows level: " + p.actionBar);

// Kill zombies with an iron sword
const sword = new ItemStack("minecraft:iron_sword", 1, ["minecraft:is_sword"]);
p.setHeld(sword);
for (let i = 0; i < 30; i++) {
  const z = makeEntity("minecraft:zombie", 20);
  fire("entityHurt", { hurtEntity: z, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: p } });
  fire("entityDie", { deadEntity: z, damageSource: { cause: "entityAttack", damagingEntity: p } });
}
system.tick(20);
const d = JSON.parse(p.props["ponce:data"]);
assert(d.level > 1, `leveled up to ${d.level} with ${d.statPoints} points`);
assert(d.mastery.sword > 3 && d.mastery.sword < 9, "30 zombie kills = only " + d.mastery.sword + " sword mastery");
assert(!d.skills.includes("sword_dash"), "Dash Slash still locked after 30 kills");
assert(d.kills === 30, "kills tracked");

// Mace = hammer
p.setHeld(new ItemStack("minecraft:mace"));
const s = makeEntity("minecraft:skeleton", 20);
fire("entityHurt", { hurtEntity: s, damage: 5, damageSource: { cause: "entityAttack", damagingEntity: p } });
system.tick(20);
assert(JSON.parse(p.props["ponce:data"]).mastery.hammer > 0, "mace counts as hammer mastery");

// Allocate stats through the menu (this player already picked a starter, so Status is the first button)
getDataFor(p).starter = "ponce:wayfarers_sword";
globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: 0 }, { canceled: false, formValues: [1, 0, 0, 2] }];
fire("itemUse", { source: p, itemStack: new ItemStack("ponce:wayfarer_compass") });
await new Promise((r) => setTimeout(r, 20));
system.tick(20);
const d2 = JSON.parse(p.props["ponce:data"]);
assert(d2.stats.vit === 2 && d2.stats.str === 1 && d2.statPoints === 0, "stats allocated via menu");
assert(!p.effects.health_boost, "VIT 2 -> no health boost yet");

// Bonus damage lethal -> kill credit
const weak = makeEntity("minecraft:creeper", 20); weak.health.currentValue = 6.05;
p.setHeld(sword);
const before = JSON.parse(p.props["ponce:data"]).kills;
fire("entityHurt", { hurtEntity: weak, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: p } });
weak.health.currentValue = 0.05; // simulate vanilla damage already applied
system.tick(20); // a real swing later, not a rushed one
fire("entityHurt", { hurtEntity: weak, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: p } });
assert(weak.killed, "bonus damage finished the mob");
fire("entityDie", { deadEntity: weak, damageSource: { cause: "none" } });
system.tick(20);
assert(JSON.parse(p.props["ponce:data"]).kills === before + 1, "kill credited to player");

// Hitting a tower mob shows its name, level and HP bar
{
  const j = makeEntity("ponce:meadow_jelly", 12);
  fire("entityHurt", { hurtEntity: j, damage: 3, damageSource: { cause: "entityAttack", damagingEntity: p } });
  assert(p.actionBar.includes("Meadow Jelly") && p.actionBar.includes("Lv1"), "target bar: " + p.actionBar);
  system.tick(10);
  assert(p.actionBar.includes("Meadow Jelly"), "HUD waits while target bar is showing");
  const xpBefore = JSON.parse(p.props["ponce:data"]);
  fire("entityDie", { deadEntity: j, damageSource: { cause: "entityAttack", damagingEntity: p } });
  system.tick(20);
  const after = JSON.parse(p.props["ponce:data"]);
  assert(after.kills === xpBefore.kills + 1, "jelly kill counted");
}

// Respawn without compass gets a new one
p.items.fill(undefined);
fire("playerSpawn", { player: p, initialSpawn: false });
assert(p.items.some((i) => i?.typeId === "ponce:wayfarer_compass"), "compass returned on respawn");

// Active minute mastery
system.tick(1200);
assert(JSON.parse(p.props["ponce:data"]).weaponMinutes.sword >= 1, "weapon minutes tracked");
console.log("forms shown:", log.length);

// Pacing: simulate an hour of fighting (2 zombie kills/min, 3 hits each) and report mastery
{
  const q = makePlayer("Pacer"); world.players.push(q);
  fire("playerSpawn", { player: q, initialSpawn: true });
  q.setHeld(new ItemStack("minecraft:diamond_sword", 1, ["minecraft:is_sword"]));
  const hours = {};
  for (let min = 1; min <= 60 * 50; min++) {
    for (let k = 0; k < 2; k++) {
      const z = makeEntity("minecraft:zombie", 20000);
      for (let h = 0; h < 3; h++) fire("entityHurt", { hurtEntity: z, damage: 1, damageSource: { cause: "entityAttack", damagingEntity: q } });
      fire("entityDie", { deadEntity: z, damageSource: { cause: "entityAttack", damagingEntity: q } });
    }
    system.tick(1200);
    if (min % 60 === 0) { system.tick(20); hours[min / 60] = JSON.parse(q.props["ponce:data"]).mastery.sword; }
  }
  const at = (m) => Object.entries(hours).find(([, v]) => v >= m)?.[0] ?? ">50";
  console.log(`pacing: 25 -> ${at(25)}h, 150 -> ${at(150)}h, 375 -> ${at(375)}h, 600 -> ${at(600)}h`);
  assert(Number(at(600)) <= 25, "Dual Wield (600 mastery) reachable in ~20h of nonstop fighting");
}

// ---------- Floor 1 boss ----------
{
  const { getData } = await import("../behavior_pack/scripts/data.js");
  const { ARENA } = await import("../behavior_pack/scripts/floor1_gen.js");
  const AX = ARENA.x, AZ = ARENA.z, AY = ARENA.y + 1; // the fight happens in the Guardian's Arena
  const { TUNING: BT } = await import("../behavior_pack/scripts/bosses.js");
  const HP = 1100;
  dim.factory = (id, loc) => { const e = makeEntity(id, id === "ponce:ironhide" ? HP : 24); e.location = { ...loc }; return e; };
  const b = makePlayer("BossTester"); world.players.push(b);
  b.location = { x: AX + 0, y: AY, z: AZ + 0 }; b.dimension = dim;
  b.applyDamage = (n) => { b.health.currentValue -= n; b.hitByBoss = (b.hitByBoss ?? 0) + n; };
  b.applyKnockback = () => (b.knocked = true);
  fire("playerSpawn", { player: b, initialSpawn: true });
  const horn = new ItemStack("ponce:boar_kings_call");
  b.items[0] = horn;
  fire("itemUse", { source: b, itemStack: horn });
  assert(dim.getEntities({ type: "ponce:ironhide" }).length === 0 && b.msgs.some((m) => m.includes("unlock a weapon skill")), "horn refuses without a skill");

  getData(b).skills.push("sword_dash");
  b.location = { x: AX + 60, y: AY, z: AZ };
  fire("itemUse", { source: b, itemStack: horn });
  assert(dim.getEntities({ type: "ponce:ironhide" }).length === 0 && b.items[0] === horn && b.msgs.some((m) => m.includes("Guardian's Arena") && m.includes("west")),
    "outside the arena the horn does nothing and points the way (west, here)");
  b.location = { x: AX, y: AY, z: AZ };
  fire("itemUse", { source: b, itemStack: horn });
  const boss = dim.getEntities({ type: "ponce:ironhide" })[0];
  assert(boss && b.items[0] === undefined, "horn summons Ironhide and is consumed");
  assert(Math.abs(boss.location.x - (AX + 0.5)) < 0.01 && Math.abs(boss.location.z - (AZ + 0.5)) < 0.01 && boss.tagList.includes("ponce_arena"), "Ironhide appears on the arena dais");
  boss.location = { x: AX + 40, y: AY, z: AZ }; system.tick(2);
  assert(Math.hypot(boss.location.x - AX, boss.location.z - AZ) < 2, "leash: dragged out of the arena, he's pulled back to the dais");
  fire("itemUse", { source: b, itemStack: horn });
  assert(dim.getEntities({ type: "ponce:ironhide" }).length === 1, "can't summon a second boss nearby");

  // Thick hide
  b.setHeld(new ItemStack("minecraft:stone_sword", 1, ["minecraft:is_sword"]));
  boss.health.currentValue = HP - 6;
  fire("entityHurt", { hurtEntity: boss, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: b } });
  assert(Math.abs(boss.health.currentValue - (HP - 6 * 0.4)) < 0.6, "stone sword deals ~40%: hp " + boss.health.currentValue.toFixed(1));
  b.setHeld(new ItemStack("minecraft:iron_sword", 1, ["minecraft:is_sword"]));
  system.tick(20);
  const hp0 = boss.health.currentValue - 7; boss.health.currentValue = hp0;
  fire("entityHurt", { hurtEntity: boss, damage: 7, damageSource: { cause: "entityAttack", damagingEntity: b } });
  assert(boss.health.currentValue <= hp0, "iron sword deals full damage");

  // Herd calls at 70% and 40%, capped at 4 minions
  const minionCount = () => dim.getEntities({ type: "ponce:tusk_boar", tags: ["ponce_minion"] }).length;
  boss.health.currentValue = HP * 0.75; system.tick(2);
  assert(minionCount() === 0, "no herd call above 70%");
  boss.health.currentValue = HP * 0.65; system.tick(2);
  assert(minionCount() === 2 && dim.getEntities({ tags: ["ponce_minion"] }).every((m) => m.events.includes("ponce:enrage")), "70%: summons 2 hostile boars");
  boss.health.currentValue = HP * 0.55; system.tick(2);
  assert(minionCount() === 2, "only two herd calls: nothing more at 55%");

  // Earthshaker: player hugging the boss below 50%
  boss.health.currentValue = HP * 0.45; system.tick(2);
  b.location = { x: AX + 0, y: AY, z: AZ + 3 }; boss.location = { x: AX + 0, y: AY, z: AZ + 0 };
  let rearWarn = false;
  for (let i = 0; i < 400 && !b.hitByBoss; i++) { system.tick(1); if (b.actionBar?.includes("rears up")) rearWarn = true; }
  assert(rearWarn, "stomp is telegraphed");
  assert(b.hitByBoss === BT.stompDamage && b.knocked, `stomp hits everyone within ${BT.stompRadius} blocks for ${BT.stompDamage}`);

  boss.health.currentValue = HP * 0.38; system.tick(2);
  assert(minionCount() === 4, "40%: summons 2 more");
  assert(!boss.events.includes("ponce:enrage"), "not enraged above 25%");
  boss.health.currentValue = HP * 0.24; system.tick(2);
  assert(boss.events.includes("ponce:enrage"), "enraged below 25%");
  boss.health.currentValue = HP * 0.15; system.tick(2);
  assert(minionCount() === 4, "no more boars after the second call (4 at most)");

  // Charge: player stands in the path
  b.hitByBoss = 0; b.knocked = false;
  b.location = { x: AX + 0, y: AY, z: AZ + 3 };
  let warned = false;
  for (let i = 0; i < 300 && !b.hitByBoss; i++) { system.tick(1); if (b.actionBar?.includes("about to charge")) warned = true; if (boss.impulses.length) b.location = { x: AX + 0, y: AY, z: AZ + 1 }; }
  assert(warned, "charge is telegraphed");
  assert(b.hitByBoss === BT.chargeDamage && b.knocked, `charge hits for ${BT.chargeDamage} with knockback: ` + b.hitByBoss);

  // Dodge: player keeps out of the charge line
  b.hitByBoss = 0; b.knocked = false; b.location = { x: AX + 0, y: AY, z: AZ + 6 };
  for (let i = 0; i < 200; i++) { system.tick(1); if (boss.impulses.length > 10) b.location = { x: AX + 6, y: AY, z: AZ + 6 }; }
  assert(!b.hitByBoss, "sidestepping avoids the charge");

  // Kill
  b.location = { x: AX + 0, y: AY, z: AZ + 2 };
  const before = getData(b);
  const col0 = before.col, sword0 = before.mastery.sword;
  fire("entityDie", { deadEntity: boss, damageSource: { cause: "entityAttack", damagingEntity: b } });
  boss.isValid = false;
  const after = getData(b);
  assert(after.highestFloor === 2 && after.col === col0 + 100, "floor 1 cleared, +100 Col");
  assert(after.mastery.sword - sword0 > 8, "boss gives a big mastery boost: +" + (after.mastery.sword - sword0).toFixed(2));
  assert(dim.getEntities({ tags: ["ponce_minion"] }).length === 0, "minions released when boss dies");
  assert(b.msgs.some((m) => m.includes("FLOOR 1 CLEARED")), "victory title");
}

// ---------- Burrow Mole and Moss Golemite ----------
{
  const t = world.players.find((x) => x.name === "BossTester");
  const mole = dim.spawnEntity("ponce:burrow_mole", { x: 20, y: 64, z: 20 });
  mole.props["ponce:burrowed"] = true;
  t.location = { x: 30, y: 64, z: 30 }; system.tick(10);
  assert(!mole.events.includes("ponce:emerge"), "mole stays hidden when nobody is near");
  t.location = { x: 22, y: 64, z: 21 }; system.tick(10);
  assert(mole.events.includes("ponce:emerge"), "mole bursts out when a player is within 4 blocks");

  const g = dim.spawnEntity("ponce:moss_golemite", { x: 0, y: 64, z: 0 });
  g.health.effectiveMax = 40;
  t.setHeld(new ItemStack("minecraft:mace"));
  system.tick(20);
  g.health.currentValue = 40 - 6;
  fire("entityHurt", { hurtEntity: g, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: t } });
  assert(g.health.currentValue < 31.2 && g.health.currentValue > 30.5, "hammer deals +50% to golemite: " + g.health.currentValue.toFixed(2));
  t.setHeld(new ItemStack("minecraft:iron_sword", 1, ["minecraft:is_sword"]));
  system.tick(20);
  const before = g.health.currentValue - 6; g.health.currentValue = before;
  fire("entityHurt", { hurtEntity: g, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: t } });
  assert(g.health.currentValue > before + 2, "sword deals reduced damage to golemite");
  const kills0 = getDataFor(t).kills;
  g.health.currentValue = 0.5; // vanilla hit already landed; the +50% bonus (0.75) finishes it
  t.setHeld(new ItemStack("minecraft:mace"));
  system.tick(20);
  fire("entityHurt", { hurtEntity: g, damage: 1.5, damageSource: { cause: "entityAttack", damagingEntity: t } });
  assert(g.killed, "hammer bonus can finish the golemite");
  fire("entityDie", { deadEntity: g, damageSource: { cause: "none" } });
  assert(getDataFor(t).kills === kills0 + 1, "golemite kill credited to player");
}

// ================= Phase 2: weapons and skills =================
{
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { useSkill, IMPLEMENTED } = await import("../behavior_pack/scripts/abilities.js");
  const { SKILLS } = await import("../behavior_pack/scripts/skills.js");
  const { cooldowns } = await import("../behavior_pack/scripts/effects.js");
  const ponce = (id) => {
    const d = WEAPON_DEFS[`ponce:${id}`];
    return new ItemStack(`ponce:${id}`, 1, [`ponce:${d.type}`, "ponce:weapon", "ponce:tier_iron"], d.durability);
  };
  dim.factory = (id, loc) => { const e = makeEntity(id, 100); e.location = { ...loc }; return e; };
  const w = makePlayer("Weaponmaster"); world.players.push(w);
  Object.assign(w, { dimension: dim, location: { x: 100, y: 64, z: 0 }, isSneaking: false,
    getEntitiesFromViewDirection: () => dim.getEntities({ location: w.location, maxDistance: 10 }).filter((e) => e.location.z > w.location.z && e.isValid).map((entity) => ({ entity })) });
  fire("playerSpawn", { player: w, initialSpawn: true });
  const d = getDataFor(w);
  const enemy = (dx, dz, hp = 100) => { const e = dim.spawnEntity("ponce:tusk_boar", { x: 100 + dx, y: 64, z: dz }); e.health.currentValue = e.health.effectiveMax = hp; return e; };
  const clear = () => { for (const e of dim.entities) e.isValid = false; };
  const hit = (target, dmg) => { target.health.currentValue -= dmg; fire("entityHurt", { hurtEntity: target, damage: dmg, damageSource: { cause: "entityAttack", damagingEntity: w } }); };
  system.tick(40);
  w.teleport = (loc) => { w.location = { ...loc }; w.teleported = true; }; // real movement for Shadow Step, after the first-login trip

  // Requirements
  const sword = ponce("iron_longsword"); w.setHeld(sword);
  let t = enemy(0, 2);
  hit(t, 7);
  assert(Math.abs(t.health.currentValue - (100 - 7 * 0.25)) < 0.3, "unmet requirements: 25% damage, hp " + t.health.currentValue.toFixed(2));
  assert(w.msgs.some((m) => m.includes("can't handle the Iron Longsword")), "player is told why");
  Object.assign(d, { level: 10 }); Object.assign(d.stats, { str: 20, dex: 20, agi: 20, vit: 20 });
  system.tick(20);
  t.health.currentValue = 100;
  hit(t, 7);
  assert(t.health.currentValue < 93, "requirements met: full damage plus STR bonus");
  assert(sword.lore.length > 0 && sword.lore.some((l) => l.includes("Requires")), "tooltip added to held weapon");
  assert(sword.dur.damage >= 1, "weapon loses durability on hit");

  // Swing pacing: greatsword spam
  clear(); w.setHeld(ponce("iron_greatsword")); system.tick(40);
  t = enemy(0, 2, 1000);
  hit(t, 11); const afterFirst = t.health.currentValue;
  system.tick(5);
  hit(t, 11); const secondLoss = afterFirst - t.health.currentValue;
  assert(secondLoss < 11 * 1.4 * 0.4, "rushed greatsword swing deals much less: " + secondLoss.toFixed(1));
  assert(w.effects.slowness?.amplifier === 0, "greatsword applies Slowness I while held");
  w.setHeld(ponce("iron_dagger")); system.tick(10);
  assert(!w.effects.slowness && w.effects.speed?.amplifier >= 1, "dagger: no slowness, extra speed level");

  // Skills: none unlocked yet
  clear(); w.setHeld(sword); w.msgs.length = 0;
  useSkill(w, sword);
  assert(w.actionBar.includes("No One-Handed Sword skills yet"), "no skill yet: " + w.actionBar);

  // Dash Slash
  d.skills.push("sword_dash");
  t = enemy(0, 2);
  useSkill(w, sword); system.tick(6);
  assert(t.health.currentValue < 100 - 7 * 1.5, "Dash Slash hits the enemy in front: " + t.health.currentValue.toFixed(1));
  const hp1 = t.health.currentValue;
  useSkill(w, sword); system.tick(6);
  assert(t.health.currentValue === hp1 && w.actionBar.includes("ready in"), "cooldown blocks a second use");

  system.tick(120);
  useSkill(w, sword); system.tick(6);
  assert(t.health.currentValue < hp1, "usable again after the cooldown");
  // Dash Slash cuts an enemy you dash up to (out of reach when you start), and still lands right after
  // a normal swing, when Minecraft briefly ignores damage on the target
  system.tick(600);
  const tWasValid = t.isValid; t.isValid = false;
  const dashTarget = enemy(0, 5);
  dashTarget.applyDamage = () => true; // "landed", but ignored (hit immunity)
  const dashFrom = { ...w.location };
  useSkill(w, sword);
  system.tick(3);
  w.location = { ...dashFrom, z: dashFrom.z + 3 }; // the dash carries you forward
  system.tick(6);
  assert(dashTarget.health.currentValue < 100 - 7 * 1.5, "Dash Slash hits an enemy you dash into, even through hit immunity: " + dashTarget.health.currentValue.toFixed(1));
  w.location = dashFrom; dashTarget.isValid = false; t.isValid = tWasValid;
  system.tick(600);

  // Sneak to cycle
  d.skills.push("sword_combo");
  w.isSneaking = true; useSkill(w, sword); w.isSneaking = false;
  assert(d.activeSkill.sword === "sword_combo" && w.actionBar.includes("Triple Arc"), "sneak + use equips the next skill");

  // Hammer slam: AoE around you only
  clear(); const hammer = ponce("iron_warhammer"); w.setHeld(hammer); d.skills.push("hammer_slam");
  const near = [enemy(2, 0), enemy(-2, 1), enemy(0, -3)], far = enemy(8, 0);
  useSkill(w, hammer);
  assert(near.every((e) => e.health.currentValue < 100) && far.health.currentValue === 100, "Ground Slam hits everything within 4 blocks, nothing beyond");

  // Spear pierce: only in a line ahead
  clear(); const spear = ponce("iron_spear"); w.setHeld(spear); d.skills.push("spear_pierce");
  const line = [enemy(0, 2), enemy(0.5, 5)], side = enemy(4, 2), behind = enemy(0, -2);
  useSkill(w, spear);
  assert(line.every((e) => e.health.currentValue < 100) && side.health.currentValue === 100 && behind.health.currentValue === 100, "Piercing Line hits only enemies in the line");

  // Riposte
  clear(); const rapier = ponce("iron_rapier"); w.setHeld(rapier); d.skills.push("rapier_riposte"); d.activeSkill.rapier = "rapier_riposte";
  const attacker = enemy(0, 2);
  useSkill(w, rapier);
  w.health.currentValue = 14; // took a 6-damage hit
  fire("entityHurt", { hurtEntity: w, damage: 6, damageSource: { cause: "entityAttack", damagingEntity: attacker } });
  assert(w.health.currentValue === 20 && attacker.health.currentValue < 100 - 6 * 2, "Riposte negates the hit and counters");

  // Backstab
  clear(); const dagger = ponce("iron_dagger"); w.setHeld(dagger); d.skills.push("dagger_backstab"); system.tick(20);
  const realRand = Math.random; Math.random = () => 0.99; // no crits, so the comparison isn't random
  const facingAway = enemy(0, 2); // faces +z, away from the player
  hit(facingAway, 5); const back = 100 - facingAway.health.currentValue;
  system.tick(20);
  const facingMe = enemy(1, 2); facingMe.view = { x: 0, y: 0, z: -1 };
  hit(facingMe, 5); const front = 100 - facingMe.health.currentValue;
  assert(back > front * 1.4, `Backstab: ${back.toFixed(1)} from behind vs ${front.toFixed(1)} from the front`);
  Math.random = realRand;

  // Dual Wield follow-up and Twin Tempest
  clear(); w.setHeld(sword); w.offhand = undefined; d.skills.push("dual_wield");
  d.activeSkill.sword = "twin_tempest";
  d.skills.push("twin_tempest");
  cooldowns.delete(w.id);
  useSkill(w, sword);
  assert(w.actionBar.includes("needs a Ponce sword in your offhand") && !cooldowns.get(w.id)?.twin_tempest, "Twin Tempest refuses without an offhand sword, no cooldown");
  w.offhand = ponce("tuskfang_blade");
  t = enemy(0, 2, 1000); system.tick(20);
  hit(t, 7); const afterMain = t.health.currentValue;
  system.tick(11);
  assert(t.health.currentValue < afterMain, "Dual Wield: offhand follows up 10 ticks later");
  const beforeTempest = t.health.currentValue;
  useSkill(w, sword); system.tick(50);
  assert(beforeTempest - t.health.currentValue > 6 * 7 * 0.9, "Twin Tempest lands six strikes: " + (beforeTempest - t.health.currentValue).toFixed(1));

  // Axe bleed ticks
  clear(); const axe = ponce("iron_battleaxe"); w.setHeld(axe); d.skills.push("axe_bleed"); system.tick(40);
  t = enemy(0, 2);
  hit(t, 8); const afterAxe = t.health.currentValue;
  system.tick(40);
  assert(t.health.currentValue < afterAxe, "Rend bleed keeps damaging over time");

  // Smoke test: every active skill fires without errors
  clear();
  for (const s of SKILLS) if (!d.skills.includes(s.id)) d.skills.push(s.id);
  d.level = 50; Object.assign(d.stats, { str: 60, dex: 60, agi: 60, vit: 60 });
  const tierOne = { sword: "iron_longsword", dagger: "iron_dagger", rapier: "iron_rapier", hammer: "iron_warhammer", axe: "iron_battleaxe", spear: "iron_spear", katana: "iron_katana", greatsword: "iron_greatsword" };
  w.offhand = ponce("tuskfang_blade");
  const missing = SKILLS.filter((s) => s.kind === "active" && !IMPLEMENTED.includes(s.id)).map((s) => s.id);
  assert(missing.length === 0, "every active skill is implemented " + missing.join(","));
  let errors = 0;
  for (const s of SKILLS.filter((x) => x.kind === "active")) {
    cooldowns.delete(w.id);
    const item = ponce(tierOne[s.weapon]); w.setHeld(item); d.activeSkill[s.weapon] = s.id;
    enemy(0, 2, 500); enemy(1, 3, 500);
    try { useSkill(w, item); system.tick(60); } catch (e) { errors++; console.error(s.id, e); }
  }
  assert(errors === 0, "all active skills run cleanly");
}

// ================= Phase 3: jobs =================
{
  const { sessions } = await import("../behavior_pack/scripts/forging.js");
  const { pots } = await import("../behavior_pack/scripts/cooking.js");
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { damageMultiplier, effectiveStats } = await import("../behavior_pack/scripts/progression.js");
  const { meetsWeaponReq } = await import("../behavior_pack/scripts/weapons.js");
  // Read tags straight from the generated item files, like the game does
  const fs = await import("node:fs");
  ItemStack.registry = Object.fromEntries(Object.entries(WEAPON_DEFS).map(([id, w]) => {
    const json = JSON.parse(fs.readFileSync(new URL(`../behavior_pack/items/weapons/${id.split(":")[1]}.json`, import.meta.url)));
    return [id, { tags: json["minecraft:item"].components["minecraft:tags"].tags, durability: w.durability }];
  }));
  const { ARMOR_DEFS: ARMOR_REG } = await import("../behavior_pack/scripts/armor_data.js");
  for (const [id, a] of Object.entries(ARMOR_REG)) ItemStack.registry[id] = { tags: ["ponce:armor"], durability: a.durability };
  const fireBefore = (n, e) => { world.beforeEvents[n].h.forEach((f) => f(e)); return e; };
  const flush = () => new Promise((r) => setTimeout(r, 5));

  const j = makePlayer("Crafter"); world.players.push(j);
  Object.assign(j, { dimension: dim, location: { x: 300.5, y: 64, z: 0.5 }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: j, initialSpawn: true });
  const d = getDataFor(j);
  const count = (id) => j.items.filter((i) => i?.typeId === id).reduce((n, i) => n + i.amount, 0);
  const pick = (tier) => new ItemStack(`minecraft:${tier}_pickaxe`, 1, ["minecraft:is_pickaxe", `minecraft:${tier}_tier`]);

  // ---- Mining ----
  const node = dim.setBlock({ x: 300, y: 10, z: 0 }, "ponce:ironheart_node");
  const silverNode = dim.setBlock({ x: 302, y: 10, z: 0 }, "ponce:glimmer_silver_node");
  let ev = fireBefore("playerBreakBlock", { block: silverNode, player: j, itemStack: pick("iron"), cancel: false });
  assert(ev.cancel, "Mining level 1 can't mine Glimmer Silver (needs 12)");
  system.tick(2);
  assert(j.msgs.some((m) => m.includes("needs Mining level")), "player told which Mining level is needed");
  ev = fireBefore("playerBreakBlock", { block: node, player: j, itemStack: { typeId: "minecraft:stick", hasTag: () => false }, cancel: false });
  assert(ev.cancel, "Ironheart still needs a pickaxe");
  ev = fireBefore("playerBreakBlock", { block: node, player: j, itemStack: pick("wooden"), cancel: false });
  assert(!ev.cancel && d.jobs.mining.level === 1, "Ironheart can be mined at Mining 1 with a wooden pickaxe");
  const xp0 = d.jobs.mining.xp;
  fire("playerBreakBlock", { block: node, brokenBlockPermutation: { type: { id: "ponce:ironheart_node" } }, player: j, dimension: dim });
  assert(node.typeId === "ponce:depleted_node", "mined node becomes a Depleted Node");
  assert(dim.drops.some((x) => x.stack.typeId === "ponce:raw_ironheart"), "drops Raw Ironheart");
  assert(d.jobs.mining.xp > xp0 || d.jobs.mining.level > 5, "Mining XP gained");
  assert(world.getDynamicProperty("ponce:depleted_nodes").includes("ponce:ironheart_node"), "regrow timer saved in the world");
  system.tick(20 * 30);
  assert(node.typeId === "ponce:depleted_node", "still depleted after 30s (Ironheart regrows in 60s)");
  system.tick(20 * 31);
  assert(node.typeId === "ponce:ironheart_node", "node regrows after 60s");

  const copper = dim.setBlock({ x: 301, y: 10, z: 0 }, "ponce:ember_copper_node");
  j.getGameMode = () => "Creative";
  fire("playerBreakBlock", { block: copper, brokenBlockPermutation: { type: { id: "ponce:ember_copper_node" } }, player: j, dimension: dim });
  assert(copper.typeId === "ponce:ember_copper_node", "creative mode breaks nodes normally (for building)");
  j.getGameMode = () => "Survival";

  // ---- Forging ----
  const forge = dim.setBlock({ x: 300, y: 64, z: 1 }, "ponce:smithing_forge");
  const order = Object.entries(WEAPON_DEFS).filter(([, x]) => x.forge).sort(([, a], [, b]) => a.tier - b.tier || a.type.localeCompare(b.type)).map(([id]) => id);
  const giveMats = (id) => { for (const m of WEAPON_DEFS[id].forge.materials) j.items[j.items.indexOf(undefined)] = new ItemStack(m.item, m.count); };
  const startForge = async (id) => {
    giveMats(id);
    globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: order.indexOf(id) }, { canceled: false, selection: 0 }];
    const e = fireBefore("playerInteractWithBlock", { block: forge, player: j, isFirstEvent: true, cancel: false });
    system.tick(1); await flush();
    return e;
  };
  const punch = () => fire("entityHitBlock", { damagingEntity: j, hitBlock: forge });
  const forged = (id) => j.items.filter((i) => i?.typeId === id);

  const F = await import("../behavior_pack/scripts/forging.js");
  // Quality odds rise with Smithing level
  assert(F.qualityChance("masterwork", 1) <= 0.05 && F.qualityChance("fine", 1) <= 0.25, "at Smithing 1, Fine and Masterwork results are unlikely");
  assert(F.qualityChance("masterwork", 10) > F.qualityChance("masterwork", 1) && F.qualityChance("masterwork", 20) === 1 && F.qualityChance("fine", 16) === 1,
    "the odds rise with Smithing level (Fine certain at 16, Masterwork at 20)");
  let mw = 0, fine = 0;
  for (let i = 0; i < 2000; i++) { const q = F.rollQuality("masterwork", 1); if (q === "masterwork") mw++; else if (q === "fine") fine++; }
  assert(mw / 2000 < 0.1 && fine / 2000 < 0.4, `perfect strikes at Smithing 1: ${(mw / 20).toFixed(0)}% Masterwork, ${(fine / 20).toFixed(0)}% Fine, the rest Standard`);
  assert(F.rollQuality("standard", 1) === "standard" && F.rollQuality("crude", 1) === "crude", "the roll never makes a result worse than Standard or better than earned");
  d.jobs.smithing.level = 20; // the rest of this block checks the minigame itself, without the level roll
  const e1 = await startForge("ponce:iron_longsword");
  assert(e1.cancel, "using the forge doesn't place blocks on it");
  assert(sessions.has(j.id), "forging session started");
  assert(count("ponce:ironheart_ingot") === 0 && count("ponce:ember_copper_ingot") === 0, "materials consumed");
  assert(count("ponce:smith_hammer") === 1, "your first forge job comes with a Smith's Hammer");
  const hammer = j.items.find((i) => i?.typeId === "ponce:smith_hammer");
  j.setHeld(hammer);
  let st = sessions.get(j.id);
  assert(st.target.join() === F.TARGETS.sword.join() && st.profile.every((v) => v === F.START_THICKNESS), "the metal starts as a thick blank, beside the sword's outline");
  assert(new Set(["sword", "dagger", "rapier", "katana", "greatsword", "axe", "hammer", "spear"].map((t) => F.TARGETS[t].join())).size === 8, "every weapon type has its own outline");
  aimAt(j, st, 0); system.tick(1);
  const tip = st.section;
  aimAt(j, st, 8); system.tick(1);
  assert(tip === 0 && st.section === 8, "looking left and right along the forge picks the tip or the tang");
  assert(F.renderForge(st).includes("Outline") && F.renderForge(st).includes("section 9/9"), "the display shows the outline, the blade and the picked section");
  st.heat = 45; aimAt(j, st, 4);
  let before = st.profile.join();
  swingHammer(j);
  assert(st.profile.join() === before && st.cracks === 0, "cherry-red metal is too cold to shape");
  st.heat = 10; system.tick(5);
  swingHammer(j);
  assert(st.cracks === 1 && st.profile.join() === before, "striking cold metal cracks it");
  const h0 = st.heat;
  j.isSneaking = true; system.tick(20); j.isSneaking = false;
  assert(st.heat > h0 + 30 && F.heatName(st.heat).length > 0, "crouching at the forge pumps the bellows and heats the metal");
  st.heat = 90; aimAt(j, st, 4); swingHammer(j); system.tick(4);
  assert(st.profile[4] === 3, "a quick, full swing knocks 2 off a section");
  const blade = dim.entities.find((e) => e.isValid && e.typeId === "ponce:forge_work");
  assert(blade && Math.abs(blade.location.x - 300.5) < 0.01 && Math.abs(blade.location.y - 65) < 0.01, "a blade blank lies on top of the forge while you work");
  assert(blade.getProperty("ponce:s4") === 3 && blade.getProperty("ponce:s0") === 5, "the blade on the forge takes the shape you hammer into it");
  assert(blade.getProperty("ponce:heat") === F.heatLevel(st.heat) && F.heatLevel(99) === 4 && F.heatLevel(60) === 2 && F.heatLevel(10) === 0,
    "and it glows by heat (dull, cherry, orange, yellow, white)");
  st.heat = 90; aimAt(j, st, 5); swingHammer(j, { ticks: 7 }); system.tick(4);
  assert(st.profile[5] === 4, "a slow swing knocks off 1");
  st.heat = 90; system.tick(1); punch(); system.tick(4);
  assert(st.profile[5] === 3, "a punch is a light blow (1)");
  st.heat = 90; const p0 = st.profile.join();
  j.rotation.x = -40; system.tick(1); j.rotation.x = 0; system.tick(12); j.rotation.x = 45; system.tick(1);
  assert(st.profile.join() === p0, "raising the hammer and lowering it slowly doesn't strike");
  j.setHeld(undefined); st.heat = 90; swingHammer(j);
  assert(st.profile.join() === p0, "swinging with an empty hand does nothing (hold the hammer)");
  j.setHeld(hammer);
  sessions.delete(j.id);
  system.tick(100);
  assert(!blade.isValid, "a blade left without a job is cleared off the forge");

  // A clean job: right heat, every section on the outline, quenched orange
  await startForge("ponce:iron_longsword");
  forgeIt(j);
  let sword = forged("ponce:iron_longsword").pop();
  assert(sword?.getDynamicProperty("ponce:quality") === "masterwork", "shaped to the outline and quenched orange: a Masterwork: " + sword?.getDynamicProperty("ponce:quality"));
  assert(sword.nameTag.includes("Masterwork") && sword.lore.some((l) => l.includes("Masterwork")), "quality shown in name and tooltip");
  assert(d.jobs.smithing.xp > 0 || d.jobs.smithing.level > 1, "Smithing XP gained");
  assert(j.msgs.some((m) => m.includes("Shape off by 0.0") && m.includes("perfect quench")), "the smith is told how close the shape was and how the quench went");
  assert(!dim.entities.some((e) => e.isValid && e.typeId === "ponce:forge_work"), "the finished blade leaves the forge (it's in your hands)");

  // Mistakes cost quality: over-working a section, burning it in the forge, a cold quench
  await startForge("ponce:iron_longsword");
  st = sessions.get(j.id);
  heatUp(j); aimAt(j, st, 0);
  for (let i = 0; i < 3; i++) { swingHammer(j); system.tick(4); }
  assert(st.profile[0] === 0 && F.renderForge(st).length > 0, "hammering past the outline takes metal you can't put back");
  forgeIt(j);
  assert(forged("ponce:iron_longsword").pop()?.getDynamicProperty("ponce:quality") === "fine", "one over-worked section: Fine, not Masterwork");
  await startForge("ponce:iron_longsword");
  st = sessions.get(j.id);
  st.heat = 99; j.isSneaking = true; system.tick(60); j.isSneaking = false;
  assert(st.burn >= 40, "pumping the bellows past white-hot burns the metal");
  forgeIt(j);
  assert(forged("ponce:iron_longsword").pop()?.getDynamicProperty("ponce:quality") === "fine", "burning it in the forge costs the Masterwork");
  await startForge("ponce:iron_longsword");
  forgeIt(j, { quench: 15 });
  assert(forged("ponce:iron_longsword").pop()?.getDynamicProperty("ponce:quality") !== "masterwork", "quenching it cold costs the Masterwork");

  // Running out of time with nothing shaped: Crude, and it starts worn
  await startForge("ponce:iron_dagger");
  system.tick(F.TIME_LIMIT + 2);
  assert(!sessions.has(j.id) && forged("ponce:iron_dagger")[0]?.getDynamicProperty("ponce:quality") === "crude", "an unworked blank ends up Crude");
  assert(forged("ponce:iron_dagger")[0].dur.damage > 0, "Crude weapons start worn");

  // ---- Forged armor: same heat, shape and quench work, with each piece's own outline ----
  {
    const { ARMOR_DEFS } = await import("../behavior_pack/scripts/armor_data.js");
    const AR = await import("../behavior_pack/scripts/armor.js");
    const sets = new Set(Object.values(ARMOR_DEFS).map((a) => a.set));
    assert(Object.keys(ARMOR_DEFS).length === 20 && sets.size === 5 && ["helmet", "chestplate", "leggings", "boots"].every((t) => F.TARGETS[t]),
      "a helmet, chestplate, leggings and boots for each of the five metals, each with its own outline to forge to");
    const total = (set) => Object.values(ARMOR_DEFS).filter((a) => a.set === set).reduce((n, a) => n + a.protection, 0);
    const order = ["Ember Copper", "Ironheart", "Glimmer Silver", "Stormsteel", "Tamahagane"];
    assert(order.every((x, i) => i === 0 || total(x) > total(order[i - 1])), "each metal's set protects more than the one before: " + order.map(total).join(" < "));
    const forgeArmor = async (id) => {
      for (const m of ARMOR_DEFS[id].forge.materials) j.items[j.items.indexOf(undefined)] = new ItemStack(m.item, m.count);
      globalThis.nextFormResponse = [{ canceled: false, selection: 1 }, { canceled: false, selection: F.ARMOR_ORDER.findIndex(([x]) => x === id) }, { canceled: false, selection: 0 }];
      fireBefore("playerInteractWithBlock", { block: forge, player: j, isFirstEvent: true, cancel: false });
      system.tick(1); await flush();
    };
    await forgeArmor("ponce:ironheart_chestplate");
    const ast = sessions.get(j.id);
    assert(ast?.def.kind === "armor" && ast.target.join() === F.TARGETS.chestplate.join() && count("ponce:ironheart_ingot") === 0, "picking Armor at the forge starts a chestplate on its own outline (ingots used)");
    forgeIt(j);
    const chest = j.items.find((i) => i?.typeId === "ponce:ironheart_chestplate");
    assert(chest?.getDynamicProperty("ponce:quality") === "masterwork" && chest.lore.some((l) => l.includes("Armor: §f5")) && chest.nameTag.includes("Masterwork"),
      "a well-worked chestplate comes out Masterwork, with its armor in the tooltip");
    await forgeArmor("ponce:copper_boots");
    system.tick(F.TIME_LIMIT + 2);
    const boots = j.items.find((i) => i?.typeId === "ponce:copper_boots");
    assert(boots?.getDynamicProperty("ponce:quality") === "crude" && boots.dur.damage > 0, "an unworked piece comes out Crude, and starts worn");
    // Fine and Masterwork armor softens every hit
    j.armor = { Chest: chest };
    assert(Math.abs(AR.forgedArmorGuard(j) - 0.04) < 1e-9, "a Masterwork piece softens each hit by 4%");
    j.health.currentValue = 20; j.applyDamage(10, {});
    assert(Math.abs(j.health.currentValue - 10.4) < 0.01, "...so a 10-damage hit takes 9.6");
    j.armor = { Feet: boots };
    assert(AR.forgedArmorGuard(j) === 0, "Crude armor gives no extra protection");
    j.armor = {};
    // Armor infusions: guard, thorns, durability
    const { ARMOR_INFUSIONS } = await import("../behavior_pack/scripts/armor_data.js");
    assert(Object.values(ARMOR_DEFS).every((x) => x.forge.slots === { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3 }[x.tier]) && Object.keys(ARMOR_INFUSIONS).length >= 20,
      "armor takes infusions too: 1 slot (Copper, Ironheart), 2 (Silver, Stormsteel), 3 (Tamahagane)");
    for (const m of ARMOR_DEFS["ponce:ironheart_helmet"].forge.materials) j.items[j.items.indexOf(undefined)] = new ItemStack(m.item, m.count);
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:golemite_core", 1);
    const optIdx = Object.keys(ARMOR_INFUSIONS).filter((id) => id === "ponce:golemite_core").length ? 1 : 0;
    globalThis.nextFormResponse = [{ canceled: false, selection: 1 }, { canceled: false, selection: F.ARMOR_ORDER.findIndex(([x]) => x === "ponce:ironheart_helmet") },
      { canceled: false, selection: 0 }, { canceled: false, formValues: [optIdx] }];
    fireBefore("playerInteractWithBlock", { block: forge, player: j, isFirstEvent: true, cancel: false });
    system.tick(1); await flush();
    assert(JSON.stringify(sessions.get(j.id)?.infusions) === '["ponce:golemite_core"]' && count("ponce:golemite_core") === 0, "a Golemite Core goes into a helmet as Stone Core");
    forgeIt(j);
    const helm = j.items.find((i) => i?.typeId === "ponce:ironheart_helmet");
    assert(helm?.lore.some((l) => l.includes("Stone Core") && l.includes("guard")), "the infusion shows in the helmet's tooltip");
    j.armor = { Head: helm };
    assert(Math.abs(AR.forgedArmorGuard(j) - (0.04 + 0.03)) < 1e-9, "Masterwork (4%) plus Stone Core (3%) guard");
    const spiky = new ItemStack("ponce:copper_chestplate"); spiky.setDynamicProperty("ponce:quality", "standard"); spiky.setDynamicProperty("ponce:infusions", JSON.stringify(["ponce:hydra_fang"]));
    j.armor = { Chest: spiky };
    const brute = dim.spawnEntity("ponce:tusk_boar", { ...j.location });
    j.health.currentValue = 20;
    j.applyDamage(10, { cause: "entityAttack", damagingEntity: brute });
    assert(Math.abs(brute.damageTaken - 1.5) < 0.01, "thorns: Hydra Fangs reflect 15% of a blow back at the attacker");
    brute.isValid = false;
    const sturdy = new ItemStack("ponce:copper_boots"); sturdy.setDynamicProperty("ponce:quality", "standard"); sturdy.setDynamicProperty("ponce:infusions", JSON.stringify(["ponce:hydra_scale"]));
    sturdy.dur.damage = 10; j.armor = { Feet: sturdy };
    const realRandom = Math.random; Math.random = () => 0.1;
    j.applyDamage(1, {});
    Math.random = realRandom;
    assert(sturdy.dur.damage === 9, "durability infusions undo some of a piece's wear");
    j.armor = {};
    // The Yokai Regalia beats Tamahagane in raw stats
    const read = (id) => JSON.parse(fs.readFileSync(new URL(`../behavior_pack/items/${id}.json`, import.meta.url)))["minecraft:item"].components;
    const regalia = ["kitsune_mask", "kappa_cuirass", "tengu_hakama", "oni_greaves"].map(read);
    const tama = ["helmet", "chestplate", "leggings", "boots"].map((p2) => ARMOR_DEFS[`ponce:tamahagane_${p2}`]);
    const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
    assert(sum(regalia, (c) => c["minecraft:wearable"].protection) > sum(tama, (x) => x.protection) &&
      regalia.every((c, i) => c["minecraft:wearable"].protection >= tama[i].protection && c["minecraft:durability"].max_durability > tama[i].durability),
      `the Yokai Regalia out-armors Tamahagane piece by piece (${sum(regalia, (c) => c["minecraft:wearable"].protection)} vs ${sum(tama, (x) => x.protection)}) and lasts longer`);

    // Infusing unique armor (the Yokai Regalia can't be forged, so it's infused after the fact)
    const ids = Object.keys(ARMOR_INFUSIONS);
    const mask = new ItemStack("ponce:kitsune_mask");
    j.items[j.items.indexOf(undefined)] = mask;
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:frozen_heart", 1);
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:hydra_fang", 1);
    const table = dim.setBlock({ x: 302, y: 64, z: 1 }, "ponce:infusion_table");
    const infuse = async (values) => {
      globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, formValues: values }];
      const e = fireBefore("playerInteractWithBlock", { block: table, player: j, isFirstEvent: true, cancel: false });
      system.tick(1); await flush(); await flush();
      return e;
    };
    const savedLevel = d.jobs.smithing.level;
    d.jobs.smithing.level = 10;
    const e0 = await infuse([ids.indexOf("ponce:frozen_heart") + 1, 0]);
    assert(e0.cancel && F.itemInfusions(mask).length === 0 && j.msgs.some((m) => m.includes("Smithing §e18")), "the Infusion Table needs Smithing 18");
    d.jobs.smithing.level = savedLevel;
    await infuse([ids.indexOf("ponce:frozen_heart") + 1, ids.indexOf("ponce:hydra_fang") + 1]);
    assert(F.itemInfusions(mask).length === 0 && count("ponce:frozen_heart") === 1 && j.msgs.some((m) => m.includes("Yokai Soul")), "without a Yokai Soul to power it, the table stays cold");
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:yokai_soul", 2);
    await infuse([ids.indexOf("ponce:frozen_heart") + 1, ids.indexOf("ponce:hydra_fang") + 1]);
    assert(count("ponce:yokai_soul") === 1, "each infusing burns one Yokai Soul");
    const infused = j.items.find((i) => i?.typeId === "ponce:kitsune_mask");
    assert(JSON.stringify(F.itemInfusions(infused)) === '["ponce:frozen_heart","ponce:hydra_fang"]' && count("ponce:frozen_heart") === 0 && count("ponce:hydra_fang") === 0,
      "the forge infuses a Kitsune Mask with a Frozen Heart and Hydra Fangs (2 slots), using up the drops");
    assert(infused.lore.some((l) => l.includes("Yokai Regalia")) && infused.lore.some((l) => l.includes("Frozen Heart")), "its tooltip lists the infusions");
    j.armor = { Head: infused };
    assert(Math.abs(AR.forgedArmorGuard(j) - 0.04) < 1e-9 && Math.abs(AR.forgedArmorThorns(j) - 0.15) < 1e-9, "a worn infused Regalia piece gets the guard and thorns");
    j.armor = {};
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:golemite_core", 1);
    await infuse([ids.indexOf("ponce:frozen_heart") + 1, ids.indexOf("ponce:golemite_core") + 1]);
    assert(JSON.stringify(F.itemInfusions(j.items.find((i) => i?.typeId === "ponce:kitsune_mask"))) === '["ponce:frozen_heart","ponce:golemite_core"]' && count("ponce:golemite_core") === 0 && count("ponce:yokai_soul") === 0,
      "re-infusing keeps the Frozen Heart for free and swaps the Hydra Fangs for a Stone Core (one more soul)");
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:yokai_soul", 1);
    await infuse([ids.indexOf("ponce:oni_horn") + 1, 0]);
    assert(F.itemInfusions(j.items.find((i) => i?.typeId === "ponce:kitsune_mask")).length === 2 && j.msgs.some((m) => m.includes("don't have the materials")), "without the drops, nothing changes");
    // The Yokai Soul is also an infusion of its own: Spirit Veil, for unique armor only
    assert(ARMOR_INFUSIONS["ponce:yokai_soul"]?.uniqueOnly && ARMOR_INFUSIONS["ponce:yokai_soul"].evade > 0, "a Yokai Soul can be bound as Spirit Veil (unique armor only, never at the forge)");
    j.items[j.items.indexOf(undefined)] = new ItemStack("ponce:yokai_soul", 1);
    await infuse([ids.indexOf("ponce:frozen_heart") + 1, ids.indexOf("ponce:yokai_soul") + 1]);
    const veiled = j.items.find((i) => i?.typeId === "ponce:kitsune_mask");
    assert(F.itemInfusions(veiled).includes("ponce:yokai_soul") && count("ponce:yokai_soul") === 0 && veiled.lore.some((l) => l.includes("Spirit Veil")),
      "binding Spirit Veil takes two souls: one to bind, one to power the table");
    j.armor = { Head: veiled };
    assert(Math.abs(AR.armorEvade(j) - 0.08) < 1e-9, "Spirit Veil: an 8% chance to slip a hit");
    const realR = Math.random; Math.random = () => 0.01;
    j.health.currentValue = 20; j.applyDamage(10, {});
    Math.random = realR;
    assert(j.health.currentValue === 20 && j.actionBar?.includes("Spirit Veil"), "...and when it does, the blow passes straight through you");
    j.armor = {};

    globalThis.nextFormResponse = [{ canceled: false, selection: 1 }, { canceled: false, selection: F.ARMOR_ORDER.findIndex(([x]) => x === "ponce:tamahagane_helmet") }, { canceled: false, selection: 0 }];
    fireBefore("playerInteractWithBlock", { block: forge, player: j, isFirstEvent: true, cancel: false });
    system.tick(1); await flush();
    assert(!sessions.has(j.id), "Tamahagane armor needs Smithing 22");
  }

  await startForge("ponce:iron_rapier");
  j.location = { x: 320, y: 64, z: 0 }; system.tick(1);
  assert(!sessions.has(j.id) && forged("ponce:iron_rapier").length === 0, "walking away ruins the job");
  j.location = { x: 300.5, y: 64, z: 0.5 };

  d.jobs.smithing.level = 1;
  giveMats("ponce:tuskfang_blade");
  globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: order.indexOf("ponce:tuskfang_blade") }, { canceled: false, selection: 0 }];
  fireBefore("playerInteractWithBlock", { block: forge, player: j, isFirstEvent: true, cancel: false });
  system.tick(1); await flush();
  assert(!sessions.has(j.id) && count("ponce:glimmer_silver_ingot") === 1, "Tier II needs Smithing 8: no session, materials kept");

  // Quality changes damage
  Object.assign(d, { level: 10 }); Object.assign(d.stats, { str: 5, dex: 5 });
  const dummy = () => { const e = dim.spawnEntity("ponce:tusk_boar", { x: 300.5, y: 64, z: 2.5 }); e.health.currentValue = e.health.effectiveMax = 500; return e; };
  const std = new ItemStack("ponce:iron_longsword", 1, ["ponce:sword", "ponce:weapon", "ponce:tier_iron"], 450);
  const strike = (item) => { j.setHeld(item); system.tick(20); const t = dummy(); t.health.currentValue -= 7; fire("entityHurt", { hurtEntity: t, damage: 7, damageSource: { cause: "entityAttack", damagingEntity: j } }); return 500 - t.health.currentValue; };
  const realRandom = Math.random; Math.random = () => 0.99; // no crits for this comparison
  const lossStd = strike(std), lossMw = strike(sword);
  Math.random = realRandom;
  const ratio = lossMw / lossStd;
  assert(ratio > 1.15 && ratio < 1.25, `Masterwork hits ~20% harder (ratio ${ratio.toFixed(2)})`);

  // ---- Cooking ----
  const pot = dim.setBlock({ x: 301, y: 64, z: 1 }, "ponce:cooking_pot");
  const startCook = async (idx, mats) => {
    for (const [id, n] of mats) j.items[j.items.indexOf(undefined)] = new ItemStack(id, n);
    globalThis.nextFormResponse = [{ canceled: false, selection: idx }];
    fireBefore("playerInteractWithBlock", { block: pot, player: j, isFirstEvent: true, cancel: false });
    system.tick(1); await flush();
  };
  const punchPot = () => fire("entityHitBlock", { damagingEntity: j, hitBlock: pot });
  const { paceBands } = await import("../behavior_pack/scripts/cooking.js");
  /** Stir for up to `ticks`: look into the pot and turn your view. speed(band) picks degrees per second. */
  const stir = (ticks, speed = ([lo, hi]) => (lo + hi) / 2, pitch = 50) => {
    for (let i = 0; i < ticks && pots.has(j.id); i++) {
      const st = pots.get(j.id);
      j.rotation.x = pitch; j.rotation.y = (j.rotation.y + speed(st.bands[st.pace]) / 20) % 360;
      system.tick(1);
    }
  };

  const C = await import("../behavior_pack/scripts/cooking.js");
  const skewer = [["ponce:raw_boar", 1], ["minecraft:stick", 1]];
  const pot0 = () => pots.get(j.id);
  /** Wait (looking into the pot, not moving) until `cond` holds, up to `max` ticks. */
  const waitFor = (cond, max = 400) => { j.rotation.x = 50; for (let i = 0; i < max && pots.has(j.id) && !cond(pot0()); i++) system.tick(1); };
  const flick = () => { j.rotation.x = 50; j.rotation.y += 40; system.tick(1); };
  const golden = (st) => st.brown >= (st.golden[0] + st.golden[1]) / 2;

  await startCook(3, [["ponce:raw_boar", 2], ["minecraft:potato", 2]]);
  assert(!pots.has(j.id) && count("ponce:raw_boar") === 2, "Hearty Roast needs Cooking 8: refused, ingredients kept");
  j.items.forEach((it, i) => { if (["ponce:raw_boar", "minecraft:potato"].includes(it?.typeId)) j.items[i] = undefined; });
  assert(Object.keys(C.METHODS).length >= 7 && new Set(Object.values(C.METHODS)).size === 4, "dishes are grilled, stewed, baked or roasted");

  // ---- Grill (Boar Skewer): turn each side when it's golden ----
  await startCook(0, skewer);
  assert(pots.has(j.id) && pot0().method === "grill" && count("ponce:raw_boar") === 0, "a skewer goes on the grill, ingredients used");
  const food = () => dim.entities.find((e) => e.isValid && e.typeId === "ponce:cook_display");
  assert(food()?.getProperty("ponce:dish") === 0 && Math.abs(food().location.y - 65) < 0.01, "the skewer sits over the pot");
  waitFor(golden);
  assert(food().getProperty("ponce:cook") >= 5, "the meat browns as it grills");
  punchPot(); system.tick(2);
  assert(food().getProperty("ponce:side") === 1 && food().getProperty("ponce:cook") === 0, "turning it shows the next (raw) side");
  for (let side = 1; side < 3; side++) { system.tick(7); waitFor(golden); side === 1 ? flick() : punchPot(); }
  assert(!food(), "the food comes off the pot when it's served");
  assert(count("ponce:boar_skewer") === 2, "turning each side at golden (by punching or flicking your view): perfect, 2 servings");
  assert(d.jobs.cooking.xp > 0, "Cooking XP gained");
  await startCook(0, skewer);
  for (let side = 0; side < 3; side++) { punchPot(); system.tick(8); }
  assert(count("ponce:boar_skewer") === 3, "turning it too soon: undercooked, 1 serving");
  await startCook(0, skewer);
  waitFor(() => false, 300);
  assert(!pots.has(j.id) && count("ponce:burnt_mess") === 1, "never turning it: charred, a Burnt Mess");

  d.jobs.cooking.level = 10;
  // ---- Stew (Hare Stew): stir at the called pace, add each ingredient when called ----
  const hareStew = [["ponce:raw_hare", 1], ["minecraft:carrot", 1], ["minecraft:bowl", 1]];
  await startCook(1, hareStew);
  assert(pot0()?.method === "stew" && pot0().cues.length === 1 && pot0().cues[0].item === "minecraft:carrot", "a stew calls for its extra ingredients (the carrot) as it cooks");
  const paces = new Set();
  let cued = false;
  for (let i = 0; i < 500 && pots.has(j.id); i++) {
    paces.add(pot0().pace);
    if (pot0().cue) { cued = true; punchPot(); }
    stir(1);
  }
  assert(cued && count("ponce:hare_stew") === 2, "stirring at the called pace and adding the carrot in time: perfect, 2 servings");
  await startCook(1, hareStew);
  const a0 = food()?.getProperty("ponce:stir") ?? 0;
  stir(5);
  assert(food()?.getProperty("ponce:dish") === 1 && food().getProperty("ponce:soup") === 0 && food().getProperty("ponce:stir") !== a0, "the stew swirls in the pot as you stir");
  assert(food().getProperty("ponce:added") === 1, "only the hare is in at first");
  for (let i = 0; i < 300 && pots.has(j.id) && !pot0().cue; i++) stir(1);
  punchPot(); system.tick(1);
  assert(food()?.getProperty("ponce:added") === 2, "the carrot shows up in the pot when you add it");
  stir(500);
  assert(paces.size === 2, "the pot calls for both gentle and brisk stirring as it cooks");
  const stews = count("ponce:hare_stew");
  await startCook(1, hareStew);
  stir(500);
  assert(count("ponce:hare_stew") === stews + 1, "missing the call to add the carrot: 1 serving");
  await startCook(1, hareStew);
  stir(60, () => 0);
  assert(pots.has(j.id) && pot0().progress === 0 && pot0().scorch > 50, "not stirring: nothing cooks and the bottom scorches");
  stir(60, () => 200, 0);
  assert(!pots.has(j.id) && count("ponce:burnt_mess") === 2, "circling your view without looking into the pot isn't stirring: it burns");
  await startCook(1, hareStew);
  j.rotation.x = 50;
  for (let i = 0; i < 400 && pots.has(j.id); i++) { if (i % 6 === 0) punchPot(); system.tick(1); }
  assert(!pots.has(j.id) && count("ponce:hare_stew") >= stews + 2, "punching the pot counts as stirring (a fallback that still finishes the stew)");

  // ---- Bake (Jelly Tart): whisk briskly, then take it out when golden ----
  const tart = [["ponce:jelly_gel", 2], ["minecraft:wheat", 1], ["minecraft:sugar", 1]];
  await startCook(2, tart);
  assert(pot0()?.method === "bake" && pot0().phase === "mix", "a tart starts with whisking the batter");
  assert(food()?.getProperty("ponce:dish") === 2 && food().getProperty("ponce:fill") === 0, "an empty tin sits on the pot");
  stir(30, ([lo]) => lo / 2);
  assert(pot0().phase === "mix", "stirring gently doesn't whisk it");
  const brisk = () => (pot0().bands.brisk[0] + pot0().bands.brisk[1]) / 2;
  stir(80, brisk);
  assert(pot0().phase === "bake", "a brisk whisk mixes the batter, then it bakes");
  assert(food().getProperty("ponce:fill") === 10, "the batter fills the tin as you whisk");
  flick();
  assert(pots.has(j.id), "taking it out before it's set does nothing");
  waitFor(golden); system.tick(1); punchPot();
  assert(count("ponce:jelly_tart") === 2, "taken out golden: perfect, 2 servings");
  await startCook(2, tart);
  stir(80, brisk);
  waitFor(() => false, 200);
  assert(count("ponce:burnt_mess") === 3, "left in the heat: burnt");

  // ---- Roast (Hearty Roast): baste when it dries, take it off when done ----
  const roast = [["ponce:raw_boar", 2], ["minecraft:potato", 2]];
  await startCook(3, roast);
  assert(pot0()?.method === "roast", "the Hearty Roast is roasted");
  assert(food()?.getProperty("ponce:dish") === 3, "a joint of meat sits over the fire");
  for (let i = 0; i < 400 && pots.has(j.id); i++) {
    const st = pot0();
    if (st.done !== undefined) { punchPot(); break; }
    if (st.moisture < 30) punchPot();
    j.rotation.x = 50; system.tick(1);
  }
  assert(count("ponce:hearty_roast") === 2, "basted as it dried and taken off when done: perfect, 2 servings");
  await startCook(3, roast);
  for (let i = 0; i < 400 && pots.has(j.id); i++) { if (pot0().done !== undefined) { punchPot(); break; } if (i % 10 === 0) punchPot(); system.tick(1); }
  assert(count("ponce:hearty_roast") === 3 && j.msgs.length >= 0, "basting it while it's still juicy: 1 serving");
  await startCook(3, roast);
  waitFor(() => false, 400);
  assert(count("ponce:burnt_mess") === 4, "never basting it: it dries out and burns");
  d.jobs.cooking.level = 1;

  // ---- Eating ----
  const strBefore = effectiveStats(d).str, multBefore = damageMultiplier(d);
  fire("itemCompleteUse", { source: j, itemStack: new ItemStack("ponce:boar_skewer") });
  assert(effectiveStats(d).str === strBefore + 3 && damageMultiplier(d) > multBefore, "Boar Skewer: +3 STR in combat");
  d.stats.str = 1; d.stats.dex = 2;
  assert(!meetsWeaponReq(d, WEAPON_DEFS["ponce:iron_longsword"]), "meal buffs don't count toward weapon requirements");
  system.tick(20 * 181);
  assert(d.foodBuff === null && j.msgs.some((m) => m.includes("wore off")), "buff wears off after 3 minutes");
}

// ================= Starter weapons and infusions =================
{
  const { WEAPON_DEFS, INFUSIONS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { ORDER, sessions } = await import("../behavior_pack/scripts/forging.js");
  const { effectiveDamage, wearWeapon, infusionsOf } = await import("../behavior_pack/scripts/weapons.js");
  const { isDecentWeapon } = await import("../behavior_pack/scripts/bosses.js");
  const { useSkill } = await import("../behavior_pack/scripts/abilities.js");
  const { STARTERS } = await import("../behavior_pack/scripts/starter.js");
  const flush = () => new Promise((r) => setTimeout(r, 5));
  const fireBefore = (n, e) => { world.beforeEvents[n].h.forEach((f) => f(e)); return e; };

  // ---- Starter choice on first login ----
  const n = makePlayer("Newcomer"); world.players.push(n);
  Object.assign(n, { dimension: dim, location: { x: 500.5, y: 64, z: 0.5 }, isSneaking: false, getGameMode: () => "Survival" });
  const hammerIdx = STARTERS.findIndex(([id]) => id === "ponce:wayfarers_hammer");
  globalThis.starterResponse = { Newcomer: { canceled: false, selection: hammerIdx } };
  fire("playerSpawn", { player: n, initialSpawn: true });
  system.tick(119); await flush();
  assert(!n.items.some((i) => i?.typeId === "ponce:wayfarers_hammer"), "picker waits until after the welcome");
  system.tick(2); await flush();
  const nd = getDataFor(n);
  const starter = n.items.find((i) => i?.typeId === "ponce:wayfarers_hammer");
  assert(starter && nd.starter === "ponce:wayfarers_hammer", "first login: chosen starter weapon is given");
  assert(starter.lore.some((l) => l.includes("Can't be forged")), "starter tooltip says it can't be forged");
  fire("playerSpawn", { player: n, initialSpawn: false });
  system.tick(130); await flush();
  assert(n.items.filter((i) => i?.typeId?.startsWith("ponce:wayfarers_")).length === 1, "starter is only ever given once");

  const forged = Object.values(WEAPON_DEFS).filter((d) => d.tier === 1 || d.tier === 2);
  const minForged = Math.min(...forged.map((d) => d.damage));
  const starters = Object.values(WEAPON_DEFS).filter((d) => d.tier === 0);
  assert(starters.length === 8 && starters.every((d) => d.damage < minForged), `all 8 starters are weaker than every forged weapon (max ${Math.max(...starters.map((d) => d.damage))} < ${minForged})`);
  assert(starters.every((d) => d.durability === null), "starters are unbreakable");
  const hammerItem = n.items.find((i) => i?.typeId === "ponce:wayfarers_hammer");
  n.setHeld(hammerItem); for (let i = 0; i < 50; i++) (await import("../behavior_pack/scripts/weapons.js")).wearWeapon(n);
  assert(hammerItem.dur === undefined && n.items.includes(hammerItem) && hammerItem.lore.some((l) => l.includes("Unbreakable")), "starter never wears down, tooltip says Unbreakable");
  assert(starters.every((d) => !d.forge) && ORDER.every(([id]) => WEAPON_DEFS[id].tier > 0), "starters can't be forged and aren't in the forge menu");
  assert(!isDecentWeapon(new ItemStack("ponce:wayfarers_greatsword")), "starters don't count as iron-tier against Ironhide");

  // Starter can use skills (it's a Ponce weapon)
  const s2 = makePlayer("Swordling"); world.players.push(s2);
  Object.assign(s2, { dimension: dim, location: { x: 520.5, y: 64, z: 0.5 }, isSneaking: false });
  fire("playerSpawn", { player: s2, initialSpawn: true });
  const sd = getDataFor(s2); sd.starter = "ponce:wayfarers_sword"; sd.skills.push("sword_dash");
  const ws = new ItemStack("ponce:wayfarers_sword"); s2.setHeld(ws);
  const dummy = dim.spawnEntity("ponce:tusk_boar", { x: 520.5, y: 64, z: 2.5 }); dummy.health.currentValue = dummy.health.effectiveMax = 100;
  useSkill(s2, ws); system.tick(6);
  assert(dummy.health.currentValue < 100, "starter weapon can use skills");

  // ---- Infusions ----
  const c = makePlayer("Infuser"); world.players.push(c);
  Object.assign(c, { dimension: dim, location: { x: 540.5, y: 64, z: 0.5 }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: c, initialSpawn: true });
  const cd = getDataFor(c); cd.starter = "ponce:wayfarers_sword";
  const forge = dim.setBlock({ x: 540, y: 64, z: 1 }, "ponce:smithing_forge");
  const put = (id, k) => { c.items[c.items.indexOf(undefined)] = new ItemStack(id, k); };
  const count = (id) => c.items.filter((i) => i?.typeId === id).reduce((a, i) => a + i.amount, 0);
  const forgeWith = async (id, picks) => {
    globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: ORDER.findIndex(([x]) => x === id) }, { canceled: false, selection: 0 }, { canceled: false, formValues: picks }];
    fireBefore("playerInteractWithBlock", { block: forge, player: c, isFirstEvent: true, cancel: false });
    system.tick(1); await flush();
    c.setHeld(new ItemStack("ponce:smith_hammer"));
    forgeIt(c);
    return c.items.filter((i) => i?.typeId === id).pop();
  };

  for (const m of WEAPON_DEFS["ponce:iron_longsword"].forge.materials) put(m.item, m.count);
  put("ponce:boar_tusk", 1);
  const tuskSword = await forgeWith("ponce:iron_longsword", [1]); // option 1 = the only affordable infusion
  assert(JSON.stringify(infusionsOf(tuskSword)) === '["ponce:boar_tusk"]' && count("ponce:boar_tusk") === 0, "Tier I: one infusion slot, Boar Tusk used up");
  assert(tuskSword.lore.some((l) => l.includes("Tusk Edge")) && tuskSword.nameTag.includes("+1"), "infusion shown in tooltip and name");
  const plain = new ItemStack("ponce:iron_longsword"); plain.setDynamicProperty("ponce:quality", tuskSword.getDynamicProperty("ponce:quality")); // same quality, no infusion
  assert(Math.abs(effectiveDamage(tuskSword) - effectiveDamage(plain) * 8 / 7) < 0.01, `Tusk Edge adds +1 base damage (${effectiveDamage(plain).toFixed(1)} -> ${effectiveDamage(tuskSword).toFixed(1)})`);

  // Tier II: two slots, recipe materials and infusion costs add up
  cd.jobs.smithing.level = 8;
  for (const m of WEAPON_DEFS["ponce:tuskfang_blade"].forge.materials) put(m.item, m.count);
  put("ponce:boar_hide", 2); put("ponce:golemite_core", 1);
  const opts = Object.keys(INFUSIONS).filter((id) => ["ponce:boar_hide", "ponce:golemite_core"].includes(id));
  const blade = await forgeWith("ponce:tuskfang_blade", [1 + Object.keys(INFUSIONS).filter((id) => id === "ponce:boar_hide" || id === "ponce:golemite_core").indexOf("ponce:boar_hide"), 1 + opts.indexOf("ponce:golemite_core")]);
  const inf = infusionsOf(blade);
  assert(inf.length === 2 && inf.includes("ponce:boar_hide") && inf.includes("ponce:golemite_core"), "Tier II: two infusion slots: " + JSON.stringify(inf));
  assert(count("ponce:boar_hide") === 0 && count("ponce:golemite_core") === 0 && count("ponce:boar_tusk") === 0, "recipe hide + infusion hide both consumed");

  // No infusion materials: no picker, plain weapon
  for (const m of WEAPON_DEFS["ponce:iron_dagger"].forge.materials) put(m.item, m.count);
  const plainDagger = await forgeWith("ponce:iron_dagger", []);
  assert(plainDagger && infusionsOf(plainDagger).length === 0, "infusions are optional");

  // Durability: Hide Grip (+30%) lasts longer, Tusk Edge (-10%) wears faster
  const wearTest = (infs) => {
    const it = new ItemStack("ponce:iron_longsword", 1, [], 1e6);
    if (infs.length) it.setDynamicProperty("ponce:infusions", JSON.stringify(infs));
    c.setHeld(it);
    for (let i = 0; i < 3000; i++) wearWeapon(c);
    return it.dur.damage;
  };
  const base = wearTest([]), hide = wearTest(["ponce:boar_hide"]), tusk = wearTest(["ponce:boar_tusk"]);
  assert(base === 3000 && Math.abs(hide - 3000 / 1.3) < 120 && Math.abs(tusk - 3000 / 0.9) < 120, `durability: base ${base}, Hide Grip ${hide} (~2308), Tusk Edge ${tusk} (~3333)`);
}

// ================= Phase 4: quests =================
{
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS, QUESTS_BY_ID, NPCS } = await import("../behavior_pack/scripts/quests_data.js");
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { WEAPON_KEYS } = await import("../behavior_pack/scripts/config.js");
  const { effectiveDamage, infusionsOf } = await import("../behavior_pack/scripts/weapons.js");
  const { isTarget } = await import("../behavior_pack/scripts/combat.js");
  const flush = () => new Promise((r) => setTimeout(r, 5));
  const fireBefore = (n, e) => { world.beforeEvents[n].h.forEach((f) => f(e)); return e; };

  const q = makePlayer("Quester"); world.players.push(q);
  Object.assign(q, { dimension: dim, location: { x: 700.5, y: 64, z: 0.5 }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: q, initialSpawn: true });
  const d = getDataFor(q); d.starter = "ponce:wayfarers_sword";
  const count = (id) => q.items.filter((i) => i?.typeId === id).reduce((a, i) => a + i.amount, 0);
  const put = (id, k) => { q.items[q.items.indexOf(undefined)] = new ItemStack(id, k); };
  const kill = (typeId, n) => { for (let i = 0; i < n; i++) { const e = makeEntity(typeId, 10); fire("entityDie", { deadEntity: e, damageSource: { cause: "entityAttack", damagingEntity: q } }); } };

  // NPC: named on spawn, can't be hit by skills, talking opens its menu
  const marla = dim.spawnEntity("ponce:npc_guild", { x: 701, y: 64, z: 2 });
  fire("entitySpawn", { entity: marla });
  assert(marla.nameTag === "Marla, the Guildmistress", "NPC gets its name tag on spawn");
  assert(!isTarget(marla), "skills and splash damage never target NPCs");

  // Accept through the dialogue: first button is the first available Easy quest (Jelly Cull)
  globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: 0 }];
  const iev = fireBefore("playerInteractWithEntity", { player: q, target: marla, cancel: false });
  system.tick(1); await flush();
  assert(iev.cancel && d.quests.active.jelly_cull, "talking to Marla and choosing Accept starts Jelly Cull");
  assert(Q.questStatus(q, QUESTS_BY_ID.boar_trouble) === "locked", "Boar Trouble is locked until Lv 3 and Jelly Cull");

  kill("ponce:meadow_jelly", 9);
  assert(Q.questStatus(q, QUESTS_BY_ID.jelly_cull) === "active" && Q.objectiveProgress(q, QUESTS_BY_ID.jelly_cull, 0) === 9, "kills count toward the quest");
  kill("ponce:tusk_boar", 2);
  assert(Q.objectiveProgress(q, QUESTS_BY_ID.jelly_cull, 0) === 9, "other mobs don't count");
  kill("ponce:meadow_jelly", 3);
  assert(Q.questStatus(q, QUESTS_BY_ID.jelly_cull) === "ready" && q.msgs.some((m) => m.includes("ready to turn in")), "quest becomes ready, player is told");

  const col0 = d.col;
  globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: 0 }];
  fireBefore("playerInteractWithEntity", { player: q, target: marla, cancel: false });
  system.tick(1); await flush();
  assert(d.quests.done.jelly_cull === 1 && d.col === col0 + 25 && count("ponce:boar_skewer") === 2, "turn in: Col, EXP and item rewards");
  assert(Q.questStatus(q, QUESTS_BY_ID.jelly_cull) === "done", "non-repeatable quest is done for good");

  // Collect objectives hand items over at turn-in
  d.level = 3;
  Q.accept(q, QUESTS_BY_ID.wasp_nest);
  kill("ponce:field_wasp", 10);
  put("ponce:wasp_stinger", 7);
  assert(Q.questStatus(q, QUESTS_BY_ID.wasp_nest) === "ready", "collect objective counts items in the inventory");
  await Q.turnIn(q, QUESTS_BY_ID.wasp_nest);
  assert(count("ponce:wasp_stinger") === 2 && count("ponce:wasp_wing") === 2, "turn-in takes 5 stingers, gives wings");

  // Hard: Fine Tier I weapon of the player's choice
  d.level = 5; d.quests.done.boar_trouble = 1;
  Q.accept(q, QUESTS_BY_ID.mole_menace);
  kill("ponce:burrow_mole", 8); put("ponce:mole_claw", 3);
  globalThis.nextFormResponse = [{ canceled: true }];
  await Q.turnIn(q, QUESTS_BY_ID.mole_menace);
  assert(Q.questStatus(q, QUESTS_BY_ID.mole_menace) === "ready" && count("ponce:mole_claw") === 3, "closing the reward picker keeps the quest ready, nothing taken");
  globalThis.nextFormResponse = [{ canceled: false, selection: WEAPON_KEYS.indexOf("katana") }];
  await Q.turnIn(q, QUESTS_BY_ID.mole_menace);
  const katana = q.items.find((i) => i?.typeId === "ponce:iron_katana");
  assert(katana?.getDynamicProperty("ponce:quality") === "fine", "Hard reward: Fine Iron Katana (chosen type)");

  // Elite: Masterwork Tier II with 2 infusions
  d.level = 6; d.quests.done.mole_menace = 1;
  Q.accept(q, QUESTS_BY_ID.king_of_boars);
  Q.notify(q, "boss", "ponce:ironhide");
  globalThis.nextFormResponse = [{ canceled: false, selection: WEAPON_KEYS.indexOf("greatsword") }];
  await Q.turnIn(q, QUESTS_BY_ID.king_of_boars);
  const elite = q.items.find((i) => i?.typeId === "ponce:ironhide_greatsword");
  assert(elite?.getDynamicProperty("ponce:quality") === "masterwork" && infusionsOf(elite).length === 2, "Elite reward: Masterwork Tier II with 2 infusions");

  // Legendary: Relic, unbreakable, 3 infusions, best stats
  d.level = 12; d.quests.done.stone_hearts = 1;
  Q.accept(q, QUESTS_BY_ID.boarbane);
  kill("ponce:tusk_boar", 30);
  for (let i = 0; i < 3; i++) Q.notify(q, "boss", "ponce:ironhide");
  put("ponce:boar_king_crest", 2);
  assert(Q.questStatus(q, QUESTS_BY_ID.boarbane) === "ready", "Boarbane: all four objectives done");
  globalThis.nextFormResponse = [{ canceled: false, selection: WEAPON_KEYS.indexOf("greatsword") }];
  await Q.turnIn(q, QUESTS_BY_ID.boarbane);
  const relic = q.items.find((i) => i?.typeId === "ponce:kingsfall");
  assert(relic && relic.dur === undefined && infusionsOf(relic).length === 3, "Legendary reward: Kingsfall, unbreakable, 3 infusions");
  assert(effectiveDamage(relic) > effectiveDamage(elite), `Relic out-hits the Elite reward (${effectiveDamage(relic).toFixed(1)} vs ${effectiveDamage(elite).toFixed(1)})`);
  for (const type of WEAPON_KEYS) {
    const [rid] = Object.entries(WEAPON_DEFS).find(([, w]) => w.tier === 3 && w.type === type);
    const [tid] = Object.entries(WEAPON_DEFS).find(([, w]) => w.tier === 2 && w.type === type);
    const r = new ItemStack(rid), t = new ItemStack(tid); t.setDynamicProperty("ponce:quality", "masterwork");
    if (!(effectiveDamage(r) > effectiveDamage(t))) assert(false, `${type} relic beats a plain Masterwork Tier II`);
  }
  assert(true, "every Relic beats a Masterwork Tier II of its type");
  assert(Object.values(WEAPON_DEFS).filter((w) => w.tier === 3).every((w) => !w.durability && w.infusions.length === 3 && !w.forge), "all 8 Relics: unbreakable, 3 infusions, not forgeable");

  // Rewards scale with difficulty
  const avg = (diff, k) => { const qs = QUESTS.filter((x) => x.difficulty === diff && !x.repeatable); return qs.reduce((a, x) => a + x.rewards[k], 0) / qs.length; };
  const scaled = [1, 2, 3, 4, 5].every((n, i, arr) => i === 0 || (avg(n, "xp") > avg(arr[i - 1], "xp") && avg(n, "col") > avg(arr[i - 1], "col")));
  assert(scaled, "average EXP and Col rise with every difficulty tier");
  assert(QUESTS.filter((x) => x.rewards.weapon?.kind === "relic").every((x) => x.difficulty === 5), "only Legendary quests give Relics");

  // Repeatable, cap, abandon
  Q.accept(q, QUESTS_BY_ID.pest_control); kill("ponce:thornback_hare", 20);
  await Q.turnIn(q, QUESTS_BY_ID.pest_control);
  assert(Q.questStatus(q, QUESTS_BY_ID.pest_control) === "available", "repeatable quest can be taken again");
  Q.accept(q, QUESTS_BY_ID.hare_hunt);
  Q.abandon(q, QUESTS_BY_ID.hare_hunt);
  assert(!d.quests.active.hare_hunt && Q.questStatus(q, QUESTS_BY_ID.hare_hunt) === "available", "abandoning frees the quest");

  // Hooks from other systems
  Q.accept(q, QUESTS_BY_ID.first_ore);
  const node = dim.setBlock({ x: 710, y: 10, z: 0 }, "ponce:ember_copper_node");
  fire("playerBreakBlock", { block: node, brokenBlockPermutation: { type: { id: "ponce:ember_copper_node" } }, player: q, dimension: dim });
  assert(Q.objectiveProgress(q, QUESTS_BY_ID.first_ore, 0) === 1, "mining a node advances mining quests");
  d.quests.done.first_ore = 1; d.quests.done.first_blade = 1;
  Q.accept(q, QUESTS_BY_ID.fine_work);
  Q.notify(q, "forge", "standard"); Q.notify(q, "forge", "fine"); Q.notify(q, "forge", "masterwork");
  assert(Q.objectiveProgress(q, QUESTS_BY_ID.fine_work, 0) === 2, "Fine Work counts only Fine-or-better forges");

  // Shop
  d.col = 5;
  const smithShop = async (sel) => { globalThis.nextFormResponse = [{ canceled: false, selection: sel }]; await Q.openShop(q, "smith"); };
  await smithShop(1);
  assert(count("ponce:ironheart_ingot") === 0 && q.msgs.some((m) => m.includes("Not enough Col")), "can't buy without enough Col");
  d.col = 100; await smithShop(1);
  assert(count("ponce:ironheart_ingot") === 1 && d.col === 75, "buying an Ironheart Ingot costs 25 Col");
  put("ponce:raw_ironheart", 6);
  const { SHOPS } = await import("../behavior_pack/scripts/quests_data.js");
  await smithShop(SHOPS.smith.buy.length + 0); // first sellable row the player holds
  assert(count("ponce:raw_ironheart") === 0 && d.col === 75 + 60, "selling 6 Raw Ironheart pays 60 Col");
}

// ================= Floor 1: Wayfarer's Rest =================
{
  const g = await import("../behavior_pack/scripts/floor1_gen.js");
  const f1 = await import("../behavior_pack/scripts/floors.js");
  const { BlockTypes } = await import("@minecraft/server");
  const { FLOOR1, ARRIVAL, NPC_SPOTS } = g;
  const C = FLOOR1.center, BASE = FLOOR1.base;
  dim.allLoaded = true;
  dim.factory = (id, loc) => { const e = makeEntity(id, 20); e.location = { ...loc }; return e; };
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;

  // Generator sanity
  let total = 0, outside = 0;
  for (let cx = g.CHUNK_BOUNDS.min.x; cx <= g.CHUNK_BOUNDS.max.x; cx++) for (let cz = g.CHUNK_BOUNDS.min.z; cz <= g.CHUNK_BOUNDS.max.z; cz++) {
    if (!g.chunkHasIsland(cx, cz)) continue;
    for (const op of g.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  assert(total > 500000 && outside === 0, `generator: ${total} block ops, every one inside its own chunk`);
  assert(g.chunkOps(C.x >> 4, C.z >> 4).length === g.chunkOps(C.x >> 4, C.z >> 4).length, "generation is deterministic");
  assert(g.inTown(C.x + 10, C.z) && !g.inTown(C.x + 60, C.z) && g.onIsland(C.x + 200, C.z) && !g.onIsland(C.x + 300, C.z), "town and island bounds");

  // New player arrives in town
  const v = makePlayer("Arrival"); world.players.push(v);
  Object.assign(v, { dimension: dim, location: { x: 0, y: 70, z: 0 }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: v, initialSpawn: true });
  system.tick(12);
  assert(v.teleportedTo && Math.abs(v.teleportedTo.x - ARRIVAL.x) < 1 && Math.abs(v.teleportedTo.z - ARRIVAL.z) < 1, "first login: sent to Wayfarer's Rest");
  assert(v.spawnPoint && v.effects.slow_falling, "spawn point set in town, slow falling while the town loads");

  // The island builds around the player
  v.location = { ...ARRIVAL };
  system.tick(400);
  const centerChunk = [C.x >> 4, C.z >> 4];
  assert(f1.isChunkBuilt(1, ...centerChunk), "the town chunk gets built");
  assert(typeAt(C.x, BASE + 5, C.z) === "minecraft:water" && typeAt(C.x, BASE + 2, C.z) === "minecraft:chiseled_stone_bricks", "Fountain of Youth: pillar with water on top");
  assert(typeAt(C.x + 17, BASE + 1, C.z + 15) === "ponce:smithing_forge" && typeAt(C.x - 18, BASE + 1, C.z - 21) === "ponce:cooking_pot", "the smithy has a forge, the kitchen a cooking pot");
  assert(typeAt(C.x, BASE, C.z + 20) === "minecraft:dirt_path", "fallback block ids: grass_path missing -> dirt_path used");
  const leaf = [...dim.blocks.values()].find((b) => b.typeId.endsWith("_leaves"));
  assert(leaf?.states?.persistent_bit === true, "tree leaves are placed persistent (never decay)");
  const saved = world.getDynamicProperty("ponce:floor1_chunks");
  assert(saved.split("").filter((c) => c === "1").length >= 40, "built chunks are saved in the world");

  // Quest givers move in, once
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g.isOnFloor1(e.location));
  assert(npcs.length === 4 && npcs.every((n) => n.nameTag && Math.hypot(n.location.x - NPC_SPOTS[n.typeId].x, n.location.z - NPC_SPOTS[n.typeId].z) < 1), "Marla, Bram, Pip and Wren appear at their buildings");
  for (const n of npcs) {
    const x = Math.floor(n.location.x), z = Math.floor(n.location.z);
    const open = (y) => [undefined, "minecraft:air"].includes(typeAt(x, y, z));
    if (!open(BASE + 1) || !open(BASE + 2)) assert(false, `${n.typeId} has room to stand`);
  }
  assert(true, "every quest giver has two blocks of headroom");

  // Towns built before Wren existed still get her (catch-up placement)
  const wren = npcs.find((n) => n.typeId === "ponce:npc_merchant");
  wren.isValid = false;
  world.setDynamicProperty("ponce:floor1_npcs", JSON.stringify(["ponce:npc_guild", "ponce:npc_smith", "ponce:npc_cook"]));
  system.tick(220);
  assert(dim.entities.filter((e) => e.isValid && e.typeId === "ponce:npc_merchant" && g.isOnFloor1(e.location)).length === 1,
    "a town built before an update gets its new merchant");

  // Wren's general store: food bundles, pricey potions, pickaxes locked by Mining level
  {
    const Q = await import("../behavior_pack/scripts/quests.js");
    const { SHOPS } = await import("../behavior_pack/scripts/quests_data.js");
    const row = (id, pred = () => true) => SHOPS.merchant.buy.findIndex(([i, , o]) => i === id && pred(o ?? {}));
    const shop = async (sel) => { globalThis.nextFormResponse = [{ canceled: false, selection: sel }]; await Q.openShop(v, "merchant"); };
    const vd = getDataFor(v);
    const has = (id) => v.items.filter((it) => it?.typeId === id).reduce((n, it) => n + it.amount, 0);
    vd.col = 1000; vd.jobs.mining.level = 1;
    await shop(row("minecraft:bread"));
    assert(has("minecraft:bread") === 4 && vd.col === 988, "bread comes in a bundle of 4 for 12 Col");
    const heal = SHOPS.merchant.buy.find(([, , o]) => o?.cmd?.endsWith(" 21"));
    assert(heal[1] >= 500 && SHOPS.merchant.buy.every(([i, p, o]) => o?.cmd || i.endsWith("_pickaxe") || p <= 250), "healing potions cost far more than anything else in the store");
    v.commands.length = 0;
    await shop(SHOPS.merchant.buy.indexOf(heal));
    assert(v.commands.includes("give @s potion 1 21") && vd.col === 988 - heal[1], "buying a Potion of Healing hands it over");
    vd.col = 1000;
    await shop(row("minecraft:stone_pickaxe"));
    assert(has("minecraft:stone_pickaxe") === 0 && vd.col === 1000 && v.msgs.some((m) => m.includes("Mining 5")), "the stone pickaxe is locked below Mining 5");
    await shop(row("minecraft:wooden_pickaxe"));
    assert(has("minecraft:wooden_pickaxe") === 1, "the wooden pickaxe is sold from Mining 1");
    vd.jobs.mining.level = 12;
    await shop(row("minecraft:iron_pickaxe"));
    assert(has("minecraft:iron_pickaxe") === 1 && SHOPS.merchant.buy.every(([i, , o]) => !i.endsWith("_pickaxe") || o?.miningLevel),
      "at Mining 12 the iron pickaxe unlocks; every pickaxe has a Mining requirement");
    assert(SHOPS.merchant.buy.find(([i]) => i === "minecraft:diamond_pickaxe")?.[2]?.miningLevel === 20, "the diamond pickaxe unlocks at Mining 20 (for Tamahagane)");
  }

  // A chunk that unloads mid-build is retried, not marked done
  const testChunk = [(C.x + 160) >> 4, C.z >> 4];
  dim.unloaded.add(testChunk.join(","));
  v.location = { x: C.x + 160, y: BASE + 2, z: C.z };
  system.tick(300);
  assert(!f1.isChunkBuilt(1, ...testChunk), "unloaded chunk is not marked built");
  dim.unloaded.clear(); system.tick(300);
  assert(f1.isChunkBuilt(1, ...testChunk), "built once it loads");

  // Forest spawning: Floor 1 mobs only, outside town, capped
  system.tick(40 * 12);
  const floorMobs = () => dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g.isOnFloor1(e.location));
  const near = floorMobs().filter((e) => Math.hypot(e.location.x - v.location.x, e.location.z - v.location.z) <= 40);
  assert(near.length >= 4 && near.length <= f1.SPAWN.cap + 1, `forest spawns Floor 1 mobs near the player (${near.length} nearby, cap ${f1.SPAWN.cap}, +1 for a boar herd)`);
  assert(floorMobs().every((e) => !g.inTown(e.location.x, e.location.z)), "nothing spawns inside town");
  const kinds = new Set(floorMobs().map((e) => e.typeId));
  assert([...kinds].every((k) => ["ponce:meadow_jelly", "ponce:thornback_hare", "ponce:tusk_boar", "ponce:field_wasp", "ponce:burrow_mole", "ponce:moss_golemite"].includes(k)), "only Floor 1 mobs: " + [...kinds].join(", "));
  v.location = { ...ARRIVAL };
  const inTownBefore = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g.inTown(e.location.x, e.location.z)).length;
  system.tick(40 * 5);
  assert(dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g.inTown(e.location.x, e.location.z)).length === inTownBefore, "standing in town spawns nothing");

  // No Minecraft mobs on the floor
  const zombie = makeEntity("minecraft:zombie", 20); zombie.location = { x: C.x + 100, y: BASE + 1, z: C.z };
  const groundZombie = makeEntity("minecraft:zombie", 20); groundZombie.location = { x: 50, y: 64, z: 50 };
  const jelly = makeEntity("ponce:meadow_jelly", 12); jelly.location = { x: C.x + 100, y: BASE + 1, z: C.z };
  for (const e of [zombie, groundZombie, jelly]) { e.remove = () => { e.isValid = false; }; fire("entitySpawn", { entity: e }); }
  assert(!zombie.isValid && groundZombie.isValid && jelly.isValid, "vanilla mobs are removed on Floor 1 only; tower mobs stay");

  // Falling off the edge
  v.teleportedTo = undefined;
  v.location = { x: C.x + 240, y: BASE - 90, z: C.z }; v.velocity = { x: 0, y: -1.5, z: 0 };
  system.tick(10);
  assert(v.teleportedTo && Math.abs(v.teleportedTo.z - ARRIVAL.z) < 1, "falling off the island returns you to town");
  v.velocity = { x: 0, y: 0, z: 0 };
}

// ================= Relic requirements: half strength below them =================
{
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { effectiveDamage } = await import("../behavior_pack/scripts/weapons.js");
  const { useSkill } = await import("../behavior_pack/scripts/abilities.js");
  const relics = Object.entries(WEAPON_DEFS).filter(([, w]) => w.tier === 3 && w.relic === "quest");
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  assert(relics.every(([, r]) => {
    const t2 = Object.values(WEAPON_DEFS).find((w) => w.tier === 2 && w.type === r.type);
    return r.req.level === 25 && sum(r.req.stats) >= 40 && sum(r.req.stats) <= 46 && sum(r.req.stats) > sum(t2.req.stats) * 3;
  }), "Relics need Lv 25 and 40-46 stat points (of 72 at Lv 25)");
  let worst = Infinity;
  for (const [rid, r] of relics) {
    const [tid] = Object.entries(WEAPON_DEFS).find(([, w]) => w.tier === 2 && w.type === r.type);
    const mw = new ItemStack(tid); mw.setDynamicProperty("ponce:quality", "masterwork");
    worst = Math.min(worst, (effectiveDamage(new ItemStack(rid)) * 0.5) / effectiveDamage(mw));
  }
  assert(worst > 1, `at half strength every Relic still beats a Masterwork Tier II (worst case ${worst.toFixed(2)}x)`);

  // In combat: below requirements a Relic deals 50% (other weapons 25%), and its skills still work
  const r = makePlayer("Relicbearer"); world.players.push(r);
  Object.assign(r, { dimension: dim, location: { x: 900.5, y: 64, z: 0.5 }, isSneaking: false });
  fire("playerSpawn", { player: r, initialSpawn: true });
  const rd = getDataFor(r); rd.starter = "ponce:wayfarers_sword"; rd.level = 12;
  Object.assign(rd.stats, { str: 34, vit: 12 }); // same stats both times; only the level requirement differs
  const realRandom = Math.random; Math.random = () => 0.99;
  const dummyHit = (item, dmg) => {
    r.setHeld(item); system.tick(30);
    const t = dim.spawnEntity("ponce:tusk_boar", { x: 900.5, y: 64, z: 2.5 }); t.health.currentValue = t.health.effectiveMax = 1000;
    t.health.currentValue -= dmg; fire("entityHurt", { hurtEntity: t, damage: dmg, damageSource: { cause: "entityAttack", damagingEntity: r } });
    return 1000 - t.health.currentValue;
  };
  const kingsfall = new ItemStack("ponce:kingsfall");
  const under = dummyHit(kingsfall, 26);
  rd.level = 25;
  const met = dummyHit(kingsfall, 26);
  Math.random = realRandom;
  assert(Math.abs(under / met - 0.5) < 0.05, `below requirements: half strength (${under.toFixed(1)} vs ${met.toFixed(1)})`);
  assert(r.msgs.some((m) => m.includes("half strength")), "player is told the Relic works at half strength");
  Object.assign(rd, { level: 12 }); Object.assign(rd.stats, { str: 0, vit: 0 });
  rd.skills.push("great_arc"); rd.activeSkill.greatsword = "great_arc";
  r.setHeld(kingsfall);
  const t = dim.spawnEntity("ponce:tusk_boar", { x: 900.5, y: 64, z: 2.5 }); t.health.currentValue = t.health.effectiveMax = 1000;
  useSkill(r, kingsfall);
  assert(t.health.currentValue < 1000, "Relic skills still work below its requirements");
  const iron = new ItemStack("ponce:iron_greatsword", 1, [], 450); r.setHeld(iron); rd.skills.push("great_overhead");
  useSkill(r, iron);
  assert(r.actionBar.includes("can't use skills"), "ordinary weapons still block skills below their requirements");
}

// ================= Guardian's Arena, Stair Gate, map =================
{
  const g = await import("../behavior_pack/scripts/floor1_gen.js");
  const f1 = await import("../behavior_pack/scripts/floors.js");
  const { ARENA, GATE, FLOOR1 } = g;
  const fireBefore = (n, e) => { world.beforeEvents[n].h.forEach((f) => f(e)); return e; };
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;

  // Layout
  assert(Math.abs(Math.hypot(ARENA.x - FLOOR1.center.x, ARENA.z - FLOOR1.center.z) - 185) < 1 && ARENA.z < FLOOR1.center.z, "arena sits 185 blocks out, to the north");
  let flat = true;
  for (let dx = -16; dx <= 16; dx += 4) for (let dz = -16; dz <= 16; dz += 4) if (g.surfaceY(ARENA.x + dx, ARENA.z + dz) !== ARENA.y) flat = false;
  assert(flat, "the arena floor is flat");

  // Build it in the game
  const a = makePlayer("Challenger"); world.players.push(a);
  Object.assign(a, { dimension: dim, location: { x: ARENA.x, y: ARENA.y + 1, z: ARENA.z }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: a, initialSpawn: true });
  a.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 0.5 };
  system.tick(500);
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate" && typeAt(GATE.x + 2, GATE.y + 4, GATE.z) === "ponce:stair_gate", "the Stair Gate fills the north archway");
  assert(typeAt(ARENA.x, ARENA.y, ARENA.z) === "minecraft:chiseled_stone_bricks", "chiseled dais in the middle");
  assert(typeAt(GATE.x, ARENA.y + 7, GATE.z - 7) === "minecraft:stone_bricks", "a stairway climbs away behind the gate");
  let leaves = 0;
  for (const [k, b] of dim.blocks) {
    if (!b.typeId.endsWith("_leaves") && !b.typeId.endsWith("_log")) continue;
    const [x, , z] = k.split(",").map(Number);
    if (Math.hypot(x - ARENA.x, z - ARENA.z) < 17) leaves++;
  }
  assert(leaves === 0, "no trees inside the arena");

  // Forest spawns stay out of the arena
  system.tick(40 * 10);
  const inArena = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && !e.families.includes("ponce_boss") && Math.hypot(e.location.x - ARENA.x, e.location.z - ARENA.z) < ARENA.radius + 6);
  assert(inArena.length === 0, "the spawner keeps the arena (and the ground just outside its walls) clear");

  // Gate: sealed until Ironhide falls, then open (Floor 2 not built yet)
  const ad = getDataFor(a);
  const useGate = () => { const e = fireBefore("playerInteractWithBlock", { block: { typeId: "ponce:stair_gate", location: GATE }, player: a, isFirstEvent: true, cancel: false }); system.tick(1); return e; };
  const e1 = useGate();
  assert(e1.cancel && a.msgs.some((m) => m.includes("Stair Gate is sealed")), "gate is sealed before beating Ironhide");
  ad.highestFloor = 2;
  a.teleportedTo = undefined;
  useGate();
  const F2 = await import("../behavior_pack/scripts/floor2_gen.js");
  assert(a.teleportedTo && Math.abs(a.teleportedTo.x - F2.ARRIVAL.x) < 1 && Math.abs(a.teleportedTo.z - F2.ARRIVAL.z) < 1, "after the victory the gate takes you up to Floor 2");

  // Walking into the gate works too (no tap needed), sealed or open
  const gateFront = { x: GATE.x + 0.5, y: GATE.y, z: GATE.z + 1.5 };
  const before = { ...a.location };
  ad.highestFloor = 1; a.msgs.length = 0; a.teleportedTo = undefined;
  a.location = { ...gateFront };
  system.tick(30);
  const sealedMsgs = a.msgs.filter((m) => m.includes("Stair Gate is sealed")).length;
  assert(sealedMsgs === 1 && !a.teleportedTo, "walking into a sealed gate tells you it's sealed (once, not every tick)");
  ad.highestFloor = 2;
  system.tick(100);
  assert(a.teleportedTo && Math.abs(a.teleportedTo.x - F2.ARRIVAL.x) < 1, "walking into the open gate takes you up to Floor 2");
  a.location = { x: GATE.x + 0.5, y: GATE.y, z: GATE.z + 8.5 }; a.teleportedTo = undefined;
  system.tick(30);
  assert(!a.teleportedTo, "standing a few blocks away from the gate does nothing");
  a.location = before;

  // Map text
  a.location = { x: FLOOR1.center.x + 0.5, y: FLOOR1.base + 1, z: FLOOR1.center.z + 10.5 };
  const t1 = f1.mapText(a);
  assert(t1.includes("Floor 1") && t1.includes("you're in town") && /Guardian's arena.*blocks north/.test(t1) && t1.includes("open to you"), "map: where you are, the arena's direction, gate status");
  a.location = { x: 0, y: 64, z: 0 };
  assert(f1.mapText(a).includes("world below"), "map off the floor says so");
  assert(g.directionText({ x: 0, z: 0 }, { x: 0, z: -100 }) === "100 blocks north" && g.directionText({ x: 0, z: 0 }, { x: 70, z: 70 }) === "99 blocks south-east", "compass directions (north is -z)");
}

// ================= Floor 2: the Misty Marsh and the Mire Hydra =================
{
  const g2 = await import("../behavior_pack/scripts/floor2_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const MH = await import("../behavior_pack/scripts/multihead.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID } = await import("../behavior_pack/scripts/quests_data.js");
  const { isTarget } = await import("../behavior_pack/scripts/combat.js");
  const { FLOOR, ARENA, GATE, ARRIVAL, NPC_SPOTS } = g2;
  const BASE = FLOOR.base;
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;
  dim.allLoaded = true;

  // Bodies get a working rideable component; heads report what they ride
  dim.factory = (id, loc) => {
    const hp = id.endsWith("hydra") ? 750 : id.startsWith("ponce:hydra_head") ? 250 : 30;
    const e = makeEntity(id, hp); e.location = { ...loc };
    const riders = [];
    const rideable = { addRider(h) { riders.push(h); h.ridingOn = e; return true; }, getRiders: () => riders.filter((r) => r.isValid) };
    const riding = { get entityRidingOn() { return e.ridingOn; } };
    e.getComponent = (n) => (n === "minecraft:health" ? e.health : n === "minecraft:rideable" && id.endsWith("hydra") ? rideable : n === "minecraft:riding" ? riding : undefined);
    e.remove = () => { e.isValid = false; };
    return e;
  };

  // ---- Generator ----
  let total = 0, outside = 0, water = 0, land = 0;
  for (let cx = g2.CHUNK_BOUNDS.min.x; cx <= g2.CHUNK_BOUNDS.max.x; cx++) for (let cz = g2.CHUNK_BOUNDS.min.z; cz <= g2.CHUNK_BOUNDS.max.z; cz++) {
    if (!g2.chunkHasIsland(cx, cz)) continue;
    for (const op of g2.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  for (let i = 0; i < 4000; i++) {
    const a = Math.random() * Math.PI * 2, r = FLOOR.townRadius + 10 + Math.random() * 150;
    const x = Math.floor(FLOOR.center.x + Math.cos(a) * r), z = Math.floor(FLOOR.center.z + Math.sin(a) * r);
    if (!g2.onIsland(x, z)) continue;
    if (g2.isWater(x, z)) water++; else land++;
  }
  assert(total > 400000 && outside === 0, `marsh generator: ${total} block ops, all inside their chunks`);
  assert(water > land * 1.2 && land > water * 0.2, `a marsh: mostly shallow water with dry hummocks (${water} water / ${land} land samples)`);
  assert(Math.hypot(ARENA.x - FLOOR.center.x, ARENA.z - FLOOR.center.z) > 150 && ARENA.z < FLOOR.center.z, "Hydra Pool lies at the end of the north boardwalk");

  // ---- Arriving through Floor 1's gate, the marsh builds and the fog rolls in ----
  const h = makePlayer("Hydrabane"); world.players.push(h);
  Object.assign(h, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: h, initialSpawn: true });
  const hd = getDataFor(h); hd.starter = "ponce:wayfarers_sword";
  system.tick(20);
  assert(floors.unlockedFloors(h).length === 1, "only Floor 1 is unlocked at first");
  assert(Q.questStatus(h, QUESTS_BY_ID.frog_chorus) === "locked", "Floor 2 quests are locked until you reach Floor 2");
  hd.highestFloor = 2;
  assert(floors.unlockedFloors(h).length === 2 && Q.questStatus(h, QUESTS_BY_ID.frog_chorus) === "available", "after Ironhide: Floor 2 travel and quests unlock");

  h.location = { ...ARRIVAL };
  system.tick(500);
  assert(floors.isChunkBuilt(2, FLOOR.center.x >> 4, FLOOR.center.z >> 4), "Stiltwater gets built");
  assert(typeAt(FLOOR.center.x + 6, BASE + 1, FLOOR.center.z + 4) === "minecraft:mangrove_planks" && typeAt(FLOOR.center.x + 6, BASE, FLOOR.center.z + 4) === "minecraft:water", "the town deck stands over the water");
  assert(typeAt(FLOOR.center.x + 5, BASE, FLOOR.center.z + 5) === "minecraft:mangrove_log", "on mangrove stilts");
  assert(h.commands.some((c) => c === "fog @s push ponce:marsh_fog ponce_floor"), "the marsh fog rolls in on Floor 2");
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g2.isOnFloor(e.location));
  assert(npcs.length === 4 && npcs.some((n) => n.typeId === "ponce:npc_warden") && npcs.some((n) => n.typeId === "ponce:npc_merchant"), "Ysolde, Bram, Pip and Wren set up in Stiltwater");
  h.location = { x: 0, y: 64, z: 0 }; system.tick(20);
  assert(h.commands.includes("fog @s remove ponce_floor"), "the fog lifts when you leave");

  // ---- Floor 2 spawning ----
  h.location = { x: FLOOR.center.x + 90.5, y: BASE + 2, z: FLOOR.center.z + 0.5 };
  system.tick(400);
  world.timeOfDay = 18000; system.tick(40 * 15);
  world.timeOfDay = 6000;
  const f2mobs = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g2.isOnFloor(e.location));
  const kinds = new Set(f2mobs.map((e) => e.typeId));
  assert(f2mobs.length >= 4 && [...kinds].every((k) => ["ponce:bog_frog", "ponce:will_o_wisp", "ponce:mire_shambler", "ponce:marsh_gator"].includes(k)), "only marsh creatures spawn on Floor 2: " + [...kinds].join(", "));
  const wisps = f2mobs.filter((e) => e.typeId === "ponce:will_o_wisp");
  assert(wisps.every((w) => w.location.y >= g2.surfaceY(Math.floor(w.location.x), Math.floor(w.location.z)) + 2), "wisps float above the ground");
  assert(f2mobs.filter((e) => e.typeId === "ponce:mire_shambler").every((e) => !g2.isWater(Math.floor(e.location.x), Math.floor(e.location.z))), "shamblers only spawn on dry land");

  // ---- Wisps blink away when struck ----
  const wisp = dim.spawnEntity("ponce:will_o_wisp", { x: FLOOR.center.x + 90.5, y: BASE + 3, z: FLOOR.center.z + 5.5 });
  const rr = Math.random; Math.random = () => 0.1;
  fire("entityHurt", { hurtEntity: wisp, damage: 2, damageSource: { cause: "entityAttack", damagingEntity: h } });
  Math.random = rr;
  assert(Math.hypot(wisp.location.x - (FLOOR.center.x + 90.5), wisp.location.z - (FLOOR.center.z + 5.5)) > 3, "a struck wisp flickers away");

  // ---- The Mire Hydra ----
  h.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 10.5 };
  system.tick(500); // build the arena
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate", "the Hydra Pool has its own Stair Gate");
  const lure = new ItemStack("ponce:mire_lure");
  h.items[0] = lure;
  h.location = { x: ARENA.x + 60, y: ARENA.y + 1, z: ARENA.z };
  fire("itemUse", { source: h, itemStack: lure });
  assert(h.items[0] === lure && h.msgs.some((m) => m.includes("Hydra Pool")), "outside the pool the lure does nothing and points the way");
  h.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 8.5 };
  fire("itemUse", { source: h, itemStack: lure });
  system.tick(2); // heads grow on the body's first tick
  const body = dim.entities.find((e) => e.isValid && e.typeId === "ponce:mire_hydra");
  const heads = () => body.getComponent("minecraft:rideable").getRiders();
  assert(body && heads().length === 3 && h.items[0] === undefined, "the lure calls up the hydra with three heads riding its body");
  assert(heads().filter((x) => x.typeId === "ponce:hydra_head_acid").length === 1, "the middle head is the acid spitter");
  assert(!isTarget(body) && heads().every((x) => isTarget(x)), "skills can't hit the body, only the heads");

  // Body health mirrors the heads (boss bar)
  heads()[0].health.currentValue = 100; system.tick(2);
  assert(body.health.currentValue === 100 + 250 + 250, "boss bar = combined head health");
  assert(heads().every((x) => x.health.effectiveMax === 250), "each head has a modest 250 HP pool (Floor 2 is the introduction)");

  // Severing one head starts its regrowth timer
  const killHead = (x) => { x.health.currentValue = 0; x.isValid = false; fire("entityDie", { deadEntity: x, damageSource: { cause: "entityAttack", damagingEntity: h } }); };
  killHead(heads()[0]);
  assert(heads().length === 2 && h.msgs.some((m) => m.includes("Left head severed")), "a slain head is severed");
  system.tick(20 * 25);
  assert(!h.msgs.some((m) => m.includes("is regrowing")), "no warning yet at 25s");
  system.tick(20 * 2 + 4);
  assert(h.msgs.some((m) => m.includes("is regrowing")), "warning 8s before it regrows");
  system.tick(20 * 9);
  assert(heads().length === 3 && heads().some((x) => x.health.currentValue === 250 && x.dprops["ponce:seat"] === 0), "after 35s the head grows back at full health");

  // The heads attack: a bite for players in front of a head
  for (const x of heads()) x.location = { x: body.location.x, y: body.location.y + 3, z: body.location.z };
  h.location = { x: body.location.x + 2, y: body.location.y, z: body.location.z };
  h.health.currentValue = 20;
  let warned = false, bitten = false;
  for (let i = 0; i < 300 && !bitten; i++) { system.tick(1); if (/rears back|Acid incoming/.test(h.actionBar ?? "")) warned = true; if (h.health.currentValue < 20) bitten = true; }
  assert(warned && bitten, "heads telegraph, then bite or spit at nearby players");

  // Leash
  body.location = { x: ARENA.x + 40, y: ARENA.y, z: ARENA.z }; system.tick(2);
  assert(Math.hypot(body.location.x - ARENA.x, body.location.z - ARENA.z) < 2, "the hydra is held to its pool");

  // Two down, then wait too long: one grows back, and the hydra stands
  killHead(heads()[0]); killHead(heads()[0]);
  assert(heads().length === 1 && h.msgs.some((m) => m.includes("frenzy")), "the last head goes into a frenzy");
  system.tick(20 * 36);
  assert(heads().length === 3 && body.isValid, "too slow: the severed heads grow back");

  // All three within the window: the hydra falls
  Q.accept(h, QUESTS_BY_ID.shambling_dead); // (unrelated quest, to show boss credit only goes to boss quests)
  hd.level = 12; hd.quests.done.shambling_dead = 1; hd.quests.done.gator_hunt = 1; delete hd.quests.active.shambling_dead;
  Q.accept(h, QUESTS_BY_ID.heads_will_roll);
  const col0 = hd.col, xp0 = hd.xp + hd.level * 1e6;
  killHead(heads()[0]); system.tick(20 * 10); killHead(heads()[0]); system.tick(20 * 10); killHead(heads()[0]);
  assert(!body.isValid, "every head down at once: the Mire Hydra falls");
  assert(hd.highestFloor === 3 && hd.col >= col0 + 250, "Floor 2 cleared: +250 Col and the next gate opens");
  assert(hd.xp + hd.level * 1e6 > xp0, "the final blow earns the hydra's EXP");
  assert(dim.drops.some((x) => x.stack.typeId === "ponce:hydra_fang"), "it drops Hydra Fangs");
  assert(Q.questStatus(h, QUESTS_BY_ID.heads_will_roll) === "ready", "\"Heads Will Roll\" is ready to turn in");
  h.teleportedTo = undefined;
  const F3a = await import("../behavior_pack/scripts/floor3_gen.js");
  assert(floors.useStairGate(h, 2) === "travel" && Math.abs(h.teleportedTo.x - F3a.ARRIVAL.x) < 1, "the Hydra Pool's gate takes you up to Floor 3");
  assert(floors.mapText(h).includes("Floor 2") && floors.mapText(h).includes("open to you"), "the map knows you're on Floor 2");

  // Regular hydra-kind (planned for around Floor 15): no lure, arena or floor clear, just a dangerous mob
  MH.SPECIES["ponce:test_hydra"] = { ...MH.SPECIES["ponce:mire_hydra"], name: "Fen Hydra", guardian: undefined, loot: [["ponce:hydra_scale", 1, 1]] };
  const wild = dim.spawnEntity("ponce:test_hydra", { x: FLOOR.center.x + 120.5, y: BASE + 1, z: FLOOR.center.z + 0.5 });
  system.tick(2);
  const wildHeads = () => wild.getComponent("minecraft:rideable").getRiders();
  assert(wildHeads().length === 3 && !wild.tagList.includes("ponce_arena"), "a spawned hydra-kind grows all heads at once, with no arena leash");
  const floorBefore = hd.highestFloor, drops0 = dim.drops.length;
  wild.location = { x: FLOOR.center.x + 200, y: BASE + 1, z: FLOOR.center.z }; system.tick(2);
  assert(wild.location.x === FLOOR.center.x + 200, "regular hydra-kind roam freely");
  killHead(wildHeads()[0]); killHead(wildHeads()[0]); killHead(wildHeads()[0]);
  assert(!wild.isValid && dim.drops.length > drops0 && hd.highestFloor === floorBefore, "it drops loot when every head falls, but clears no floor");
  delete MH.SPECIES["ponce:test_hydra"];
}

// ================= Hydra Relics =================
{
  const { WEAPON_DEFS, INFUSIONS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { effectiveDamage, infusionsOf, weaponBonus } = await import("../behavior_pack/scripts/weapons.js");
  const { ORDER } = await import("../behavior_pack/scripts/forging.js");
  const MH = await import("../behavior_pack/scripts/multihead.js");
  const g2 = await import("../behavior_pack/scripts/floor2_gen.js");
  const hydra = Object.entries(WEAPON_DEFS).filter(([, w]) => w.relic === "hydra");
  const quest = Object.values(WEAPON_DEFS).filter((w) => w.relic === "quest");
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

  assert(hydra.length === 8 && hydra.every(([, w]) => w.tier === 3 && !w.durability && !w.forge), "8 Hydra Relics, one per type: unbreakable, not forgeable");
  assert(hydra.every(([, w]) => w.req.level === 30 && sum(w.req.stats) >= 50 && sum(w.req.stats) <= 54), "Lv 30 requirements with ~52 stat points (of 87 at Lv 30)");
  assert(hydra.every(([, w]) => w.damage === quest.find((q) => q.type === w.type).damage + 1), "base damage exactly 1 above the quest Relic of the same type");
  assert(hydra.every(([, w]) => JSON.stringify(w.infusions) === JSON.stringify(["ponce:hydra_fang", "relic:hydras_eye", "relic:hydras_thirst"])), "built in: Hydra Fang (damage), Hydra's Eye (crit), Hydra's Thirst (lifesteal)");
  const b = weaponBonus(new ItemStack("ponce:mireblade"));
  assert(Math.abs(b.damage - 2.5) < 1e-9 && Math.abs(b.crit - 0.15) < 1e-9 && b.lifesteal === 0.04, "Mireblade bonuses: +2.5 damage, +15% crit, 4% lifesteal");
  assert(Object.values(INFUSIONS).filter((i) => i.relicOnly).every((i) => i.cost === undefined) && ORDER.every(([id]) => WEAPON_DEFS[id].tier !== 3), "Hydra's Eye and Thirst can't be forged");

  // Lifesteal in combat
  const p = makePlayer("Thirsty"); world.players.push(p);
  Object.assign(p, { dimension: dim, location: { x: 1100.5, y: 64, z: 0.5 }, isSneaking: false });
  fire("playerSpawn", { player: p, initialSpawn: true });
  const pd = getDataFor(p); pd.starter = "ponce:wayfarers_sword";
  Object.assign(pd, { level: 30 }); Object.assign(pd.stats, { str: 26, dex: 26 });
  const blade = new ItemStack("ponce:mireblade"); p.setHeld(blade); system.tick(20);
  const t = dim.spawnEntity("ponce:tusk_boar", { x: 1100.5, y: 64, z: 2.5 }); t.health.currentValue = t.health.effectiveMax = 1000;
  p.health.currentValue = 10;
  const realRandom = Math.random; Math.random = () => 0.99;
  t.health.currentValue -= 19; fire("entityHurt", { hurtEntity: t, damage: 19, damageSource: { cause: "entityAttack", damagingEntity: p } });
  Math.random = realRandom;
  const dealt = 1000 - t.health.currentValue, healed = p.health.currentValue - 10;
  assert(healed > 0 && Math.abs(healed - dealt * 0.04) < 0.01, `Hydra's Thirst heals 4% of each hit (${dealt.toFixed(1)} dealt, ${healed.toFixed(2)} healed)`);

  // Drops: guaranteed the first time, matching the finisher's weapon type, then 15%
  const sp = MH.SPECIES["ponce:mire_hydra"];
  const realDefeat = (heldId) => {
    p.setHeld(new ItemStack(heldId));
    const body = dim.spawnEntity("ponce:mire_hydra", { x: g2.ARENA.x + 0.5, y: g2.ARENA.y, z: g2.ARENA.z + 0.5 });
    system.tick(2);
    for (const hd of body.getComponent("minecraft:rideable").getRiders()) { hd.health.currentValue = 0; hd.isValid = false; fire("entityDie", { deadEntity: hd, damageSource: { cause: "entityAttack", damagingEntity: p } }); }
  };
  p.location = { x: g2.ARENA.x + 0.5, y: g2.ARENA.y + 1, z: g2.ARENA.z + 5.5 };
  realDefeat("ponce:iron_katana");
  const relics = () => p.items.filter((i) => i && WEAPON_DEFS[i.typeId]?.relic === "hydra");
  assert(relics().length === 1 && relics()[0].typeId === "ponce:severance", "first Hydra kill: a guaranteed Hydra Relic matching your weapon (katana -> Severance)");
  assert(relics()[0].lore.some((l) => l.includes("Mire Hydra")), "its tooltip says where it came from");
  Math.random = () => 0.5;
  realDefeat("ponce:iron_katana");
  assert(relics().length === 1, "later kills: no drop on a miss (15% chance)");
  Math.random = () => 0.05;
  realDefeat("ponce:iron_greatsword");
  Math.random = realRandom;
  assert(relics().length === 2 && relics()[1].typeId === "ponce:threefold_ruin", "later kills: a 15% roll drops another (greatsword -> Threefold Ruin)");
  assert(sp.guardian.relic.chance === 0.15, "drop chance after the first is 15%");
}

// ================= Floor 3: the Rolling Highlands and Thunderhoof =================
{
  const g3 = await import("../behavior_pack/scripts/floor3_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const TH = await import("../behavior_pack/scripts/thunderhoof.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID, QUESTS } = await import("../behavior_pack/scripts/quests_data.js");
  const { FLOOR, ARENA, GATE, ARRIVAL } = g3;
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;
  dim.allLoaded = true;
  dim.factory = (id, loc) => {
    const proj = id === "minecraft:arrow" ? { owner: undefined, shot: undefined, shoot(v) { this.shot = v; } } : undefined;
    const e = makeEntity(id, id === "ponce:thunderhoof" ? 2600 : 90, proj ? { "minecraft:projectile": proj } : {});
    e.projectile = proj; e.location = { ...loc }; e.remove = () => { e.isValid = false; }; return e;
  };

  // ---- Generator ----
  let total = 0, outside = 0, hmin = 1e9, hmax = -1e9;
  for (let cx = g3.CHUNK_BOUNDS.min.x; cx <= g3.CHUNK_BOUNDS.max.x; cx++) for (let cz = g3.CHUNK_BOUNDS.min.z; cz <= g3.CHUNK_BOUNDS.max.z; cz++) {
    if (!g3.chunkHasIsland(cx, cz)) continue;
    for (const op of g3.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  for (let i = 0; i < 3000; i++) {
    const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 150;
    const x = Math.floor(FLOOR.center.x + Math.cos(a) * r), z = Math.floor(FLOOR.center.z + Math.sin(a) * r);
    if (!g3.onIsland(x, z)) continue;
    const y = g3.surfaceY(x, z); hmin = Math.min(hmin, y); hmax = Math.max(hmax, y);
  }
  assert(total > 400000 && outside === 0, `highlands generator: ${total} block ops, all inside their chunks`);
  assert(hmax - hmin >= 15, `rolling hills: ${hmax - hmin} blocks between the lowest and highest ground`);
  assert(g3.surfaceY(FLOOR.center.x, FLOOR.center.z) > FLOOR.base + 10, "Cairnhold sits on a hilltop");
  // Trails are laid into the hills, never sunk in a trench
  let worstBank = 0, worstStep = 0;
  for (let x = FLOOR.center.x - 200; x <= FLOOR.center.x + 200; x += 2) for (let z = FLOOR.center.z - 200; z <= FLOOR.center.z + 200; z += 2) {
    if (!g3.onIsland(x, z) || g3.trailDistance(x, z) > 0.8 || Math.hypot(x - FLOOR.center.x, z - FLOOR.center.z) < FLOOR.townRadius + 4 || g3.arenaDistance(x, z) < ARENA.radius + 4) continue;
    const y = g3.surfaceY(x, z);
    for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (g3.trailDistance(x + dx, z + dz) >= 2.5) worstBank = Math.max(worstBank, g3.surfaceY(x + dx, z + dz) - y);
    for (const [dx, dz] of [[1, 0], [0, 1]]) if (g3.trailDistance(x + dx, z + dz) <= 0.8) worstStep = Math.max(worstStep, Math.abs(g3.surfaceY(x + dx, z + dz) - y));
  }
  assert(worstBank <= 3 && worstStep <= 1, `highland trails sit in the land: banks at most ${worstBank} high, steps of ${worstStep}`);
  assert(g3.STONE_CIRCLES.length === 4 && g3.STONE_CIRCLES.every((c) => g3.onIsland(c.x, c.z)), "four standing-stone circles out in the hills");

  // ---- Build, quest giver, spawns ----
  const t = makePlayer("Highlander"); world.players.push(t);
  Object.assign(t, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival", isOnGround: true });
  fire("playerSpawn", { player: t, initialSpawn: true });
  const td = getDataFor(t); td.starter = "ponce:wayfarers_sword";
  system.tick(20);
  assert(Q.questStatus(t, QUESTS_BY_ID.bull_run) === "locked", "Floor 3 quests are locked until you reach Floor 3");
  td.highestFloor = 3;
  assert(floors.unlockedFloors(t).length === 3 && Q.questStatus(t, QUESTS_BY_ID.bull_run) === "available", "after the hydra: Floor 3 travel and quests unlock");
  t.location = { ...ARRIVAL };
  system.tick(500);
  assert(floors.isChunkBuilt(3, FLOOR.center.x >> 4, FLOOR.center.z >> 4), "Cairnhold gets built");
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g3.isOnFloor(e.location));
  assert(npcs.length === 4 && npcs.some((n) => n.typeId === "ponce:npc_ranger") && npcs.some((n) => n.typeId === "ponce:npc_merchant"), "Corra, Bram, Pip and Wren set up in Cairnhold");
  t.location = { x: FLOOR.center.x + 100.5, y: g3.surfaceY(FLOOR.center.x + 100, FLOOR.center.z) + 1, z: FLOOR.center.z + 0.5 };
  system.tick(400);
  world.timeOfDay = 18000; system.tick(40 * 12); world.timeOfDay = 6000; system.tick(40 * 12);
  const f3mobs = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g3.isOnFloor(e.location));
  const kinds = new Set(f3mobs.map((e) => e.typeId));
  assert(f3mobs.length >= 4 && [...kinds].every((k) => ["ponce:highland_bull", "ponce:rock_lizard", "ponce:wind_sprite", "ponce:crag_hawk"].includes(k)), "only highland creatures spawn on Floor 3: " + [...kinds].join(", "));

  // ---- Thunderhoof ----
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 12.5 };
  system.tick(500);
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate", "the Crown of Stones has its Stair Gate");
  const call = new ItemStack("ponce:thunder_call");
  t.items[0] = call;
  t.location = { x: ARENA.x + 70, y: ARENA.y + 1, z: ARENA.z };
  fire("itemUse", { source: t, itemStack: call });
  assert(t.items[0] === call && t.msgs.some((m) => m.includes("Crown of Stones")), "outside the Crown the call does nothing and points the way");
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 10.5 };
  fire("itemUse", { source: t, itemStack: call });
  const boss = dim.entities.find((e) => e.isValid && e.typeId === "ponce:thunderhoof");
  assert(boss && t.items[0] === undefined, "the Thunder Call summons Thunderhoof in the Crown");

  // ---- Phase 1: the Archer ----
  const st = TH.thunderState.get(boss.id) ?? (system.tick(2), TH.thunderState.get(boss.id));
  assert(st.phase === 1 && boss.events.length === 0, "Thunderhoof opens the fight with his bow");
  t.location = { x: boss.location.x + 14, y: boss.location.y, z: boss.location.z };
  st.nextRain = system.currentTick + 10000; st.nextShot = 0;
  const arrowsBefore = dim.entities.filter((e) => e.typeId === "minecraft:arrow").length;
  system.tick(2);
  const shot = dim.entities.filter((e) => e.typeId === "minecraft:arrow").slice(arrowsBefore);
  assert(shot.length === 1 && shot[0].projectile.owner === boss && shot[0].projectile.shot.x > 0,
    "Aimed Shot: he looses an arrow at you (owned by him, flying your way)");
  system.tick(TH.TUNING.shotEvery + 4);
  assert(dim.entities.filter((e) => e.typeId === "minecraft:arrow").length >= arrowsBefore + 2, "...and keeps shooting every couple of seconds");

  // Arrow Rain: a marked circle, then damage inside it only
  st.nextShot = system.currentTick + 10000; st.nextRain = 0;
  t.health.currentValue = 20;
  let warned = false;
  system.tick(2);
  const rainAt = { ...st.attack?.center };
  for (let i = 0; i < TH.TUNING.rainWindup; i++) { system.tick(1); if ((t.actionBar ?? "").includes("circle")) warned = true; }
  assert(warned && t.health.currentValue <= 20 - TH.TUNING.rainDamage + 0.01, "Arrow Rain is telegraphed, and standing in the circle hurts");
  st.nextRain = 0; t.health.currentValue = 20;
  system.tick(2);
  t.location = { x: t.location.x, y: t.location.y, z: t.location.z + TH.TUNING.rainRadius + 3 }; // step out
  system.tick(TH.TUNING.rainWindup + 4);
  assert(rainAt.x !== undefined && t.health.currentValue === 20 && st.attack === undefined, "stepping out of the circle avoids the rain");

  // Kiting: get close and he gallops away
  st.nextShot = st.nextRain = system.currentTick + 10000; st.nextKite = 0;
  t.location = { x: boss.location.x + 3, y: boss.location.y, z: boss.location.z };
  boss.impulses.length = 0;
  system.tick(2);
  assert(boss.impulses.some((v) => v.x < 0), "get close and he gallops away from you");

  // ---- Half health: sword and shield ----
  boss.health.currentValue = 2600 * 0.49;
  system.tick(2);
  assert(st.phase === 2 && boss.events.includes("ponce:phase2") && t.msgs.some((m) => m.includes("Sword and Shield")),
    "at half health he switches to sword and shield");
  const arrowsP2 = dim.entities.filter((e) => e.typeId === "minecraft:arrow").length;
  st.nextShield = st.nextSweep = st.nextCharge = system.currentTick + 10000;
  system.tick(120);
  assert(dim.entities.filter((e) => e.typeId === "minecraft:arrow").length === arrowsP2, "no more arrows in phase 2");

  // Shield Stance: frontal hits are blocked, hits from behind land
  boss.view = { x: 1, y: 0, z: 0 }; // facing +x
  st.nextShield = 0; system.tick(2);
  assert(TH.shieldUp(boss), "Shield Stance: he raises his shield");
  t.location = { x: boss.location.x + 3, y: boss.location.y, z: boss.location.z }; // in front
  let hp0 = boss.health.currentValue;
  boss.applyDamage(20, { damagingEntity: t });
  const frontLoss = hp0 - boss.health.currentValue;
  t.location = { x: boss.location.x - 3, y: boss.location.y, z: boss.location.z }; // behind
  hp0 = boss.health.currentValue;
  boss.applyDamage(20, { damagingEntity: t });
  const backLoss = hp0 - boss.health.currentValue;
  assert(Math.abs(frontLoss - 4) < 0.01 && backLoss === 20, `shield blocks 80% from the front (${frontLoss}) but not from behind (${backLoss})`);
  system.tick(TH.TUNING.shieldTicks + 2);
  assert(!TH.shieldUp(boss), "the shield comes down after a few seconds");

  // Sword Sweep: in front gets hit, behind is safe
  st.nextShield = st.nextCharge = system.currentTick + 10000; st.nextSweep = 0;
  t.location = { x: boss.location.x + 3, y: boss.location.y, z: boss.location.z }; t.health.currentValue = 20;
  warned = false;
  for (let i = 0; i < TH.TUNING.sweepWindup + 4; i++) { system.tick(1); if ((t.actionBar ?? "").includes("blade")) warned = true; }
  assert(warned && t.health.currentValue <= 20 - TH.TUNING.sweepDamage + 0.01, "Sword Sweep is telegraphed and hits whoever is in front");
  st.nextSweep = 0; t.health.currentValue = 20;
  system.tick(2);
  t.location = { x: boss.location.x - 3, y: boss.location.y, z: boss.location.z };
  system.tick(TH.TUNING.sweepWindup + 4);
  assert(t.health.currentValue === 20, "standing behind him, the sweep misses");

  // Charge still in his kit
  st.nextSweep = st.nextShield = system.currentTick + 10000; st.nextCharge = 0;
  t.location = { x: boss.location.x + 10, y: boss.location.y, z: boss.location.z };
  system.tick(2);
  assert(st.attack?.kind === "charge" && (t.actionBar ?? "").includes("sideways"), "in phase 2 he also charges");
  system.tick(TH.TUNING.chargeWindup + TH.TUNING.chargeTicks + 4);
  st.nextCharge = system.currentTick + 10000;

  // Enrage and victory
  boss.health.currentValue = 2600 * 0.25; system.tick(4);
  assert(boss.events.includes("ponce:enrage"), "enraged at 25%");
  Q.accept(t, QUESTS_BY_ID.bull_run);
  td.level = 18; td.quests.done.sprite_storm = 1; td.quests.done.hawk_eyes = 1;
  Q.accept(t, QUESTS_BY_ID.king_of_the_hills);
  const col0 = td.col;
  fire("entityDie", { deadEntity: boss, damageSource: { cause: "entityAttack", damagingEntity: t } });
  boss.isValid = false;
  assert(td.highestFloor === 4 && td.col >= col0 + TH.TUNING.col, "Floor 3 cleared: +400 Col and the gate opens");
  assert(Q.questStatus(t, QUESTS_BY_ID.king_of_the_hills) === "ready", "\"King of the Hills\" is ready to turn in");
  const F4a = await import("../behavior_pack/scripts/floor4_gen.js");
  assert(floors.useStairGate(t, 3) === "travel" && Math.abs(t.teleportedTo.x - F4a.ARRIVAL.x) < 1, "the Crown's gate takes you up to Floor 4");

  // Rewards keep scaling with difficulty across all floors
  const avg = (diff, k) => { const qs = QUESTS.filter((x) => x.difficulty === diff && !x.repeatable); return qs.reduce((s2, x) => s2 + x.rewards[k], 0) / qs.length; };
  assert([2, 3, 4].every((n) => avg(n, "xp") > avg(n - 1, "xp")), "quest EXP still rises with difficulty");
}

// ================= Dev Tools =================
{
  const { DEV_ACTIONS } = await import("../behavior_pack/scripts/menu.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const run = (p, label) => DEV_ACTIONS.find(([l]) => l === label)[1](p, getDataFor(p));
  const dv = makePlayer("Tester"); world.players.push(dv);
  Object.assign(dv, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival" });
  const dd = getDataFor(dv); dd.starter = "ponce:wayfarers_sword";
  const col0 = dd.col;
  run(dv, "+1,000 Col"); run(dv, "+10,000 Col");
  assert(dd.col === col0 + 11000, "Dev Tools: +1,000 and +10,000 Col buttons");
  assert(floors.unlockedFloors(dv).length === 1, "a new player has only Floor 1");
  run(dv, "Unlock all floors");
  assert(floors.unlockedFloors(dv).length === floors.FLOORS.length && dd.highestFloor === floors.FLOORS.length,
    `Dev Tools: Unlock all floors opens travel to all ${floors.FLOORS.length} floors`);
  dd.highestFloor = 9; run(dv, "Unlock all floors");
  assert(dd.highestFloor === 9, "...and never lowers your progress");
  world.players.splice(world.players.indexOf(dv), 1);
}

// ================= The edge of the world =================
{
  const floors = await import("../behavior_pack/scripts/floors.js");
  for (const f of floors.FLOORS) {
    const g = f.gen, C = g.FLOOR.center;
    let edge = g.FLOOR.radius - 40;
    while (g.onIsland(C.x + edge, C.z)) edge++;
    const ep = makePlayer(`Edge${g.FLOOR.id}`); world.players.push(ep);
    Object.assign(ep, { dimension: dim, getGameMode: () => "Survival", isFlying: false });
    ep.location = { x: C.x + edge + 1.5, y: g.FLOOR.base + 2, z: C.z + 0.5 }; ep.teleportedTo = undefined;
    system.tick(3);
    const back = ep.teleportedTo;
    if (!back || !g.onIsland(Math.floor(back.x), Math.floor(back.z)) || back.x > C.x + edge) assert(false, `floor ${g.FLOOR.id}: stepping off the edge sets you back on the island`);
    ep.location = { x: C.x + edge - 3.5, y: g.FLOOR.base + 2, z: C.z + 0.5 }; ep.teleportedTo = undefined;
    system.tick(3);
    if (ep.teleportedTo) assert(false, `floor ${g.FLOOR.id}: walking near the edge leaves you alone`);
    ep.location = { x: C.x + edge + 1.5, y: g.FLOOR.base + 2, z: C.z + 0.5 }; ep.isFlying = true; ep.teleportedTo = undefined;
    system.tick(3);
    if (ep.teleportedTo) assert(false, `floor ${g.FLOOR.id}: flying players can leave the island`);
    world.players.splice(world.players.indexOf(ep), 1);
  }
  assert(true, "on every floor, stepping off the edge sets you back on solid ground (flying players roam free)");
}

// ================= World defaults =================
{
  const GR = await import("../behavior_pack/scripts/gamerules.js");
  assert(world.gameRules.keepInventory === true && world.getDynamicProperty("ponce:default_rules_v1") === true, "Keep Inventory is switched on in a new world");
  world.gameRules.keepInventory = false; // the player turns it off in the world settings
  assert(GR.applyDefaultRules() === false && world.gameRules.keepInventory === false, "...and stays off if the player turns it off later");
  world.gameRules.keepInventory = true;
}

// ================= Floor 4: the Frozen Peaks and Rimegrasp =================
{
  const g4 = await import("../behavior_pack/scripts/floor4_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const FG = await import("../behavior_pack/scripts/frostgiant.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID } = await import("../behavior_pack/scripts/quests_data.js");
  const { BEETLE_DAMAGE } = await import("../behavior_pack/scripts/mobs.js");
  const { FLOOR, ARENA, GATE, ARRIVAL, BRAZIERS } = g4;
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;
  dim.allLoaded = true;
  dim.factory = (id, loc) => {
    const e = makeEntity(id, id === "ponce:frost_giant" ? 3400 : 90); e.location = { ...loc }; e.remove = () => { e.isValid = false; }; return e;
  };

  // ---- Generator ----
  let total = 0, outside = 0, hmin = 1e9, hmax = -1e9, ice = 0, n = 0;
  for (let cx = g4.CHUNK_BOUNDS.min.x; cx <= g4.CHUNK_BOUNDS.max.x; cx++) for (let cz = g4.CHUNK_BOUNDS.min.z; cz <= g4.CHUNK_BOUNDS.max.z; cz++) {
    if (!g4.chunkHasIsland(cx, cz)) continue;
    for (const op of g4.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  for (let i = 0; i < 4000; i++) {
    const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 160;
    const x = Math.floor(FLOOR.center.x + Math.cos(a) * r), z = Math.floor(FLOOR.center.z + Math.sin(a) * r);
    if (!g4.onIsland(x, z)) continue;
    n++; if (g4.isIce(x, z)) ice++;
    const y = g4.surfaceY(x, z); hmin = Math.min(hmin, y); hmax = Math.max(hmax, y);
  }
  assert(total > 400000 && outside === 0, `frozen peaks generator: ${total} block ops, all inside their chunks`);
  assert(hmax - hmin >= 35, `snowy peaks: ${hmax - hmin} blocks from valley floor to summit`);
  assert(ice > 0 && ice / n < 0.15, `some frozen tarns (${(100 * ice / n).toFixed(1)}% of the land)`);
  let steepest = 0;
  for (let k = 0; k < 4; k++) {
    let prev;
    for (let d = 42; d < (k === 0 ? 150 : 210); d++) {
      const p = g4.trailPoint(k, d);
      if (!g4.onIsland(p.x, p.z)) break;
      const y = g4.surfaceY(p.x, p.z);
      if (prev !== undefined) steepest = Math.max(steepest, Math.abs(y - prev));
      prev = y;
    }
  }
  assert(steepest <= 3, `the trails follow the valleys (steepest step ${steepest})`);

  // ---- Town, quest givers, spawns ----
  const t = makePlayer("Mountaineer"); world.players.push(t);
  Object.assign(t, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival", isOnGround: true });
  fire("playerSpawn", { player: t, initialSpawn: true });
  const td = getDataFor(t); td.starter = "ponce:wayfarers_sword";
  system.tick(20);
  td.highestFloor = 3;
  assert(Q.questStatus(t, QUESTS_BY_ID.wolf_winter) === "locked", "Floor 4 quests are locked until you reach Floor 4");
  td.highestFloor = 4;
  assert(floors.unlockedFloors(t).length === 4 && Q.questStatus(t, QUESTS_BY_ID.wolf_winter) === "available", "after Thunderhoof: Floor 4 travel and quests unlock");
  t.location = { ...ARRIVAL };
  system.tick(500);
  assert(floors.isChunkBuilt(4, FLOOR.center.x >> 4, FLOOR.center.z >> 4), "Frosthollow gets built");
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g4.isOnFloor(e.location));
  assert(npcs.length === 4 && ["guide", "smith", "cook", "merchant"].every((k) => npcs.some((e) => e.typeId === `ponce:npc_${k}`)),
    "Brenna, Bram, Pip and Wren set up in Frosthollow");
  t.location = { x: FLOOR.center.x + 0.5, y: g4.surfaceY(FLOOR.center.x, FLOOR.center.z + 100) + 1, z: FLOOR.center.z + 100.5 };
  system.tick(400);
  world.timeOfDay = 18000; system.tick(40 * 12); world.timeOfDay = 6000; system.tick(40 * 12);
  const f4mobs = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g4.isOnFloor(e.location));
  const kinds = new Set(f4mobs.map((e) => e.typeId));
  assert(f4mobs.length >= 4 && [...kinds].every((k) => ["ponce:frost_wolf", "ponce:glacier_beetle", "ponce:rime_troll", "ponce:ice_wraith"].includes(k)),
    "only frozen-peak creatures spawn on Floor 4: " + [...kinds].join(", "));
  for (const e of f4mobs) e.isValid = false;

  // Glacier Beetle shell: heavy weapons crack it, blades skid off
  assert(BEETLE_DAMAGE.hammer > 1 && BEETLE_DAMAGE.default < 1, "Glacier Beetles take more from hammers, less from blades");

  // ---- The Frozen Cirque ----
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 12.5 };
  system.tick(500);
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate", "the Frozen Cirque has its Stair Gate");
  assert(BRAZIERS.length === 4 && BRAZIERS.every((b) => typeAt(b.x, b.y, b.z) === "minecraft:campfire"), "four lit braziers ring the Cirque");
  const sigil = new ItemStack("ponce:frost_sigil");
  t.items[0] = sigil;
  t.location = { x: ARENA.x + 70, y: ARENA.y + 1, z: ARENA.z };
  fire("itemUse", { source: t, itemStack: sigil });
  assert(t.items[0] === sigil && t.msgs.some((m) => m.includes("Frozen Cirque")), "outside the Cirque the sigil does nothing and points the way");
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 6.5 };
  fire("itemUse", { source: t, itemStack: sigil });
  const boss = dim.entities.find((e) => e.isValid && e.typeId === "ponce:frost_giant");
  assert(boss && t.items[0] === undefined, "the Frost Sigil summons Rimegrasp in the Cirque");
  system.tick(1);
  const st = FG.frostState.get(boss.id);
  const far = () => system.currentTick + 100000;
  st.nextIcicle = far(); st.nextBreath = far();

  // Chill builds away from the fires, freezes you at 5, and thaws by a brazier
  FG.chill.delete(t.id); t.health.currentValue = 20; delete t.effects.slowness;
  let sawChill = false;
  for (let i = 0; i < FG.TUNING.chillEvery * 3; i++) { system.tick(1); if ((t.actionBar ?? "").includes("Chill")) sawChill = true; }
  assert(FG.chill.get(t.id) === 3 && sawChill, "away from the braziers, Chill builds (3 stacks after 9 s) and shows on screen");
  system.tick(FG.TUNING.chillEvery * 2);
  assert(FG.chill.get(t.id) === FG.TUNING.frozenResetTo && t.effects.slowness?.amplifier === 4 && t.health.currentValue <= 20 - FG.TUNING.frozenDamage + 0.01,
    "at 5 stacks you freeze solid: heavy slowness and damage");
  const b0 = BRAZIERS[0];
  t.location = { x: b0.x + 1.5, y: ARENA.y + 1, z: b0.z + 0.5 };
  system.tick(FG.TUNING.thawEvery * 2 + 1);
  assert(FG.chill.get(t.id) === 0, "standing by a brazier thaws you out");
  system.tick(FG.TUNING.chillEvery * 2);
  assert(FG.chill.get(t.id) === 0, "...and no Chill builds while you're by the fire");
  td.foodBuff = { name: "Warming Broth", stats: { vit: 4 }, until: world.getAbsoluteTime() + 100000 };
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 6.5 };
  system.tick(FG.TUNING.chillEvery * 4);
  assert(FG.chill.get(t.id) === 2, "a Warming Broth halves how fast Chill builds");
  td.foodBuff = null; FG.chill.set(t.id, 0);
  const chillFree = () => FG.chill.set(t.id, 0);

  // Icicle Fall: marked circles, then damage; stepping out avoids it
  st.nextIcicle = 0; t.health.currentValue = 20;
  let warned = false;
  for (let i = 0; i < FG.TUNING.icicleWindup + 2; i++) { system.tick(1); chillFree(); if ((t.actionBar ?? "").includes("Icicles")) warned = true; }
  assert(warned && t.health.currentValue <= 20 - FG.TUNING.icicleDamage + 0.01, "Icicle Fall is telegraphed and hits whoever stays in the circle");
  st.nextIcicle = 0; t.health.currentValue = 20;
  const realRandom = Math.random; Math.random = () => 0.99; // keep the two random extra icicles away from where we step
  system.tick(1);
  Math.random = realRandom;
  const iciclesFrom = { ...t.location };
  t.location = { x: iciclesFrom.x + 5, y: iciclesFrom.y, z: iciclesFrom.z };
  for (let i = 0; i < FG.TUNING.icicleWindup + 2; i++) { system.tick(1); chillFree(); }
  assert(t.health.currentValue === 20, "stepping out of the marked circle avoids the icicles");
  st.nextIcicle = far();

  // Frost Breath: a frontal cone that also chills; safe behind him
  boss.view = { x: 1, y: 0, z: 0 };
  boss.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 0.5 };
  t.location = { x: boss.location.x + 4, y: boss.location.y, z: boss.location.z }; t.health.currentValue = 20;
  st.nextBreath = 0; warned = false; let posed = false;
  for (let i = 0; i < FG.TUNING.breathWindup + 2; i++) {
    system.tick(1); if (FG.chill.get(t.id) < 2) chillFree();
    if ((t.actionBar ?? "").includes("breath")) warned = true; if (boss.props["ponce:pose"] === 1) posed = true;
  }
  assert(warned && posed && t.health.currentValue <= 20 - FG.TUNING.breathDamage + 0.01 && FG.chill.get(t.id) >= FG.TUNING.breathChill,
    "Frost Breath: he rears back (visible pose), then the cone hits and chills you");
  assert(boss.props["ponce:pose"] === 0, "...and he lowers his arms afterwards");
  st.nextBreath = 0; t.health.currentValue = 20; chillFree();
  t.location = { x: boss.location.x - 4, y: boss.location.y, z: boss.location.z };
  for (let i = 0; i < FG.TUNING.breathWindup + 2; i++) { system.tick(1); chillFree(); }
  assert(t.health.currentValue === 20, "standing behind him, the breath misses");
  st.nextBreath = far();

  // Below half: wolves, then braziers start going out (and relight)
  boss.health.currentValue = 3400 * 0.49;
  system.tick(2); chillFree();
  const wolves = dim.entities.filter((e) => e.isValid && e.typeId === "ponce:frost_wolf" && e.tagList.includes("ponce_giant_wolf"));
  assert(wolves.length === 2 && t.msgs.some((m) => m.includes("The Pack Answers")), "below half health he calls two Frost Wolves");
  const lit = () => BRAZIERS.filter((b) => typeAt(b.x, b.y, b.z) === "minecraft:campfire").length;
  st.nextSnuff = 0; system.tick(2); chillFree();
  assert(lit() === 3, "he snuffs out a brazier");
  for (let i = 0; i < 3; i++) { st.nextSnuff = 0; system.tick(2); }
  assert(lit() === 1, "...but always leaves at least one burning");
  st.nextSnuff = far();
  for (let i = 0; i < FG.TUNING.relightTicks + 5; i++) { system.tick(1); chillFree(); }
  assert(lit() === 4, "snuffed braziers relight after 30 s");

  // Enrage and victory
  boss.health.currentValue = 3400 * 0.24; system.tick(2);
  assert(boss.events.includes("ponce:enrage"), "enraged below 25%");
  st.nextSnuff = 0; system.tick(2);
  assert(lit() === 3, "(a brazier is out when he falls)");
  td.level = 24; td.quests.done.troll_bridge = 1; td.quests.done.wraith_lights = 1;
  Q.accept(t, QUESTS_BY_ID.giants_end);
  const col0 = td.col;
  fire("entityDie", { deadEntity: boss, damageSource: { cause: "entityAttack", damagingEntity: t } });
  boss.isValid = false;
  assert(td.highestFloor === 5 && td.col >= col0 + FG.TUNING.col, "Floor 4 cleared: +550 Col and the gate opens");
  assert(lit() === 4 && dim.entities.filter((e) => e.isValid && e.tagList?.includes("ponce_giant_wolf")).length === 0 && FG.chill.size === 0,
    "after the fight the braziers relight, his wolves leave and the Chill lifts");
  assert(Q.questStatus(t, QUESTS_BY_ID.giants_end) === "ready", "\"The Giant's Winter\" is ready to turn in");
  const F5a = await import("../behavior_pack/scripts/floor5_gen.js");
  assert(floors.useStairGate(t, 4) === "travel" && Math.abs(t.teleportedTo.x - F5a.ARRIVAL.x) < 1, "the Cirque's gate takes you up to Floor 5");

  // Masterwork Tier III rewards
  const reward = Q.makeRewardWeapon({ kind: "masterwork_t3", infusions: ["ponce:frost_essence", "ponce:wolf_fang"] }, "sword");
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  assert(WEAPON_DEFS[reward.typeId]?.tier === 4 && reward.nameTag.includes("+2"), "Floor 4's Elite quest gives a Masterwork Tier III weapon with 2 infusions");
}

// ================= Floor 5: the Palace of a Hundred Yokai =================
{
  const g5 = await import("../behavior_pack/scripts/floor5_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const Y = await import("../behavior_pack/scripts/yokai.js");
  const A = await import("../behavior_pack/scripts/armor.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID } = await import("../behavior_pack/scripts/quests_data.js");
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { FLOOR, STORIES, SEALS, GATE, ARRIVAL, LANTERNS } = g5;
  const C = FLOOR.center;
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;
  const HP = { "ponce:kitsune": 1600, "ponce:kappa": 1800, "ponce:tengu": 1700, "ponce:oni": 4500, "ponce:kitsune_illusion": 1 };
  dim.allLoaded = true;
  dim.factory = (id, loc) => { const e = makeEntity(id, HP[id] ?? 90); e.location = { ...loc }; e.remove = () => { e.isValid = false; }; return e; };
  const alive = (type) => dim.entities.filter((e) => e.isValid && e.typeId === type);

  // ---- The palace ----
  let total = 0, outside = 0;
  for (let cx = g5.CHUNK_BOUNDS.min.x; cx <= g5.CHUNK_BOUNDS.max.x; cx++) for (let cz = g5.CHUNK_BOUNDS.min.z; cz <= g5.CHUNK_BOUNDS.max.z; cz++) {
    if (!g5.chunkHasIsland(cx, cz)) continue;
    for (const op of g5.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  assert(total > 400000 && outside === 0, `palace island generator: ${total} block ops, all inside their chunks`);
  assert(STORIES.length === 10 && STORIES.map((x) => x.role).join() === "hub,maze,maze,kitsune,maze,maze,kappa,maze,tengu,oni",
    "ten stories: the entrance hall, five maze stories, the three yokai halls and the Oni's throne room on top");
  assert(STORIES[9].y - STORIES[0].y >= 60 && STORIES.every((x, i) => i === 0 || x.R <= STORIES[i - 1].R), "a tall pagoda: each tier the same size or narrower than the one below");
  for (const st of STORIES.filter((x) => x.role === "maze")) {
    const mz = g5.mazeInfo(st.s);
    const walk = (dx, dz) => Math.abs(dx) <= st.R - 1 && Math.abs(dz) <= st.R - 1 && !g5.mazeWall(st.s, dx, dz);
    const [start, goal] = [mz.doors[1], mz.doors[0]];
    const q = [[start.x, start.z]], seen = new Set([`${start.x},${start.z}`]);
    let found = false;
    while (q.length && !found) {
      const [x, z] = q.shift();
      if (x === goal.x && z === goal.z) found = true;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${z + dz}`; if (!seen.has(k) && walk(x + dx, z + dz)) { seen.add(k); q.push([x + dx, z + dz]); } }
    }
    if (!found) assert(false, `story ${st.s + 1}: the maze connects the way in to the way up`);
  }
  assert(true, "every maze connects the stair you arrive by to the stair up");

  // ---- Arrive, build, the entrance hall ----
  const t = makePlayer("Climber5"); world.players.push(t);
  Object.assign(t, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival", isOnGround: true });
  fire("playerSpawn", { player: t, initialSpawn: true });
  const td = getDataFor(t); td.starter = "ponce:wayfarers_sword";
  system.tick(20);
  td.highestFloor = 4;
  assert(Q.questStatus(t, QUESTS_BY_ID.paper_and_flame) === "locked", "Floor 5 quests are locked until you reach Floor 5");
  td.highestFloor = 5;
  assert(floors.unlockedFloors(t).length === 5, "after the Frost Giant: Floor 5 travel unlocks");
  assert(ARRIVAL.z > C.z + 60 && Math.abs(ARRIVAL.y - (FLOOR.base + 2)) < 0.01, "you arrive in the courtyard below the palace stairs, not in a town");
  t.location = { x: C.x + 0.5, y: STORIES[0].y + 1, z: C.z + 0.5 };
  system.tick(2500);
  assert(floors.isChunkBuilt(5, C.x >> 4, C.z >> 4) && floors.isChunkBuilt(5, (C.x + 30) >> 4, (C.z + 30) >> 4), "the palace gets built");
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g5.isOnFloor(e.location));
  assert(npcs.length === 4 && ["shrine", "smith", "cook", "merchant"].every((k) => npcs.some((e) => e.typeId === `ponce:npc_${k}`)) && npcs.every((e) => g5.storyAt(e.location) === 0),
    "Sayo, Bram, Pip and Wren wait in the entrance hall");
  assert(typeAt(C.x, STORIES[0].y + 1, C.z + STORIES[0].R) === "minecraft:air" && typeAt(C.x + 3, STORIES[0].y + 1, C.z + STORIES[0].R) !== "minecraft:air", "the hall's great door opens onto the terrace");
  const up0 = g5.stairOf(0);
  const top = { x: C.x + up0.x, y: STORIES[0].y + 7, z: C.z + g5.stepZ(up0, 13) };
  assert(typeAt(top.x, top.y, top.z) === "minecraft:polished_andesite" && typeAt(top.x, top.y + 1, top.z) === "minecraft:air" && typeAt(top.x, top.y + 2, top.z) === "minecraft:air",
    "the stair's top step is flush with the next story's floor, with headroom");
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate", "the Stair Gate stands in the Oni's throne room");
  assert(typeAt(C.x + 6, STORIES[0].y + 1, C.z - 24) === "ponce:infusion_table", "an Infusion Table stands beside Sayo in the entrance hall");

  // ---- Yokai only on the maze stories ----
  const mazeSpot = (s) => { const mz = g5.mazeInfo(s); const [dx, dz] = mz.cells[Math.floor(mz.cells.length / 2)]; return { x: C.x + dx + 0.5, y: STORIES[s].y + 1, z: C.z + dz + 0.5 }; };
  for (const e of dim.entities) if (e.families?.includes("ponce_mob")) e.isValid = false;
  t.location = mazeSpot(1);
  system.tick(40 * 10);
  const inside = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g5.isOnFloor(e.location));
  assert(inside.length >= 3 && inside.every((e) => ["ponce:kasa_obake", "ponce:chochin_obake", "ponce:kamaitachi"].includes(e.typeId) && g5.storyAt(e.location) === 1),
    "yokai spawn in the maze, on your story: " + [...new Set(inside.map((e) => e.typeId))].join(", "));
  for (const e of inside) e.isValid = false;
  for (const s2 of [0, 3, 9]) {
    t.location = { x: C.x + 4.5, y: STORIES[s2].y + 1, z: C.z + 8.5 };
    system.tick(40 * 6);
  }
  assert(!dim.entities.some((e) => e.isValid && e.families?.includes("ponce_mob") && !e.typeId.startsWith("ponce:npc_") && g5.isOnFloor(e.location)),
    "nothing spawns in the entrance hall, the yokai halls or the throne room");
  const stray = dim.spawnEntity("ponce:kamaitachi", { x: C.x + 6.5, y: STORIES[3].y + 1, z: C.z + 6.5 });
  system.tick(41);
  assert(!stray.isValid, "a yokai that wanders into a boss hall is driven out");

  // ---- Kasumi the Kitsune ----
  const stand = (seal) => { t.location = { x: seal.x + 0.5, y: seal.y, z: seal.z + 0.5 }; system.tick(6); };
  const standAfterCooldown = (seal) => { t.location = { x: C.x + 8.5, y: STORIES[0].y + 1, z: C.z + 8.5 }; system.tick(Y.TUNING.sealCooldown + 2); stand(seal); };
  td.level = 30;
  const kSeal = SEALS.find((x) => x.boss === "ponce:kitsune");
  stand(kSeal);
  const kit = alive("ponce:kitsune")[0];
  assert(kit && t.msgs.some((m) => m.includes("TITLE §cKasumi")), "stepping onto the fox seal calls Kasumi the Kitsune");
  stand(kSeal);
  assert(alive("ponce:kitsune").length === 1, "only one Kasumi at a time");
  let st = Y.yokaiFights.get(kit.id) ?? (system.tick(1), Y.yokaiFights.get(kit.id));
  const far = () => system.currentTick + 100000;
  Object.assign(st.n, { blink: far() }); st.n.foxfire = 0;
  t.location = { x: C.x + 8.5, y: STORIES[3].y + 1, z: C.z + 8.5 }; t.health.currentValue = 20;
  system.tick(2);
  system.tick(Y.TUNING.foxfireWindup + 2);
  assert(t.health.currentValue <= 20 - Y.TUNING.foxfireDamage + 0.01 && t.onFire, "foxfire marked under you bursts and sets you alight");
  st.n.foxfire = 0; t.health.currentValue = 20; system.tick(2);
  t.location = { x: C.x - 8.5, y: STORIES[3].y + 1, z: C.z - 8.5 };
  system.tick(Y.TUNING.foxfireWindup + 2);
  assert(t.health.currentValue === 20, "moving out of the foxfire avoids it");
  st.n.foxfire = far();
  kit.health.currentValue = 1600 * 0.65; system.tick(2);
  const ills = alive("ponce:kitsune_illusion");
  assert(ills.length === 2 && t.msgs.some((m) => m.includes("illusions")), "at 70% she splits into two foxfire illusions");
  t.location = { ...ills[0].location }; t.health.currentValue = 20;
  ills[0].applyDamage(5, { damagingEntity: t });
  assert(!ills[0].isValid && t.health.currentValue <= 20 - Y.TUNING.illusionBurst + 0.01, "striking an illusion makes it burst into foxfire");
  const col0 = td.col;
  Q.accept(t, QUESTS_BY_ID.fox_spirit);
  t.location = { x: C.x + 0.5, y: STORIES[3].y + 1, z: C.z + 2.5 };
  fire("entityDie", { deadEntity: kit, damageSource: { cause: "entityAttack", damagingEntity: t } }); kit.isValid = false;
  const has = (id) => t.items.some((i) => i?.typeId === id);
  assert(has("ponce:kitsune_mask") && td.yokai.kitsune === 1 && td.col >= col0 + 300, "Kasumi's first defeat gives the Kitsune Mask (and Col)");
  assert(Y.TUNING.soulChance === 0.15, "the three yokai drop a Yokai Soul 15% of the time");
  assert(!alive("ponce:kitsune_illusion").length, "her illusions fade with her");
  assert(Q.questStatus(t, QUESTS_BY_ID.fox_spirit) === "ready", "\"The Fox's Game\" is ready to turn in");
  // Creative players count too (wins in creative mode are recorded)
  const cr = makePlayer("Builder"); world.players.push(cr);
  Object.assign(cr, { dimension: dim, location: { x: C.x + 3.5, y: STORIES[3].y + 1, z: C.z + 3.5 }, getGameMode: () => "Creative" });
  const crd = getDataFor(cr); crd.starter = "ponce:wayfarers_sword";
  const kit2 = dim.spawnEntity("ponce:kitsune", { x: C.x + 0.5, y: STORIES[3].y + 1, z: C.z + 0.5 });
  fire("entityDie", { deadEntity: kit2, damageSource: { cause: "entityAttack", damagingEntity: cr } }); kit2.isValid = false;
  assert(crd.yokai?.kitsune === 1 && cr.items.some((i) => i?.typeId === "ponce:kitsune_mask"), "a yokai defeated in creative mode still counts (and gives its piece)");
  const { DEV_ACTIONS } = await import("../behavior_pack/scripts/menu.js");
  DEV_ACTIONS.find(([l]) => l.startsWith("Mark the three yokai"))[1](cr, crd);
  assert(["kitsune", "kappa", "tengu"].every((k) => crd.yokai[k] >= 1), "Dev Tools can mark the three yokai defeated");
  world.players.splice(world.players.indexOf(cr), 1);

  // ---- The Oni waits for all three ----
  const oSeal = SEALS.find((x) => x.boss === "ponce:oni");
  system.tick(Y.TUNING.sealCooldown + 2);
  stand(oSeal);
  assert(!alive("ponce:oni").length && t.msgs.some((m) => m.includes("Still to face") && m.includes("Mizuchi") && m.includes("Hayate")), "the Oni's seal stays dark until all three yokai are defeated");

  // ---- Mizuchi the Kappa ----
  const pSeal = SEALS.find((x) => x.boss === "ponce:kappa");
  standAfterCooldown(pSeal);
  const kap = alive("ponce:kappa")[0];
  st = Y.yokaiFights.get(kap.id) ?? (system.tick(1), Y.yokaiFights.get(kap.id));
  Object.assign(st.n, { spin: far(), grab: far() });
  kap.location = { x: C.x + 0.5, y: STORIES[6].y + 1, z: C.z + 0.5 }; kap.view = { x: 0, y: 0, z: 1 };
  let h0 = kap.health.currentValue;
  kap.applyDamage(100, { damagingEntity: t });
  assert(Math.abs(h0 - kap.health.currentValue - 20) < 0.01 && kap.getProperty("ponce:dish") === undefined || st.dish === 1, "with water in his dish, he shrugs off 80% of a blow");
  t.location = { x: C.x + 0.5, y: STORIES[6].y + 1, z: C.z + 4.5 };
  t.isSneaking = true; system.tick(Y.TUNING.bowTicks + 4); t.isSneaking = false;
  assert(kap.props["ponce:pose"] === 1, "crouch in front of him and the kappa bows back");
  system.tick(32);
  assert(st.dish === 0 && kap.props["ponce:dish"] === 0, "...spilling the water from his dish");
  h0 = kap.health.currentValue;
  kap.applyDamage(100, { damagingEntity: t });
  assert(Math.abs(h0 - kap.health.currentValue - 100) < 0.01, "with his dish empty, blows land in full");
  system.tick(Y.TUNING.openTicks + 2);
  assert(st.dish === 1, "he refills it after a few seconds");
  st.n.spin = 0; t.health.currentValue = 20;
  t.location = { x: C.x + 0.5, y: STORIES[6].y + 1, z: C.z + 2.5 };
  system.tick(Y.TUNING.spinWindup + 4);
  assert(t.health.currentValue <= 20 - Y.TUNING.spinDamage + 0.01, "his shell spin batters anyone it reaches");
  const realRandom5 = Math.random; Math.random = () => 0.1; // a lucky kill: the soul drops
  fire("entityDie", { deadEntity: kap, damageSource: { cause: "entityAttack", damagingEntity: t } }); kap.isValid = false;
  Math.random = realRandom5;
  assert(has("ponce:yokai_soul") && t.msgs.some((m) => m.includes("Yokai Soul")), "a Yokai Soul lingers where Mizuchi fell");
  assert(has("ponce:kappa_cuirass") && td.yokai.kappa === 1, "Mizuchi's first defeat gives the Kappa Shell Cuirass");

  // ---- Hayate the Tengu ----
  const tSeal = SEALS.find((x) => x.boss === "ponce:tengu");
  standAfterCooldown(tSeal);
  const ten = alive("ponce:tengu")[0];
  st = Y.yokaiFights.get(ten.id) ?? (system.tick(1), Y.yokaiFights.get(ten.id));
  Object.assign(st.n, { dive: far(), volley: far(), gust: 0 });
  ten.location = { x: C.x + 0.5, y: STORIES[8].y + 1, z: C.z + 0.5 }; ten.view = { x: 0, y: 0, z: 1 };
  t.location = { x: C.x + 0.5, y: STORIES[8].y + 1, z: C.z + 5.5 }; t.health.currentValue = 20; t.impulses = []; t.knocked = false;
  system.tick(Y.TUNING.gustWindup + 3);
  assert(t.health.currentValue <= 20 - Y.TUNING.gustDamage + 0.01 && (t.knocked || t.impulses.some((v) => v.z > 1)), "his fan's gust hurls back anyone in front of him");
  st.n.gust = far(); st.n.dive = 0; t.health.currentValue = 20;
  system.tick(2);
  const diveAt = { ...t.location };
  t.location = { x: diveAt.x + 6, y: diveAt.y, z: diveAt.z };
  system.tick(Y.TUNING.diveWindup + 2);
  assert(t.health.currentValue === 20 && Math.abs(ten.location.x - diveAt.x) < 0.01 && ten.props["ponce:pose"] === 3, "dodge the marked dive and he slams into the floor, stunned");
  h0 = ten.health.currentValue;
  ten.applyDamage(50, { damagingEntity: t });
  assert(Math.abs(h0 - ten.health.currentValue - 100) < 0.01, "a grounded tengu takes double damage");
  system.tick(Y.TUNING.groundedTicks + 2);
  h0 = ten.health.currentValue; ten.applyDamage(50, { damagingEntity: t });
  assert(Math.abs(h0 - ten.health.currentValue - 50) < 0.01, "back in the air, normal damage again");
  fire("entityDie", { deadEntity: ten, damageSource: { cause: "entityAttack", damagingEntity: t } }); ten.isValid = false;
  assert(has("ponce:tengu_hakama") && td.yokai.tengu === 1 && t.msgs.some((m) => m.includes("Oni's seal")), "Hayate's defeat gives the Tengu Hakama, and the Oni's seal will answer now");

  // ---- Akagane the Oni ----
  standAfterCooldown(oSeal);
  const oni = alive("ponce:oni")[0];
  assert(oni, "with all three yokai defeated, stepping on the seal calls Akagane the Oni");
  st = Y.yokaiFights.get(oni.id) ?? (system.tick(1), Y.yokaiFights.get(oni.id));
  Object.assign(st.n, { charge: far(), roar: far(), slam: 0 });
  oni.location = { x: C.x + 0.5, y: STORIES[9].y + 1, z: C.z + 0.5 }; oni.view = { x: 0, y: 0, z: 1 };
  t.location = { x: C.x + 0.5, y: STORIES[9].y + 1, z: C.z + 4.5 }; t.health.currentValue = 20;
  let warned = false;
  for (let i = 0; i < Y.TUNING.slamWindup + 3; i++) { system.tick(1); if ((t.actionBar ?? "").includes("kanabo")) warned = true; }
  assert(warned && t.health.currentValue <= 20 - Y.TUNING.slamDamage + 0.01, "the kanabo slam is telegraphed and crushes whoever is in front");
  st.n.slam = far(); t.health.currentValue = 20;
  oni.health.currentValue = 4500 * 0.45; system.tick(2);
  assert(st.fireOn && t.msgs.some((m) => m.includes("TITLE §6Lantern Fire")), "below half health he sets the lanterns ablaze");
  st.n.fire = 0; system.tick(2);
  const L0 = LANTERNS[0];
  t.location = { x: L0.x + 0.5 + 5, y: STORIES[9].y + 1, z: L0.z + 0.5 }; t.isOnGround = false;
  system.tick(14);
  assert(t.health.currentValue === 20, "jumping as the ring of fire passes avoids it");
  t.isOnGround = true; st.rings = []; st.n.fire = far();
  st.rings.push({ x: L0.x + 0.5, z: L0.z + 0.5, y: STORIES[9].y + 1, r: 0, hit: new Set() });
  system.tick(14);
  assert(t.health.currentValue <= 20 - Y.TUNING.ringDamage + 0.01, "standing on the ground as it passes burns");
  oni.health.currentValue = 4500 * 0.2; system.tick(2);
  assert(oni.events.includes("ponce:enrage"), "enraged below 25%");
  Q.accept(t, QUESTS_BY_ID.oni_warlord);
  const col1 = td.col;
  t.location = { x: C.x + 0.5, y: STORIES[9].y + 1, z: C.z + 4.5 };
  fire("entityDie", { deadEntity: oni, damageSource: { cause: "entityAttack", damagingEntity: t } }); oni.isValid = false;
  assert(td.highestFloor === 6 && td.col >= col1 + 700 && has("ponce:oni_greaves") && td.yokai.oni === 1, "the Oni's defeat clears Floor 5 and gives the Oni-Iron Greaves, the last piece");
  const gateRes = floors.useStairGate(t, 5);
  assert(gateRes === "travel" && Math.abs((t.teleportedTo ?? t.location).z - -20000) < 40 && td.highestFloor === 7, "the throne room's gate leads up to Floor 6, Hearthvale, whose own gate opens on arrival");

  // ---- The Yokai Regalia ----
  t.armor = {};
  t.armor.Head = new ItemStack("ponce:kitsune_mask"); t.armor.Chest = new ItemStack("ponce:kappa_cuirass");
  delete t.effects.speed; delete t.effects.resistance;
  system.tick(21);
  assert(A.regaliaCount(t) === 2 && t.effects.speed && !t.effects.resistance && A.armorDamageBonus(t) === 1, "two pieces: Speed I");
  t.armor.Legs = new ItemStack("ponce:tengu_hakama"); t.armor.Feet = new ItemStack("ponce:oni_greaves");
  system.tick(21);
  assert(A.regaliaCount(t) === 4 && t.effects.resistance && Math.abs(A.armorDamageBonus(t) - 1.1) < 1e-9, "the full set: Resistance I and +10% damage");
  const foe = dim.spawnEntity("ponce:tanuki", { x: t.location.x + 2, y: t.location.y, z: t.location.z });
  t.health.currentValue = 5;
  t.applyDamage(1, { damagingEntity: foe });
  assert(t.health.currentValue >= 4 + A.SET.wardHeal - 0.01 && foe.damageTaken >= A.SET.wardDamage && t.msgs.some((m) => m.includes("Spirit Ward")), "the Spirit Ward bursts when you're badly hurt: heals you and hurls back nearby foes");
  const hp = t.health.currentValue; t.health.currentValue = 4; t.applyDamage(1, { damagingEntity: foe });
  assert(t.health.currentValue <= 3.01, "...once a minute");
  t.armor = {}; foe.isValid = false;

  // ---- The lesser yokai's bites ----
  t.health.currentValue = 20; t.onFire = 0;
  const lantern = dim.spawnEntity("ponce:chochin_obake", { ...t.location });
  t.applyDamage(1, { damagingEntity: lantern });
  assert(t.onFire > 0, "a lantern ghost's touch sets you alight");
  const weasel = dim.spawnEntity("ponce:kamaitachi", { ...t.location });
  t.health.currentValue = 20; t.applyDamage(1, { damagingEntity: weasel });
  system.tick(70);
  assert(t.health.currentValue <= 20 - 1 - 3 * 2 + 0.01, "a kamaitachi's cut keeps bleeding");
  const tan = dim.spawnEntity("ponce:tanuki", { x: t.location.x + 1, y: t.location.y, z: t.location.z }); t.impulses = []; t.knocked = false;
  t.applyDamage(1, { damagingEntity: tan });
  assert(t.knocked || t.impulses.some((v) => v.x < 0), "a tanuki's belly-bump sends you flying");
  for (const e of [lantern, weasel, tan]) e.isValid = false;

  // ---- Tier IV and the new ore ----
  const t4 = Object.entries(WEAPON_DEFS).filter(([, d]) => d.tier === 5);
  assert(t4.length === 8 && t4.every(([, d]) => d.forge.smithing === 22 && d.forge.slots === 3 && d.req.level === 28 && d.forge.materials.some((m) => m.item === "ponce:tamahagane_ingot")),
    "8 Tier IV weapons: Tamahagane, Smithing 22, 3 infusion slots, Lv 28");
  const t3 = Object.fromEntries(Object.values(WEAPON_DEFS).filter((d) => d.tier === 4).map((d) => [d.type, d.damage]));
  assert(t4.every(([, d]) => d.damage > t3[d.type]), "every Tier IV weapon outhits its Tier III");
  const { ORES } = await import("../behavior_pack/scripts/jobs_data.js");
  assert(ORES["ponce:tamahagane_node"]?.level === 20 && ORES["ponce:tamahagane_node"]?.pickaxe === "diamond", "Tamahagane needs Mining 20 and a diamond pickaxe");
}

// ================= Tier III: Stormsteel =================
{
  const { WEAPON_DEFS } = await import("../behavior_pack/scripts/weapon_data.js");
  const { ORES } = await import("../behavior_pack/scripts/jobs_data.js");
  const g3 = await import("../behavior_pack/scripts/floor3_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const { ORDER, sessions } = await import("../behavior_pack/scripts/forging.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID } = await import("../behavior_pack/scripts/quests_data.js");
  const fs = await import("node:fs");
  const flush = () => new Promise((r) => setTimeout(r, 5));
  const fireBefore = (n, e) => { world.beforeEvents[n].h.forEach((f) => f(e)); return e; };

  // Ore
  const ore = ORES["ponce:stormsteel_node"];
  assert(ore && ore.level === 16 && ore.pickaxe === "iron" && ore.regen === 150, "Stormsteel: Mining 16, iron pickaxe or better, regrows in 150s");
  assert(!fs.existsSync(new URL("../behavior_pack/features/stormsteel_node_feature.json", import.meta.url)), "Stormsteel doesn't generate in the overworld (Floor 3 only)");
  const quarryOps = [];
  for (let cx = (g3.QUARRY.x - 12) >> 4; cx <= (g3.QUARRY.x + 12) >> 4; cx++)
    for (let cz = (g3.QUARRY.z - 12) >> 4; cz <= (g3.QUARRY.z + 12) >> 4; cz++) quarryOps.push(...g3.chunkOps(cx, cz));
  assert(quarryOps.filter((o) => o[1] === "stormsteel_node").length >= 8, "the Stormsteel Quarry holds a cluster of nodes");
  let outcropOre = 0;
  for (let cx = g3.CHUNK_BOUNDS.min.x; cx <= g3.CHUNK_BOUNDS.max.x; cx += 2) for (let cz = g3.CHUNK_BOUNDS.min.z; cz <= g3.CHUNK_BOUNDS.max.z; cz += 2) {
    if (!g3.chunkHasIsland(cx, cz)) continue;
    outcropOre += g3.chunkOps(cx, cz).filter((o) => o[1] === "stormsteel_node" && Math.hypot(o[2] - g3.QUARRY.x, o[4] - g3.QUARRY.z) > 15).length;
  }
  assert(outcropOre > 5, `more Stormsteel turns up in outcrops across the hills (${outcropOre} in a sample)`);

  // Weapons
  const t3 = Object.entries(WEAPON_DEFS).filter(([, w]) => w.tier === 4);
  const t2 = (type) => Object.values(WEAPON_DEFS).find((w) => w.tier === 2 && w.type === type);
  const relic = (type) => Object.values(WEAPON_DEFS).find((w) => w.relic === "quest" && w.type === type);
  assert(t3.length === 8 && t3.every(([, w]) => w.durability === 1000 && w.req.level === 18 && w.forge.smithing === 15 && w.forge.slots === 2), "8 Tier III weapons: Lv 18, Smithing 15, 1000 durability, 2 infusion slots");
  assert(t3.every(([, w]) => w.damage > t2(w.type).damage + 2 && w.damage < relic(w.type).damage), "Tier III damage sits between Tier II and the Relics");
  assert(t3.every(([, w]) => w.forge.materials[0].item === "ponce:stormsteel_ingot" && w.forge.materials.some((m) => m.item === "ponce:glimmer_silver_ingot")), "forged from Stormsteel + Glimmer Silver (+ Floor 3 drops)");
  assert(ORDER.filter(([id]) => WEAPON_DEFS[id].tier === 4).length === 8, "Tier III weapons appear in the forge");

  // Forge one
  const s = makePlayer("Stormsmith"); world.players.push(s);
  Object.assign(s, { dimension: dim, location: { x: 1300.5, y: 64, z: 0.5 }, isSneaking: false, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: s, initialSpawn: true });
  const sd = getDataFor(s); sd.starter = "ponce:wayfarers_sword"; sd.jobs.smithing.level = 20;
  const forge = dim.setBlock({ x: 1300, y: 64, z: 1 }, "ponce:smithing_forge");
  for (const m of WEAPON_DEFS["ponce:stormsteel_longsword"].forge.materials) s.items[s.items.indexOf(undefined)] = new ItemStack(m.item, m.count);
  globalThis.nextFormResponse = [{ canceled: false, selection: 0 }, { canceled: false, selection: ORDER.findIndex(([id]) => id === "ponce:stormsteel_longsword") }, { canceled: false, selection: 0 }];
  fireBefore("playerInteractWithBlock", { block: forge, player: s, isFirstEvent: true, cancel: false });
  system.tick(1); await flush();
  s.setHeld(new ItemStack("ponce:smith_hammer"));
  forgeIt(s);
  const sword = s.items.find((i) => i?.typeId === "ponce:stormsteel_longsword");
  assert(sword?.getDynamicProperty("ponce:quality") === "masterwork" && sword.lore.some((l) => l.includes("Tier III")), "a Stormsteel Longsword can be forged (tooltip says Tier III)");

  // Quest and map
  assert(Q.questStatus(s, QUESTS_BY_ID.storm_forged) === "locked", "Bram's Storm-Forged quest needs Floor 3");
  sd.highestFloor = 3; sd.quests.done.fine_work = 1;
  assert(Q.questStatus(s, QUESTS_BY_ID.storm_forged) === "available", "it opens on Floor 3");
  s.location = { x: g3.FLOOR.center.x + 0.5, y: g3.surfaceY(g3.FLOOR.center.x, g3.FLOOR.center.z) + 1, z: g3.FLOOR.center.z + 0.5 };
  assert(/Stormsteel Quarry.*blocks south-east/.test(floors.mapText(s)), "the map points to the Stormsteel Quarry");
}

// ---------- Floor 6: Hearthvale, the intermission floor ----------
{
  dim.blocks.clear(); // earlier floors' blocks aren't needed any more (the mock world keeps every block in one Map)
  const floors = await import("../behavior_pack/scripts/floors.js");
  const g6 = await import("../behavior_pack/scripts/floor6_gen.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS, QUESTS_BY_ID, NPCS } = await import("../behavior_pack/scripts/quests_data.js");
  const { COAL_CHANCE } = await import("../behavior_pack/scripts/mining.js");

  // Coal from ore
  const m = makePlayer("Coalminer"); world.players.push(m);
  Object.assign(m, { dimension: dim, location: { x: 3000.5, y: 11, z: 0.5 }, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: m, initialSpawn: true });
  getDataFor(m).starter = "ponce:wayfarers_sword";
  const realRandom = Math.random;
  const mineOnce = (r, x) => {
    const node = dim.setBlock({ x, y: 10, z: 0 }, "ponce:ember_copper_node");
    const before = dim.drops.length;
    Math.random = () => r;
    try { fire("playerBreakBlock", { block: node, brokenBlockPermutation: { type: { id: "ponce:ember_copper_node" } }, player: m, dimension: dim }); }
    finally { Math.random = realRandom; }
    return dim.drops.slice(before).map((d) => d.stack.typeId);
  };
  assert(COAL_CHANCE === 0.25, "every ore node mined has a 25% chance to turn up coal");
  assert(mineOnce(0.2, 3000).includes("minecraft:coal"), "a lucky swing drops a lump of coal alongside the ore");
  const unlucky = mineOnce(0.9, 3002);
  assert(!unlucky.includes("minecraft:coal") && unlucky.includes("ponce:raw_ember_copper"), "otherwise just the ore");

  // The floor itself
  const f6 = floors.floorById(6);
  assert(f6?.gen === g6 && g6.FLOOR.intermission && g6.FLOOR.peaceful && g6.FLOOR.radius > 300, "Floor 6 is Hearthvale: a larger, peaceful intermission floor");
  const opsNear = (x, z, r) => {
    const out = [];
    for (let cx = (x - r) >> 4; cx <= (x + r) >> 4; cx++) for (let cz = (z - r) >> 4; cz <= (z + r) >> 4; cz++)
      out.push(...g6.chunkOps(cx, cz).filter((o) => Math.abs(o[2] - x) <= r && Math.abs((o[0] === "f" ? o[5] : o[4]) - z) <= r));
    return out;
  };
  assert(g6.HOMES.length === 12, "12 cottages to choose from");
  const furnished = g6.HOMES.every((h) => {
    const keys = opsNear(Math.floor(h.inside.x), Math.floor(h.inside.z), 4).map((o) => o[1]);
    return keys.some((k) => k.startsWith("bed_head")) && keys.some((k) => k.startsWith("bed_foot")) && keys.filter((k) => k === "chest").length >= 2 &&
      ["crafting_table", "furnace", "barrel", "lantern"].every((k) => keys.includes(k));
  });
  assert(furnished, "every cottage has a bed, two chests, a crafting table, a furnace, a barrel and a lantern");
  const C = g6.FLOOR.center;
  const town = opsNear(C.x, C.z, 44).map((o) => o[1]);
  assert(town.filter((k) => k === "forge").length === 4 && town.includes("anvil") && town.includes("infusion_table"), "the Great Forge has four forges, anvils and an Infusion Table");
  assert(town.filter((k) => k === "pot").length === 4, "the Hearth & Kettle has four cooking pots");
  const mine = opsNear(g6.MINE_INFO.x, g6.MINE_INFO.z, g6.MINE_INFO.r + 1).map((o) => o[1]);
  const ores = ["ember_copper_node", "ironheart_node", "glimmer_silver_node", "stormsteel_node", "tamahagane_node"];
  assert(ores.every((o) => mine.filter((k) => k === o).length >= 15), `the Deep Mine holds every ore (${ores.map((o) => mine.filter((k) => k === o).length).join("/")})`);
  let crops = 0, farmland = 0;
  for (let cx = (C.x - 200) >> 4; cx <= (C.x + 200) >> 4; cx += 3) for (let cz = (C.z + 100) >> 4; cz <= (C.z + 260) >> 4; cz += 3)
    for (const o of g6.chunkOps(cx, cz)) { if (/^(wheat|carrots|potatoes|beetroot)_\d$/.test(o[1])) crops++; if (o[1] === "farmland") farmland++; }
  assert(crops > 300 && crops === farmland, `walled fields of crops, each on farmland (${crops} in a sample)`);
  assert(floors.blockFor("bed_head_n")?.states?.head_piece_bit === true && floors.blockFor("wheat_7")?.states?.growth === 7, "beds and crops are placed with their block states");
  assert(Object.keys(g6.NPC_SPOTS).every((id) => NPCS[id]), "every Hearthvale NPC has dialogue");

  // Arriving opens the gate; no creatures
  const h = makePlayer("Homesteader"); world.players.push(h);
  Object.assign(h, { dimension: dim, location: { x: 0, y: 64, z: 0 }, getGameMode: () => "Survival", isFlying: false });
  fire("playerSpawn", { player: h, initialSpawn: true });
  const hd = getDataFor(h); hd.starter = "ponce:wayfarers_sword"; hd.highestFloor = 6;
  floors.travelToFloor(h, 6);
  assert(hd.highestFloor === 7, "arriving at Hearthvale opens its Stair Gate (no guardian)");
  h.location = { ...g6.ARRIVAL };
  const mobs0 = dim.entities.filter((e) => e.isValid && !e.typeId.startsWith("ponce:npc") && Math.hypot(e.location.x - C.x, e.location.z - C.z) < 400).length;
  system.tick(200);
  const mobs1 = dim.entities.filter((e) => e.isValid && !e.typeId.startsWith("ponce:npc") && Math.hypot(e.location.x - C.x, e.location.z - C.z) < 400).length;
  assert(mobs1 === mobs0, "no creatures spawn on Hearthvale");
  assert(/Steward/.test(floors.mapText(h)), "the map tells you where to get a home");

  // Homes
  const h2 = makePlayer("Neighbour"); world.players.push(h2);
  assert(floors.claimHome(h, 3) && floors.homeOf(h)?.id === 3 && h.spawnPoint, "claiming a cottage makes it your home and respawn point");
  assert(!floors.claimHome(h2, 3), "someone else's cottage can't be claimed");
  assert(floors.claimHome(h, 5) && floors.claimHome(h2, 3), "moving to another cottage frees the old one");
  assert(floors.travelHome(h) && Math.hypot(h.teleportedTo.x - g6.HOMES[4].inside.x, h.teleportedTo.z - g6.HOMES[4].inside.z) < 1, "Go home takes you to your cottage");
  assert(/Your home/.test(floors.mapText(h)), "the map points to your home");

  // Quests: mining and forging only
  const f6Quests = QUESTS.filter((q) => q.requires?.floor === 6);
  assert(f6Quests.length >= 12 && f6Quests.every((q) => q.objectives.every((o) => ["mine", "forge", "collect", "job"].includes(o.type))), `${f6Quests.length} Hearthvale quests, all mining and forging`);
  hd.quests.done.warm_the_anvil = 1; hd.quests.done.iron_wall = 1;
  Q.accept(h, QUESTS_BY_ID.silver_mail);
  Q.notify(h, "forge", { quality: "fine", kind: "weapon", metal: "ponce:glimmer_silver_ingot" });
  Q.notify(h, "forge", { quality: "standard", kind: "armor", metal: "ponce:glimmer_silver_ingot" });
  Q.notify(h, "forge", { quality: "fine", kind: "armor", metal: "ponce:ironheart_ingot" });
  assert((hd.quests.active.silver_mail.p?.[0] ?? 0) === 0, "forge quests only count the right kind, metal and quality");
  Q.notify(h, "forge", { quality: "masterwork", kind: "armor", metal: "ponce:glimmer_silver_ingot" });
  assert(hd.quests.active.silver_mail.p[0] === 1, "a Masterwork silver armor piece counts toward Silver Mail");
  Q.accept(h, QUESTS_BY_ID.forge_orders);
  Q.notify(h, "forge", "standard");
  assert(hd.quests.active.forge_orders.p[0] === 1, "older forge events (just a quality) still count");
}

// ================= Floor 7: the Canyon Badlands and Venomaw =================
{
  const g7 = await import("../behavior_pack/scripts/floor7_gen.js");
  const g6 = await import("../behavior_pack/scripts/floor6_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const SC = await import("../behavior_pack/scripts/scorpion.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID } = await import("../behavior_pack/scripts/quests_data.js");
  const { TORTOISE_DAMAGE } = await import("../behavior_pack/scripts/mobs.js");
  const { FLOOR, ARENA, GATE, ARRIVAL, OASES } = g7;
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;
  const HP = 4800;
  dim.blocks.clear(); // earlier floors' blocks aren't needed any more (keeps the test's memory in check)
  dim.allLoaded = true;
  dim.factory = (id, loc) => { const e = makeEntity(id, id === "ponce:venomaw" ? HP : 90); e.location = { ...loc }; e.remove = () => { e.isValid = false; }; return e; };

  // ---- Generator ----
  let total = 0, outside = 0, mesaCols = 0, n = 0, hmax = -1e9;
  for (let cx = g7.CHUNK_BOUNDS.min.x; cx <= g7.CHUNK_BOUNDS.max.x; cx++) for (let cz = g7.CHUNK_BOUNDS.min.z; cz <= g7.CHUNK_BOUNDS.max.z; cz++) {
    if (!g7.chunkHasIsland(cx, cz)) continue;
    for (const op of g7.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  for (let i = 0; i < 4000; i++) {
    const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 180;
    const x = Math.floor(FLOOR.center.x + Math.cos(a) * r), z = Math.floor(FLOOR.center.z + Math.sin(a) * r);
    if (!g7.onIsland(x, z)) continue;
    n++; const y = g7.surfaceY(x, z); hmax = Math.max(hmax, y); if (y > FLOOR.base + 14) mesaCols++;
  }
  assert(total > 300000 && outside === 0, `canyon badlands generator: ${total} block ops, all inside their chunks`);
  assert(mesaCols / n > 0.08 && mesaCols / n < 0.45 && hmax - FLOOR.base >= 30, `mesas rise ${hmax - FLOOR.base} blocks over the flats and cover ${(100 * mesaCols / n).toFixed(0)}% of the land`);
  assert(new Set([5, 9, 13, 17, 21].map((y) => g7.bandAt(FLOOR.center.x, FLOOR.base + y, FLOOR.center.z))).size >= 3, "the mesas are banded in several colors of terracotta");
  let steepest = 0;
  for (let k = 0; k < 4; k++) {
    let prev;
    for (let d = 40; d < (k === 0 ? 150 : 220); d++) {
      const p = g7.trailPoint(k, d);
      if (!g7.onIsland(p.x, p.z)) break;
      const y = g7.surfaceY(p.x, p.z);
      if (prev !== undefined) steepest = Math.max(steepest, Math.abs(y - prev));
      prev = y;
    }
  }
  assert(steepest <= 2, `the trails wind between the mesas (steepest step ${steepest})`);

  // ---- Getting there: Hearthvale's gate leads here ----
  const t = makePlayer("Desert Walker"); world.players.push(t);
  Object.assign(t, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival", isOnGround: true });
  fire("playerSpawn", { player: t, initialSpawn: true });
  const td = getDataFor(t); td.starter = "ponce:wayfarers_sword";
  system.tick(20);
  td.highestFloor = 6;
  assert(Q.questStatus(t, QUESTS_BY_ID.pack_hunters) === "locked", "Floor 7 quests are locked until you reach Floor 7");
  t.location = { ...g6.ARRIVAL };
  assert(floors.useStairGate(t, 6) === "travel" && Math.abs(t.teleportedTo.x - ARRIVAL.x) < 1 && td.highestFloor === 7, "Hearthvale's open gate leads up to Floor 7");
  assert(Q.questStatus(t, QUESTS_BY_ID.pack_hunters) === "available", "...and Rhea's quests open");
  t.location = { ...ARRIVAL };
  system.tick(500);
  assert(floors.isChunkBuilt(7, FLOOR.center.x >> 4, FLOOR.center.z >> 4), "Dustwell gets built");
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g7.isOnFloor(e.location));
  assert(npcs.length === 4 && ["scout", "smith", "cook", "merchant"].every((k) => npcs.some((e) => e.typeId === `ponce:npc_${k}`)),
    "Rhea, Bram, Pip and Wren set up in Dustwell");
  t.location = { x: FLOOR.center.x + 0.5, y: g7.surfaceY(FLOOR.center.x, FLOOR.center.z + 100) + 1, z: FLOOR.center.z + 100.5 };
  system.tick(400);
  world.timeOfDay = 18000; system.tick(40 * 12); world.timeOfDay = 6000; system.tick(40 * 12);
  const f7mobs = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g7.isOnFloor(e.location));
  const kinds = new Set(f7mobs.map((e) => e.typeId));
  assert(f7mobs.length >= 4 && [...kinds].every((k) => ["ponce:dust_jackal", "ponce:sand_viper", "ponce:carrion_vulture", "ponce:mesa_tortoise"].includes(k)),
    "only badlands creatures spawn on Floor 7: " + [...kinds].join(", "));
  for (const e of f7mobs) e.isValid = false;
  assert(TORTOISE_DAMAGE.hammer > 1 && TORTOISE_DAMAGE.default < 1, "Mesa Tortoises take more from hammers, less from blades");
  const viper = makeEntity("ponce:sand_viper", 90);
  delete t.effects.poison;
  fire("entityHurt", { hurtEntity: t, damage: 4, damageSource: { cause: "entityAttack", damagingEntity: viper } });
  assert(t.effects.poison, "a Sand Viper's bite poisons you");

  // ---- The Scorpion's Hollow ----
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 12.5 };
  system.tick(500);
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate", "the Scorpion's Hollow has its Stair Gate");
  assert(OASES.length === 3 && OASES.every((o) => typeAt(o.x, o.y, o.z) === "minecraft:water"), "three spring pools in the Hollow");
  const idol = new ItemStack("ponce:scorpion_idol");
  t.items[0] = idol;
  t.location = { x: ARENA.x + 70, y: ARENA.y + 1, z: ARENA.z };
  fire("itemUse", { source: t, itemStack: idol });
  assert(t.items[0] === idol && t.msgs.some((m) => m.includes("Scorpion's Hollow")), "outside the Hollow the idol does nothing and points the way");
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 6.5 };
  fire("itemUse", { source: t, itemStack: idol });
  const boss = dim.entities.find((e) => e.isValid && e.typeId === "ponce:venomaw");
  assert(boss && t.items[0] === undefined, "the Scorpion Idol summons Venomaw in the Hollow");
  system.tick(1);
  const st = SC.scorpionState.get(boss.id);
  const far = () => system.currentTick + 100000;
  st.nextStrike = far(); st.nextSnap = far();

  // Carapace: blades glance off, heavy weapons do a little better, the stuck tail opens it up
  // (an arrow: melee hits go through the combat pipeline's swing pacing first)
  const hurt = (dmg) => { boss.health.currentValue = HP - dmg; fire("entityHurt", { hurtEntity: boss, damage: dmg, damageSource: { cause: "projectile", damagingEntity: t } }); return HP - boss.health.currentValue; };
  t.setHeld(new ItemStack("ponce:iron_longsword"));
  assert(SC.carapaceMult(boss, t) === SC.TUNING.armored && Math.abs(hurt(10) - 10 * SC.TUNING.armored) < 0.01, "its carapace turns most of a blow (40% gets through)");
  t.setHeld(new ItemStack("ponce:iron_warhammer"));
  assert(SC.carapaceMult(boss, t) === SC.TUNING.armoredHeavy, "a hammer does better against the shell (60%)");
  t.setHeld(new ItemStack("ponce:iron_longsword"));

  // Tail Strike: telegraphed ring, damage + venom + a pool, then the tail is stuck and it takes extra damage
  t.health.currentValue = 20; SC.venom.delete(t.id);
  st.nextStrike = 0; let warned = false, raised = false;
  for (let i = 0; i < SC.TUNING.strikeWindup + 2; i++) { system.tick(1); if ((t.actionBar ?? "").includes("tail")) warned = true; if (boss.props["ponce:pose"] === 1) raised = true; }
  assert(warned && raised && t.health.currentValue <= 20 - SC.TUNING.strikeDamage + 0.01 && SC.venom.get(t.id) >= SC.TUNING.strikeVenom,
    "Tail Strike: the tail rises (visible pose), then stings whoever stays in the ring, with venom");
  assert(SC.isExposed(boss) && boss.props["ponce:pose"] === 2 && st.pools.length === 1, "afterwards its tail is stuck in the sand (pose) and a venom pool spreads");
  assert(SC.carapaceMult(boss, t) === SC.TUNING.exposed && Math.abs(hurt(10) - 10 * SC.TUNING.exposed) < 0.01, "while the tail is stuck, its weak point takes 150% damage");
  system.tick(SC.TUNING.stuckTicks + 2);
  assert(!SC.isExposed(boss) && boss.props["ponce:pose"] === 0, "the tail pulls free after 3.5 s");
  st.nextStrike = 0; t.health.currentValue = 20;
  system.tick(1);
  t.location = { x: t.location.x + 5, y: t.location.y, z: t.location.z };
  system.tick(SC.TUNING.strikeWindup + 2);
  assert(t.health.currentValue === 20, "stepping out of the ring dodges the sting");
  st.nextStrike = far(); system.tick(SC.TUNING.stuckTicks + 2);

  // Venom: pools build it, at 5 it surges, the springs wash it out, a Sunfire Roast halves it
  st.pools = [{ x: t.location.x, y: t.location.y, z: t.location.z, r: 2.5, until: far() }];
  SC.venom.set(t.id, 0); t.health.currentValue = 20;
  system.tick(SC.TUNING.cleanseEvery * 3 + 1);
  assert(SC.venom.get(t.id) >= 3 && t.effects.poison, "standing in a venom pool poisons you and builds Venom");
  let surged = false;
  for (let i = 0; i < SC.TUNING.cleanseEvery * 3 && !surged; i++) { system.tick(1); surged = t.effects.poison?.amplifier === 1; }
  assert(surged && SC.venom.get(t.id) === SC.TUNING.surgeResetTo && t.health.currentValue <= 20 - SC.TUNING.surgeDamage + 0.01,
    "at 5 Venom it surges: damage and strong poison");
  st.pools = [];
  const o = OASES[0];
  SC.venom.set(t.id, 4);
  t.location = { x: o.x + 0.5, y: ARENA.y + 1, z: o.z + 0.5 };
  assert(SC.inSpring(t.location), "(standing in a spring pool)");
  system.tick(SC.TUNING.cleanseEvery * 4 + 1);
  assert(SC.venom.get(t.id) === 0, "wading into a spring pool washes the venom out");
  td.foodBuff = { name: "Sunfire Roast", stats: { str: 4 }, until: world.getAbsoluteTime() + 100000 };
  SC.addVenom(t, 2);
  assert(SC.venom.get(t.id) === 1, "a Sunfire Roast halves how fast venom builds");
  td.foodBuff = null; SC.venom.set(t.id, 0);
  t.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 6.5 };

  // Claw Snap: in front and close, you get clawed; behind, you're safe
  boss.view = { x: 1, y: 0, z: 0 };
  boss.location = { x: ARENA.x + 0.5, y: ARENA.y + 1, z: ARENA.z + 0.5 };
  t.location = { x: boss.location.x + 3, y: boss.location.y, z: boss.location.z }; t.health.currentValue = 20;
  st.nextSnap = 0; system.tick(SC.TUNING.snapWindup + 2);
  assert(t.health.currentValue <= 20 - SC.TUNING.snapDamage + 0.01, "Claw Snap hits whoever's close in front");
  t.location = { x: boss.location.x - 3, y: boss.location.y, z: boss.location.z }; t.health.currentValue = 20;
  st.nextSnap = 0; system.tick(SC.TUNING.snapWindup + 2);
  assert(t.health.currentValue === 20, "...and misses behind it");
  st.nextSnap = far();

  // Burrow below 75%: it dives (untouchable), the sand shakes under you, then it erupts
  boss.health.currentValue = HP * 0.7; system.tick(2);
  st.nextBurrow = 0; t.health.currentValue = 20; SC.venom.set(t.id, 0);
  system.tick(2);
  assert(boss.props["ponce:pose"] === 3 && boss.effects.resistance?.amplifier === 4, "below 75% it burrows under the sand, out of reach");
  let shook = false;
  for (let i = 0; i < SC.TUNING.burrowDive + SC.TUNING.burrowWarn + 3; i++) { system.tick(1); if ((t.actionBar ?? "").includes("shakes")) shook = true; st.nextStrike = far(); st.nextSnap = far(); }
  assert(shook && t.health.currentValue <= 20 - SC.TUNING.burrowDamage + 0.01 && Math.hypot(boss.location.x - t.location.x, boss.location.z - t.location.z) < 1,
    "the sand shakes under you, then it bursts up right there");
  st.nextBurrow = far();

  // Vipers, enrage, victory
  boss.health.currentValue = HP * 0.49; system.tick(2);
  assert(dim.entities.filter((e) => e.isValid && e.typeId === "ponce:sand_viper" && e.tagList.includes("ponce_tyrant_viper")).length === 3, "below half health it calls three Sand Vipers");
  boss.health.currentValue = HP * 0.24; system.tick(2);
  assert(boss.events.includes("ponce:enrage"), "enraged below 25%");
  td.level = 36; td.quests.done.shell_cracker = 1;
  Q.accept(t, QUESTS_BY_ID.sand_tyrant);
  const col0 = td.col;
  fire("entityDie", { deadEntity: boss, damageSource: { cause: "entityAttack", damagingEntity: t } });
  boss.isValid = false;
  assert(td.highestFloor === 8 && td.col >= col0 + SC.TUNING.col, "Floor 7 cleared: +900 Col and the gate opens");
  assert(dim.entities.filter((e) => e.isValid && e.tagList?.includes("ponce_tyrant_viper")).length === 0 && SC.venom.size === 0, "its vipers leave and the venom fades");
  assert(Q.questStatus(t, QUESTS_BY_ID.sand_tyrant) === "ready", "\"The Sand Tyrant\" is ready to turn in");
  const g8a = await import("../behavior_pack/scripts/floor8_gen.js");
  assert(floors.useStairGate(t, 7) === "travel" && Math.abs(t.teleportedTo.x - g8a.ARRIVAL.x) < 1, "the Hollow's gate leads up to Floor 8");
  const reward = Q.makeRewardWeapon({ kind: "masterwork_t4", infusions: ["ponce:tyrant_stinger", "ponce:jackal_fang", "ponce:vulture_feather"] }, "katana");
  assert(reward.nameTag.includes("+3"), "the Elite quest gives a Masterwork Tier IV weapon with the Tyrant's Stinger");
}

// ================= Floor 8: the Shining Lake and Thalassa =================
{
  const g8 = await import("../behavior_pack/scripts/floor8_gen.js");
  const floors = await import("../behavior_pack/scripts/floors.js");
  const TH = await import("../behavior_pack/scripts/thalassa.js");
  const Q = await import("../behavior_pack/scripts/quests.js");
  const { QUESTS_BY_ID } = await import("../behavior_pack/scripts/quests_data.js");
  const { KNIGHT_SHIELD } = await import("../behavior_pack/scripts/mobs.js");
  const { FLOOR, ARENA, GATE, ARRIVAL, POOLS, PILLARS, ISLE, FERRY, CAVE_Y, HALL_Y, WATER } = g8;
  const C = FLOOR.center;
  const typeAt = (x, y, z) => dim.blocks.get(`${x},${y},${z}`)?.typeId;
  const HP = 5600;
  const flush = () => new Promise((r) => setTimeout(r, 5));
  dim.blocks.clear();
  dim.allLoaded = true;
  dim.factory = (id, loc) => { const e = makeEntity(id, id === "ponce:thalassa" ? HP : 90); e.location = { ...loc }; e.remove = () => { e.isValid = false; }; return e; };

  // ---- Generator ----
  let total = 0, outside = 0, wet = 0, n = 0;
  for (let cx = g8.CHUNK_BOUNDS.min.x; cx <= g8.CHUNK_BOUNDS.max.x; cx++) for (let cz = g8.CHUNK_BOUNDS.min.z; cz <= g8.CHUNK_BOUNDS.max.z; cz++) {
    if (!g8.chunkHasIsland(cx, cz)) continue;
    for (const op of g8.chunkOps(cx, cz)) { total++; if ((op[2] >> 4) !== cx || ((op[0] === "f" ? op[5] : op[4]) >> 4) !== cz) outside++; }
  }
  for (let i = 0; i < 4000; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 270;
    const x = Math.floor(C.x + Math.cos(a) * r), z = Math.floor(C.z + Math.sin(a) * r);
    if (!g8.onIsland(x, z)) continue;
    n++; if (g8.isWater(x, z)) wet++;
  }
  assert(total > 300000 && outside === 0, `shining lake generator: ${total} block ops, all inside their chunks`);
  assert(wet / n > 0.4, `a giant lake: ${(100 * wet / n).toFixed(0)}% of the floor is water`);
  assert(g8.inTown(C.x, C.z) && !g8.isWater(C.x, C.z) && g8.isWater(C.x, C.z - 80) && g8.isWater(ISLE.x, ISLE.z + ISLE.r + 10) && !g8.isWater(ISLE.x, ISLE.z),
    "the castle and the dungeon isle stand in the lake, with water between them");
  const castleOps = [];
  for (let cx = (C.x - 40) >> 4; cx <= (C.x + 40) >> 4; cx++) for (let cz = (C.z - 40) >> 4; cz <= (C.z + 40) >> 4; cz++) castleOps.push(...g8.chunkOps(cx, cz));
  const tall = castleOps.filter((o) => o[0] === "s" && o[1] === "gold_block").length;
  assert(castleOps.filter((o) => o[1] === "quartz_block").length > 2000 && castleOps.some((o) => o[1] === "blue_concrete") && tall >= 7,
    `a white castle with blue-roofed towers (${tall} spires)`);
  let bridged = true;
  for (let z = C.z + 30; z < C.z + 120; z += 5) if (!castleOps.concat(g8.chunkOps(C.x >> 4, z >> 4)).some((o) => o[0] === "s" && o[2] === C.x && o[4] === z && o[3] === FLOOR.base + 5)) bridged = false;
  assert(bridged, "a white bridge runs south from the castle gate across the lake");

  // ---- Getting there; the castle ----
  const t = makePlayer("Lake Wanderer"); world.players.push(t);
  Object.assign(t, { dimension: dim, location: { x: 0, y: 64, z: 0 }, isSneaking: false, getGameMode: () => "Survival", isOnGround: true });
  fire("playerSpawn", { player: t, initialSpawn: true });
  const td = getDataFor(t); td.starter = "ponce:wayfarers_sword";
  system.tick(20);
  td.highestFloor = 7;
  assert(Q.questStatus(t, QUESTS_BY_ID.eel_trouble) === "locked", "Floor 8 quests are locked until you reach Floor 8");
  td.highestFloor = 8;
  floors.travelToFloor(t, 8);
  t.location = { ...ARRIVAL };
  system.tick(600);
  const npcs = dim.entities.filter((e) => e.isValid && e.typeId.startsWith("ponce:npc_") && g8.isOnFloor(e.location));
  assert(["knight", "smith", "cook", "merchant"].every((k) => npcs.some((e) => e.typeId === `ponce:npc_${k}`)),
    "Sir Aldric, Bram, Pip and Wren are in the castle");
  assert(/Ferry/.test(floors.mapText(t)) && /Grotto/.test(floors.mapText(t)), "the map shows the ferry and the dungeon");

  // ---- The ferry ----
  t.location = { ...FERRY.castle };
  system.tick(400);
  assert(dim.entities.some((e) => e.isValid && e.typeId === "ponce:npc_ferryman" && Math.hypot(e.location.x - FERRY.castle.x, e.location.z - FERRY.castle.z) < 6),
    "Old Tam the Ferryman waits on the castle's north dock");
  assert(floors.takeFerry(t) === "isle" && Math.abs(t.teleportedTo.z - FERRY.isle.z) < 1, "the Ferryman rows you to the dungeon isle");
  t.location = { ...FERRY.isle };
  assert(floors.takeFerry(t) === "castle" && Math.abs(t.teleportedTo.z - FERRY.castle.z) < 1, "...and the Boatwright rows you back");
  globalThis.nextFormResponse = [{ canceled: false, selection: 0 }];
  t.location = { ...FERRY.castle }; t.teleportedTo = undefined;
  await Q.openNpc(t, "ponce:npc_ferryman"); await flush();
  assert(t.teleportedTo && Math.abs(t.teleportedTo.z - FERRY.isle.z) < 1, "\"Take the ferry\" is the Ferryman's first option");

  // ---- Lake creatures ----
  t.location = { x: C.x + 0.5, y: WATER + 1, z: C.z + 150.5 };
  system.tick(400);
  world.timeOfDay = 18000; system.tick(40 * 12); world.timeOfDay = 6000; system.tick(40 * 12);
  const f8mobs = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g8.isOnFloor(e.location));
  const kinds = new Set(f8mobs.map((e) => e.typeId));
  assert(f8mobs.length >= 4 && kinds.has("ponce:lake_eel") && [...kinds].every((k) => ["ponce:lake_eel", "ponce:kelpie", "ponce:nixie", "ponce:drowned_knight"].includes(k)),
    "lake creatures spawn on Floor 8, eels in the water: " + [...kinds].join(", "));
  for (const e of f8mobs) e.isValid = false;
  const knight = makeEntity("ponce:drowned_knight", 180);
  knight.location = { x: t.location.x, y: t.location.y, z: t.location.z + 2 }; knight.view = { x: 0, y: 0, z: -1 };
  knight.health.currentValue = 170;
  fire("entityHurt", { hurtEntity: knight, damage: 10, damageSource: { cause: "entityAttack", damagingEntity: t } });
  assert(Math.abs(knight.health.currentValue - (180 - 10 * KNIGHT_SHIELD)) < 0.01, "a Drowned Knight's shield halves a blow from the front");
  knight.view = { x: 0, y: 0, z: 1 }; knight.health.currentValue = 170;
  fire("entityHurt", { hurtEntity: knight, damage: 10, damageSource: { cause: "entityAttack", damagingEntity: t } });
  assert(knight.health.currentValue === 170, "...but not from behind");

  // ---- The dungeon ----
  t.location = { x: ISLE.x + 0.5, y: FLOOR.base + 6, z: ISLE.z + 8.5 };
  system.tick(600);
  assert(typeAt(ISLE.x + 1, HALL_Y + 4, ISLE.z - 1) !== undefined, "(the isle gets built)");
  // walk the spiral: every step down from the chapel to the halls, then to the Grotto, is one block
  for (const [cx, cz, top, bottom] of [[ISLE.x, ISLE.z, FLOOR.base + 5, HALL_Y], [ISLE.x + 13, ISLE.z + 13, HALL_Y, CAVE_Y]]) {
    const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
    let ok = true;
    for (let k = 1; k < top - bottom; k++) {
      const [dx, dz] = RING[k % 8];
      if (typeAt(cx + dx, top - k, cz + dz) !== "minecraft:quartz_bricks" || typeAt(cx + dx, top - k + 1, cz + dz) !== "minecraft:air") ok = false;
    }
    if (!ok) assert(false, `the spiral stair at ${cx},${cz} is walkable`);
  }
  assert(true, "spiral stairs lead from the chapel down to the Drowned Halls and on to the Grotto");
  assert(g8.storyAt({ x: ISLE.x + 13, y: HALL_Y + 1, z: ISLE.z }) === 0 && g8.storyAt({ x: ISLE.x, y: CAVE_Y + 1, z: ISLE.z + 5 }) === 1 && g8.storyAt({ x: ISLE.x, y: FLOOR.base + 6, z: ISLE.z }) === undefined,
    "the dungeon has two levels: the Drowned Halls and the Serpent's Grotto");
  t.location = { x: ISLE.x - 12.5, y: HALL_Y + 1, z: ISLE.z + 0.5 };
  for (let i = 0; i < 20; i++) system.tick(40);
  const inside = dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g8.storyAt(e.location) === 0);
  assert(inside.length > 0 && inside.every((e) => ["ponce:drowned_knight", "ponce:nixie"].includes(e.typeId)), `Drowned Knights haunt the halls (${inside.length})`);
  for (const e of inside) e.isValid = false;
  t.location = { x: ISLE.x + 0.5, y: CAVE_Y + 1, z: ISLE.z + 6.5 };
  for (let i = 0; i < 20; i++) system.tick(40);
  assert(dim.entities.filter((e) => e.isValid && e.families?.includes("ponce_mob") && g8.storyAt(e.location) === 1).length === 0, "...but nothing spawns in the Serpent's Grotto");
  assert(typeAt(GATE.x, GATE.y, GATE.z) === "ponce:stair_gate", "the Grotto has its Stair Gate");
  assert(POOLS.length === 5 && POOLS.every((p) => typeAt(p.x, CAVE_Y, p.z) === "minecraft:water"), "five pools in the Grotto");
  assert(PILLARS.every((p) => typeAt(p.x, p.top, p.z) !== undefined && typeAt(p.x, p.top + 1, p.z) === "minecraft:air"), "four raised platforms above the tide");

  // ---- Thalassa ----
  const conch = new ItemStack("ponce:tidal_conch");
  t.items[0] = conch;
  t.location = { x: C.x + 0.5, y: FLOOR.base + 6, z: C.z + 0.5 };
  fire("itemUse", { source: t, itemStack: conch });
  assert(t.items[0] === conch && t.msgs.some((m) => m.includes("Serpent's Grotto")), "outside the Grotto the conch does nothing and points the way");
  t.location = { x: ARENA.x + 0.5, y: CAVE_Y + 1, z: ARENA.z + 6.5 };
  fire("itemUse", { source: t, itemStack: conch });
  const boss = dim.entities.find((e) => e.isValid && e.typeId === "ponce:thalassa");
  assert(boss && t.items[0] === undefined && Math.hypot(boss.location.x - POOLS[0].x - 0.5, boss.location.z - POOLS[0].z - 0.5) < 1, "the Tidal Conch calls Thalassa up from the center pool");
  system.tick(1);
  const st = TH.serpentState.get(boss.id);
  const far = () => system.currentTick + 100000;
  st.nextBite = far(); st.nextJet = far(); st.nextDive = far();

  // Water Jet: a marked line; standing in it hurts and shoves, stepping aside dodges
  t.location = { x: boss.location.x, y: CAVE_Y + 1, z: boss.location.z + 9 }; t.health.currentValue = 20;
  st.nextJet = 0; let warned = false, reared = false;
  for (let i = 0; i < TH.TUNING.jetWindup + 2; i++) { system.tick(1); if ((t.actionBar ?? "").includes("jet")) warned = true; if (boss.props["ponce:pose"] === 1) reared = true; }
  assert(warned && reared && t.health.currentValue <= 20 - TH.TUNING.jetDamage + 0.01 && t.knocked && t.effects.slowness, "Water Jet: it rears back, then the jet hits and shoves you down the line");
  st.nextJet = 0; t.health.currentValue = 20; system.tick(1);
  t.location = { x: t.location.x + 4, y: t.location.y, z: t.location.z };
  system.tick(TH.TUNING.jetWindup + 2);
  assert(t.health.currentValue === 20, "stepping sideways out of the line dodges the jet");
  td.foodBuff = { name: "Lakeshore Skewer", stats: { agi: 4 }, until: world.getAbsoluteTime() + 100000 };
  t.location = { x: boss.location.x, y: CAVE_Y + 1, z: boss.location.z + 9 };
  st.nextJet = 0; system.tick(TH.TUNING.jetWindup + 2);
  assert(Math.abs(t.health.currentValue - (20 - TH.TUNING.jetDamage / 2)) < 0.01, "a Lakeshore Skewer halves the jet's damage");
  td.foodBuff = null; st.nextJet = far();

  // Bite up close
  t.location = { x: boss.location.x, y: CAVE_Y + 1, z: boss.location.z + 4 }; t.health.currentValue = 20;
  boss.view = { x: 0, y: 0, z: 1 };
  st.nextBite = 0; system.tick(TH.TUNING.biteWindup + 2);
  assert(t.health.currentValue <= 20 - TH.TUNING.biteDamage + 0.01 && boss.props["ponce:pose"] === 4, "up close in front, it lunges and bites");
  system.tick(12);
  assert(boss.props["ponce:pose"] === 0, "...then settles back");
  st.nextBite = far();

  // Dive: untouchable, then it comes up in another pool
  st.nextDive = 0; system.tick(2);
  assert(TH.isSubmerged(boss) && boss.props["ponce:pose"] === 2 && boss.effects.resistance?.amplifier === 4, "it dives out of sight, untouchable");
  system.tick(TH.TUNING.diveTicks + 2);
  assert(!TH.isSubmerged(boss) && st.pool !== 0 && Math.hypot(boss.location.x - POOLS[st.pool].x - 0.5, boss.location.z - POOLS[st.pool].z - 0.5) < 1,
    "...and resurfaces in a different pool");
  st.nextDive = far();

  // Tidal Surge below 75%: the floor gets swept, the platforms are safe
  boss.health.currentValue = HP * 0.7; system.tick(2);
  const pl = PILLARS[0];
  const t2 = makePlayer("Platform Climber"); world.players.push(t2);
  Object.assign(t2, { dimension: dim, location: { x: pl.x + 0.5, y: pl.top + 1, z: pl.z + 0.5 }, getGameMode: () => "Survival" });
  fire("playerSpawn", { player: t2, initialSpawn: true }); getDataFor(t2).starter = "ponce:wayfarers_sword";
  t.location = { x: ARENA.x + 6.5, y: CAVE_Y + 1, z: ARENA.z + 6.5 }; t.health.currentValue = 20; t2.health.currentValue = 20;
  st.nextSurge = 0; let titled = false;
  for (let i = 0; i < TH.TUNING.surgeWindup + 3; i++) { system.tick(1); if (t.msgs.some((x) => x.includes("Tidal Surge")) || (t.actionBar ?? "").includes("platform")) titled = true; }
  assert(titled && t.health.currentValue <= 20 - TH.TUNING.surgeDamage + 0.01, "Tidal Surge: a warning to climb, then the wave sweeps the Grotto floor");
  assert(t2.health.currentValue === 20, "...and passes under anyone up on a platform");
  st.nextSurge = far();

  // Eels, enrage, victory
  boss.health.currentValue = HP * 0.49; system.tick(2);
  assert(dim.entities.filter((e) => e.isValid && e.typeId === "ponce:lake_eel" && e.tagList.includes("ponce_serpent_eel")).length === 2, "below half health it calls two Lake Eels");
  boss.health.currentValue = HP * 0.24; system.tick(2);
  assert(boss.events.includes("ponce:enrage"), "enraged below 25%");
  td.level = 42; td.quests.done.drowned_brothers = 1;
  Q.accept(t, QUESTS_BY_ID.lake_serpent);
  const col0 = td.col;
  fire("entityDie", { deadEntity: boss, damageSource: { cause: "entityAttack", damagingEntity: t } });
  boss.isValid = false;
  assert(td.highestFloor === 9 && td.col >= col0 + TH.TUNING.col, "Floor 8 cleared: +1100 Col and the gate opens");
  assert(dim.entities.filter((e) => e.isValid && e.tagList?.includes("ponce_serpent_eel")).length === 0, "its eels leave with it");
  assert(Q.questStatus(t, QUESTS_BY_ID.lake_serpent) === "ready", "\"The Serpent Below\" is ready to turn in");
  assert(floors.useStairGate(t, 8) === "open" && t.msgs.some((m) => m.includes("Floor 9 is still being built")), "the Grotto's gate opens (Floor 9 comes next)");
}

// ================= EXP rate =================
{
  const { XP_RATE } = await import("../behavior_pack/scripts/config.js");
  const { addXp } = await import("../behavior_pack/scripts/progression.js");
  const { addJobXp } = await import("../behavior_pack/scripts/jobs.js");
  const p = makePlayer("Rate Check"); world.players.push(p);
  fire("playerSpawn", { player: p, initialSpawn: true });
  const d = getDataFor(p); d.starter = "ponce:wayfarers_sword";
  d.level = 1; d.xp = 0; addXp(p, 10);
  assert(XP_RATE === 1.15 && d.xp === 12, "every EXP gain is 15% bigger (10 EXP -> 12)");
  d.jobs.mining.level = 1; d.jobs.mining.xp = 0; addJobXp(p, "mining", 20);
  assert(d.jobs.mining.xp === 23, "job XP too (20 Mining XP -> 23)");
  d.xp = 0; addXp(p, 10, { raw: true });
  assert(d.xp === 10, "(the dev menu's EXP buttons stay exact)");
}
