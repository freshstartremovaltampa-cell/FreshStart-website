// The Yokai Regalia: four armor pieces, one from each of the palace's great yokai (Floor 5).
//   Kitsune Mask (helmet), Kappa Shell Cuirass (chest), Tengu Hakama (legs), Oni-Iron Greaves (boots)
// Set effects, by how many pieces you wear:
//   2 pieces  Swift as the Tengu: Speed I
//   4 pieces  Night Parade of a Hundred Yokai: Resistance I, +10% damage, and the Spirit Ward:
//             when a hit drops you below 30% health, foxfire bursts from you, hurling back and
//             burning nearby enemies, and you heal 8 HP. Once a minute.

import { world, system, EntityDamageCause, EquipmentSlot } from "@minecraft/server";
import { push } from "./combat.js";

export const REGALIA = ["ponce:kitsune_mask", "ponce:kappa_cuirass", "ponce:tengu_hakama", "ponce:oni_greaves"];
const SLOTS = [EquipmentSlot?.Head ?? "Head", EquipmentSlot?.Chest ?? "Chest", EquipmentSlot?.Legs ?? "Legs", EquipmentSlot?.Feet ?? "Feet"];
export const SET = { damageBonus: 0.1, wardBelow: 0.3, wardHeal: 8, wardDamage: 6, wardRadius: 4, wardCooldown: 20 * 60 };

const wardReadyAt = new Map(); // player id -> tick

/** How many Yokai Regalia pieces a player is wearing. */
export function regaliaCount(player) {
  const eq = player.getComponent?.("minecraft:equippable");
  if (!eq) return 0;
  let n = 0;
  for (const slot of SLOTS) {
    try { if (REGALIA.includes(eq.getEquipment(slot)?.typeId)) n++; } catch { /* ignore */ }
  }
  return n;
}

/** Damage multiplier from the set (used by the combat pipeline). */
export function armorDamageBonus(player) {
  return regaliaCount(player) >= 4 ? 1 + SET.damageBonus : 1;
}

function applySetEffects() {
  for (const p of world.getAllPlayers()) {
    const n = regaliaCount(p);
    if (n >= 2) p.addEffect("speed", 60, { amplifier: 0, showParticles: false });
    if (n >= 4) p.addEffect("resistance", 60, { amplifier: 0, showParticles: false });
  }
}

/** The Spirit Ward: called when a full-set wearer is hurt. Returns true if it fired. */
export function spiritWard(player) {
  if (regaliaCount(player) < 4) return false;
  const h = player.getComponent("minecraft:health");
  if (!h || h.currentValue <= 0 || h.currentValue / h.effectiveMax >= SET.wardBelow) return false;
  if (system.currentTick < (wardReadyAt.get(player.id) ?? 0)) return false;
  wardReadyAt.set(player.id, system.currentTick + SET.wardCooldown);
  h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + SET.wardHeal));
  for (const e of player.dimension.getEntities({ location: player.location, maxDistance: SET.wardRadius, families: ["ponce_mob"] })) {
    if (!e.isValid || e.matches?.({ families: ["ponce_display"] })) continue;
    try { e.applyDamage(SET.wardDamage, { cause: EntityDamageCause.magic, damagingEntity: player }); } catch { /* ignore */ }
    try { e.setOnFire?.(3, true); } catch { /* ignore */ }
    push(e, { x: e.location.x - player.location.x, z: e.location.z - player.location.z }, 1.6, 0.5);
  }
  try { player.dimension.spawnParticle("minecraft:knockback_roar_particle", player.location); } catch { /* ignore */ }
  player.playSound("mob.evocation_illager.cast_spell", { pitch: 1.4 });
  player.sendMessage("§d[Yokai Regalia] §fThe Spirit Ward flares: foxfire hurls your foes back. §7(Ready again in 60 s.)");
  return true;
}

export function registerArmor() {
  system.runInterval(applySetEffects, 20);
  world.afterEvents.entityHurt.subscribe(({ hurtEntity }) => {
    if (hurtEntity?.typeId === "minecraft:player" && hurtEntity.isValid) spiritWard(hurtEntity);
  });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => wardReadyAt.delete(playerId));
}
