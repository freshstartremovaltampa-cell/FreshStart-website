// Forged armor (any metal): Fine/Masterwork quality and guard infusions soften each hit, thorns infusions
// reflect damage back at attackers, durability infusions slow wear.
// The Yokai Regalia: four armor pieces, one from each of the palace's great yokai (Floor 5).
//   Kitsune Mask (helmet), Kappa Shell Cuirass (chest), Tengu Hakama (legs), Oni-Iron Greaves (boots)
// Set effects, by how many pieces you wear:
//   2 pieces  Swift as the Tengu: Speed I
//   4 pieces  Night Parade of a Hundred Yokai: Resistance I, +10% damage, and the Spirit Ward:
//             when a hit drops you below 30% health, foxfire bursts from you, hurling back and
//             burning nearby enemies, and you heal 8 HP. Once a minute.

import { world, system, EntityDamageCause, EquipmentSlot } from "@minecraft/server";
import { push } from "./combat.js";
import { ARMOR_QUALITY_GUARD } from "./weapons.js";
import { ARMOR_INFUSIONS } from "./armor_data.js";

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

/** The forged armor a player wears: [{ slot, item, quality, infusions }]. */
function forgedPieces(player) {
  const eq = player.getComponent?.("minecraft:equippable");
  if (!eq) return [];
  const out = [];
  for (const slot of SLOTS) {
    let item;
    try { item = eq.getEquipment(slot); } catch { continue; }
    if (!item || !item.typeId.startsWith("ponce:")) continue; // forged armor and the (infused) Regalia
    let infusions = [];
    try { infusions = JSON.parse(item.getDynamicProperty?.("ponce:infusions") ?? "[]"); } catch { /* none */ }
    out.push({ slot, item, quality: item.getDynamicProperty?.("ponce:quality"), infusions: infusions.map((id) => ARMOR_INFUSIONS[id]).filter(Boolean) });
  }
  return { eq, pieces: out };
}

/** Share of each hit absorbed by the player's forged armor: Fine/Masterwork quality plus guard infusions. */
export function forgedArmorGuard(player) {
  const { pieces = [] } = forgedPieces(player);
  return pieces.reduce((g, p) => g + (ARMOR_QUALITY_GUARD[p.quality] ?? 0) + p.infusions.reduce((n, i) => n + (i.guard ?? 0), 0), 0);
}

/** Chance to slip a hit entirely (the Yokai Soul's Spirit Veil, unique armor only). */
export function armorEvade(player) {
  const { pieces = [] } = forgedPieces(player);
  return pieces.reduce((t, p) => t + p.infusions.reduce((n, i) => n + (i.evade ?? 0), 0), 0);
}

/** Share of a blow's damage reflected back at the attacker by thorns infusions. */
export function forgedArmorThorns(player) {
  const { pieces = [] } = forgedPieces(player);
  return pieces.reduce((t, p) => t + p.infusions.reduce((n, i) => n + (i.thorns ?? 0), 0), 0);
}

/** Durability infusions: each piece undoes a share of its wear (durability 0.3 = wears ~30% slower). */
function slowWear(player, rand = Math.random) {
  const { eq, pieces = [] } = forgedPieces(player);
  for (const p of pieces) {
    const d = p.infusions.reduce((n, i) => n + (i.durability ?? 0), 0);
    if (d <= 0 || rand() >= d / (1 + d)) continue;
    const dur = p.item.getComponent?.("minecraft:durability");
    if (!dur || dur.damage <= 0) continue;
    dur.damage = Math.max(0, dur.damage - 1);
    try { eq.setEquipment(p.slot, p.item); } catch { /* ignore */ }
  }
}

export function registerArmor() {
  system.runInterval(applySetEffects, 20);
  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (hurtEntity?.typeId !== "minecraft:player" || !hurtEntity.isValid) return;
    // Well-forged armor softens the blow (the damage has landed, so give that share back)
    const h = hurtEntity.getComponent("minecraft:health");
    // Spirit Veil: sometimes the blow passes straight through you
    const evade = armorEvade(hurtEntity);
    const veiled = evade > 0 && h && h.currentValue > 0 && Math.random() < evade;
    if (veiled) {
      h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + damage));
      hurtEntity.onScreenDisplay?.setActionBar("§b~ Spirit Veil ~ §7the blow passes through you");
      try { hurtEntity.dimension.spawnParticle("minecraft:soul_particle", hurtEntity.location); } catch { /* ignore */ }
    }
    const guard = veiled ? 0 : forgedArmorGuard(hurtEntity);
    if (guard > 0 && h && h.currentValue > 0) h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + damage * guard));
    // Thorns: a share of the blow goes back at whoever struck
    const attacker = damageSource?.damagingEntity;
    const thorns = forgedArmorThorns(hurtEntity);
    if (thorns > 0 && attacker?.isValid && attacker.typeId !== "minecraft:player" && damageSource?.cause === "entityAttack") {
      try { attacker.applyDamage(Math.max(0.5, damage * thorns), { cause: EntityDamageCause.thorns ?? EntityDamageCause.magic, damagingEntity: hurtEntity }); } catch { /* ignore */ }
    }
    slowWear(hurtEntity);
    spiritWard(hurtEntity);
  });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => wardReadyAt.delete(playerId));
}

export { slowWear };
