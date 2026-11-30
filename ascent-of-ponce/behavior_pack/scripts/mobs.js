// Scripted behavior for regular tower mobs.
//  - Burrow Mole: hides under a dirt mound and bursts out when a player gets close.
//  - Moss Golemite: stone body. Hammers deal +50%, blades only 60%.

import { world, system, GameMode } from "@minecraft/server";
import { getHeldItem, weaponTypeOf } from "./progression.js";
import { killWithCredit } from "./combat.js";

const MOLE = "ponce:burrow_mole";
const WISP = "ponce:will_o_wisp";
const GOLEMITE = "ponce:moss_golemite";
const DIMENSIONS = ["overworld", "nether", "the_end"];
const IGNORED_MODES = [GameMode?.Creative ?? GameMode?.creative, GameMode?.Spectator ?? GameMode?.spectator].filter(Boolean);

const MOLE_TRIGGER_RANGE = 4;
const GOLEMITE_DAMAGE = { hammer: 1.5, sword: 0.6, dagger: 0.6, rapier: 0.6, katana: 0.6 };

const hintCooldown = new Map(); // player id -> tick

function hint(player, text) {
  const now = system.currentTick;
  if ((hintCooldown.get(player.id) ?? 0) > now) return;
  hintCooldown.set(player.id, now + 400);
  player.sendMessage(text);
}

function tickMoles() {
  for (const id of DIMENSIONS) {
    const dim = world.getDimension(id);
    for (const mole of dim.getEntities({ type: MOLE })) {
      if (mole.getProperty("ponce:burrowed") !== true) continue;
      const near = dim.getPlayers({ location: mole.location, maxDistance: MOLE_TRIGGER_RANGE, excludeGameModes: IGNORED_MODES });
      if (near.length === 0) continue;
      mole.triggerEvent("ponce:emerge");
      dim.playSound("dig.gravel", mole.location, { volume: 1.2, pitch: 0.8 });
      try { dim.spawnParticle("minecraft:huge_explosion_emitter", mole.location); } catch { /* ignore */ }
    }
  }
}

/** Will-o'-Wisps flicker away when struck (35% chance): chase the light. */
function wispBlink(wisp) {
  if (Math.random() >= 0.35) return;
  const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 3;
  const to = { x: wisp.location.x + Math.cos(a) * r, y: wisp.location.y + 0.5, z: wisp.location.z + Math.sin(a) * r };
  try {
    wisp.dimension.spawnParticle("minecraft:villager_happy", wisp.location);
    wisp.teleport(to);
  } catch { /* blocked */ }
}

const BEETLE = "ponce:glacier_beetle";
const TORTOISE = "ponce:mesa_tortoise";
const VIPER = "ponce:sand_viper";
const KNIGHT = "ponce:drowned_knight";
export const KNIGHT_SHIELD = 0.5; // share of a blow from the front that gets past the Drowned Knight's shield
/** True if the attacker is in front of the knight, where its shield is. */
export function facingAttacker(knight, attacker) {
  const v = knight.getViewDirection?.() ?? { x: 0, z: 1 };
  const dx = attacker.location.x - knight.location.x, dz = attacker.location.z - knight.location.z;
  const lv = Math.hypot(v.x, v.z) || 1, ld = Math.hypot(dx, dz) || 1;
  return (v.x * dx + v.z * dz) / (lv * ld) > 0.4;
}
// Damage taken by the Mesa Tortoise per weapon type (its sandstone shell turns half of other blows)
export const TORTOISE_DAMAGE = { hammer: 1.3, axe: 1.0, greatsword: 1.0, default: 0.5 };
const WRAITH = "ponce:ice_wraith";
// Damage taken by the Glacier Beetle per weapon type (the shell blocks 40% of other blows)
export const BEETLE_DAMAGE = { hammer: 1.2, axe: 1.0, greatsword: 1.0, default: 0.6 };

export function registerMobs() {
  system.runInterval(tickMoles, 10);
  world.afterEvents.entityHurt.subscribe(({ hurtEntity }) => {
    if (hurtEntity.typeId === WISP && hurtEntity.isValid && (hurtEntity.getComponent("minecraft:health")?.currentValue ?? 0) > 0) wispBlink(hurtEntity);
  });

  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (hurtEntity.typeId !== GOLEMITE || !hurtEntity.isValid) return;
    const attacker = damageSource.damagingEntity;
    if (attacker?.typeId !== "minecraft:player" || damageSource.cause !== "entityAttack") return;
    const mult = GOLEMITE_DAMAGE[weaponTypeOf(getHeldItem(attacker))] ?? 1;
    if (mult === 1) return;
    const h = hurtEntity.getComponent("minecraft:health");
    if (!h || h.currentValue <= 0) return;
    // Damage already landed, so adjust health by the difference
    const adjusted = h.currentValue - damage * (mult - 1);
    if (adjusted <= 0) killWithCredit(hurtEntity, attacker);
    else h.setCurrentValue(Math.min(h.effectiveMax, adjusted));
    if (mult > 1) hint(attacker, "§a[Ponce] §fThe Golemite's stone body cracks under your hammer!");
    else hint(attacker, "§7[Ponce] Your blade skids off the Golemite's stone. §fBlunt weapons would work better.");
  });

  // Glacier Beetle: its ice shell turns most blows; heavy weapons crack it
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (hurtEntity.typeId !== BEETLE || !hurtEntity.isValid) return;
    const attacker = damageSource.damagingEntity;
    if (attacker?.typeId !== "minecraft:player") return;
    const mult = BEETLE_DAMAGE[weaponTypeOf(getHeldItem(attacker))] ?? BEETLE_DAMAGE.default;
    const h = hurtEntity.getComponent("minecraft:health");
    if (!h || h.currentValue <= 0 || mult === 1) return;
    const adjusted = h.currentValue - damage * (mult - 1);
    if (adjusted <= 0) killWithCredit(hurtEntity, attacker);
    else h.setCurrentValue(Math.min(h.effectiveMax, adjusted));
    if (mult > 1) hint(attacker, "§a[Ponce] §fThe Glacier Beetle's shell cracks!");
    else hint(attacker, "§7[Ponce] The Glacier Beetle's ice shell turns your blow. §fHammers, axes and greatswords crack it.");
  });

  // Mesa Tortoise: a sandstone shell; heavy weapons crack it
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (hurtEntity.typeId !== TORTOISE || !hurtEntity.isValid) return;
    const attacker = damageSource.damagingEntity;
    if (attacker?.typeId !== "minecraft:player") return;
    const mult = TORTOISE_DAMAGE[weaponTypeOf(getHeldItem(attacker))] ?? TORTOISE_DAMAGE.default;
    const h = hurtEntity.getComponent("minecraft:health");
    if (!h || h.currentValue <= 0 || mult === 1) return;
    const adjusted = h.currentValue - damage * (mult - 1);
    if (adjusted <= 0) killWithCredit(hurtEntity, attacker);
    else h.setCurrentValue(Math.min(h.effectiveMax, adjusted));
    if (mult > 1) hint(attacker, "§a[Ponce] §fThe Mesa Tortoise's shell cracks!");
    else hint(attacker, "§7[Ponce] Your blow skids off the Mesa Tortoise's stone shell. §fHammers, axes and greatswords crack it.");
  });

  // Sand Viper: its bite is venomous
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    if (hurtEntity.typeId !== "minecraft:player" || damageSource.damagingEntity?.typeId !== VIPER) return;
    try { hurtEntity.addEffect("poison", 80, { amplifier: 0 }); } catch { /* ignore */ }
  });

  // Drowned Knight: its shield turns blows from the front
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (hurtEntity.typeId !== KNIGHT || !hurtEntity.isValid) return;
    const attacker = damageSource.damagingEntity;
    if (attacker?.typeId !== "minecraft:player" || !facingAttacker(hurtEntity, attacker)) return;
    const h = hurtEntity.getComponent("minecraft:health");
    if (!h || h.currentValue <= 0) return;
    h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + damage * (1 - KNIGHT_SHIELD)));
    hint(attacker, "§7[Ponce] The Drowned Knight's shield takes the blow. §fGet around to its side or back.");
  });

  // Floor 8's water creatures: the eel's shock, the kelpie's drag, the nixie's curse
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    if (hurtEntity.typeId !== "minecraft:player") return;
    const src = damageSource.damagingEntity;
    try {
      if (src?.typeId === "ponce:lake_eel") hurtEntity.addEffect("slowness", 40, { amplifier: 2 });
      else if (src?.typeId === "ponce:nixie") hurtEntity.addEffect("weakness", 80, { amplifier: 0 });
      else if (src?.typeId === "ponce:kelpie") { // it drags you toward itself, and the water
        const dx = src.location.x - hurtEntity.location.x, dz = src.location.z - hurtEntity.location.z, len = Math.hypot(dx, dz) || 1;
        try { hurtEntity.applyKnockback({ x: (dx / len) * 0.8, z: (dz / len) * 0.8 }, 0.1); } catch { hurtEntity.applyKnockback(dx / len, dz / len, 0.8, 0.1); }
      }
    } catch { /* ignore */ }
  });

  // Ice Wraith: its touch chills you to the bone
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    if (hurtEntity.typeId !== "minecraft:player" || damageSource.damagingEntity?.typeId !== WRAITH) return;
    try { hurtEntity.addEffect("slowness", 60, { amplifier: 1 }); } catch { /* ignore */ }
  });
}
