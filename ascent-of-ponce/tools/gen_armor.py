#!/usr/bin/env python3
"""Generates forged armor: a helmet, chestplate, leggings and boots for each of the five metals
(Ember Copper, Ironheart, Glimmer Silver, Stormsteel, Tamahagane). Armor is forged at the
Smithing Forge with the same heat / shape / quench work as weapons (forging.js); quality
then matters: Crude pieces start worn, Fine and Masterwork pieces soften every hit (armor.js).

Writes the items, worn textures (standard armor layers), icons, attachables, and
behavior_pack/scripts/armor_data.js (ARMOR_DEFS), which the forge and menus read.

Run from the add-on folder:  python3 tools/gen_armor.py
"""
import json
import os
import random
from PIL import Image

BP, RP = "behavior_pack", "resource_pack"
random.seed(909)

# key, set name, tier, Smithing, ingot, extra fitting, protection [head, chest, legs, feet], durability factor, xp, colors (base, light, dark), text color
METALS = [
    ("copper", "Ember Copper", 1, 1, "ponce:ember_copper_ingot", None, [1, 3, 2, 1], 9, 20,
     ((196, 110, 60), (236, 160, 100), (120, 64, 34)), "6"),
    ("ironheart", "Ironheart", 2, 4, "ponce:ironheart_ingot", None, [2, 5, 4, 1], 15, 40,
     ((150, 110, 104), (196, 160, 150), (90, 56, 52)), "f"),
    ("silver", "Glimmer Silver", 3, 10, "ponce:glimmer_silver_ingot", "ponce:ironheart_ingot", [2, 6, 5, 2], 22, 70,
     ((205, 212, 228), (248, 250, 255), (130, 136, 156)), "b"),
    ("stormsteel", "Stormsteel", 4, 16, "ponce:stormsteel_ingot", "ponce:glimmer_silver_ingot", [3, 7, 6, 3], 30, 120,
     ((96, 132, 176), (196, 236, 255), (52, 72, 104)), "3"),
    ("tamahagane", "Tamahagane", 5, 22, "ponce:tamahagane_ingot", "ponce:stormsteel_ingot", [3, 8, 6, 3], 38, 180,
     ((70, 72, 86), (236, 240, 248), (34, 34, 44)), "8"),
]
# Armor infusions: monster drops added at the forge. Stats only, never abilities:
#   guard       share of every hit the piece takes off (on top of its armor points)
#   thorns      share of a blow's damage reflected back at the attacker
#   durability  the piece wears slower (a share of its wear is undone)
#   evade       chance to slip a hit entirely (Spirit Veil, Kelpie Mane, Nixie Tear)
# uniqueOnly: bound only into unique armor at the Infusion Table, never at the forge
ARMOR_INFUSIONS = {
    # Floor 1
    "ponce:boar_hide": {"name": "Hide Lining", "cost": 2, "durability": 0.3},
    "ponce:moss_clump": {"name": "Moss Padding", "cost": 3, "guard": 0.01, "durability": 0.15},
    "ponce:thorn_quill": {"name": "Quill Spikes", "cost": 3, "thorns": 0.1},
    "ponce:boar_tusk": {"name": "Tusk Studs", "cost": 2, "thorns": 0.08},
    "ponce:golemite_core": {"name": "Stone Core", "cost": 1, "guard": 0.03},
    "ponce:boar_king_crest": {"name": "King's Crest", "cost": 1, "guard": 0.02, "thorns": 0.05},
    # Floor 2
    "ponce:frog_skin": {"name": "Frogskin Seal", "cost": 3, "durability": 0.25},
    "ponce:gator_hide": {"name": "Gator Plating", "cost": 2, "guard": 0.02, "durability": 0.3},
    "ponce:gator_tooth": {"name": "Gator Teeth", "cost": 2, "thorns": 0.1},
    "ponce:hydra_scale": {"name": "Hydra Scale", "cost": 2, "guard": 0.03, "durability": 0.4},
    "ponce:hydra_fang": {"name": "Hydra Fangs", "cost": 1, "thorns": 0.15},
    # Floor 3
    "ponce:highland_hide": {"name": "Highland Lining", "cost": 3, "guard": 0.01, "durability": 0.35},
    "ponce:lizard_scale": {"name": "Lizard Scales", "cost": 2, "guard": 0.02},
    "ponce:bull_horn": {"name": "Horn Spikes", "cost": 2, "thorns": 0.1},
    "ponce:thunder_horn": {"name": "Thunder Horn", "cost": 1, "guard": 0.03, "thorns": 0.1},
    # Floor 4
    "ponce:frost_pelt": {"name": "Frost Pelt", "cost": 3, "guard": 0.01, "durability": 0.3},
    "ponce:glacier_shell": {"name": "Glacier Shell", "cost": 2, "guard": 0.03},
    "ponce:troll_tusk": {"name": "Troll Tusks", "cost": 1, "thorns": 0.12},
    "ponce:frozen_heart": {"name": "Frozen Heart", "cost": 1, "guard": 0.04},
    # Floor 5
    "ponce:tanuki_leaf": {"name": "Tanuki Leaf", "cost": 3, "guard": 0.02, "durability": 0.3},
    "ponce:sickle_claw": {"name": "Sickle Edges", "cost": 2, "thorns": 0.1},
    "ponce:kappa_scale": {"name": "Kappa Scale", "cost": 1, "guard": 0.04, "durability": 0.4},
    "ponce:oni_horn": {"name": "Oni Horn", "cost": 1, "guard": 0.03, "thorns": 0.15},
    # Floor 7
    "ponce:dust_pelt": {"name": "Dust Pelt", "cost": 3, "guard": 0.01, "durability": 0.3},
    "ponce:viper_scale": {"name": "Viper Scales", "cost": 2, "guard": 0.02, "durability": 0.2},
    "ponce:jackal_fang": {"name": "Jackal Fangs", "cost": 2, "thorns": 0.1},
    "ponce:tortoise_shell": {"name": "Tortoise Shell", "cost": 2, "guard": 0.04, "durability": 0.3},
    "ponce:chitin_plate": {"name": "Chitin Plating", "cost": 2, "guard": 0.04, "durability": 0.4},
    "ponce:tyrant_stinger": {"name": "Tyrant's Stinger", "cost": 1, "guard": 0.03, "thorns": 0.18},
    # Floor 8
    "ponce:eel_skin": {"name": "Eel Skin Lining", "cost": 3, "guard": 0.01, "durability": 0.35},
    "ponce:kelpie_mane": {"name": "Kelpie Mane", "cost": 2, "evade": 0.03},
    "ponce:nixie_tear": {"name": "Nixie Tear", "cost": 2, "evade": 0.03, "guard": 0.01},
    "ponce:drowned_plate": {"name": "Drowned Plate", "cost": 2, "guard": 0.05, "durability": 0.3},
    "ponce:serpent_scale": {"name": "Serpent Scales", "cost": 2, "guard": 0.04, "durability": 0.5},
    "ponce:serpent_fang": {"name": "Serpent's Fang", "cost": 1, "guard": 0.03, "thorns": 0.2},
    # The Yokai Soul: the Infusion Table's fuel, and an infusion of its own for unique armor
    "ponce:yokai_soul": {"name": "Spirit Veil", "cost": 1, "evade": 0.08, "guard": 0.02, "uniqueOnly": True},
}
SLOTS = {1: 1, 2: 1, 3: 2, 4: 2, 5: 3}  # infusion slots per metal tier

# piece, display, slot, wearable slot, enchant slot, geometry, parent variable, layer, ingots, durability multiplier, xp weight
PIECES = [
    ("helmet", "Helmet", "head", "slot.armor.head", "armor_head", "helmet", "helmet_layer_visible", 1, 3, 11, 1.0),
    ("chestplate", "Chestplate", "chest", "slot.armor.chest", "armor_torso", "chestplate", "chest_layer_visible", 1, 5, 16, 1.4),
    ("leggings", "Leggings", "legs", "slot.armor.legs", "armor_legs", "leggings", "leg_layer_visible", 2, 4, 15, 1.2),
    ("boots", "Boots", "feet", "slot.armor.feet", "armor_feet", "boots", "boot_layer_visible", 1, 2, 13, 0.8),
]


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


def jitter(c, n=10):
    d = random.randint(-n, n)
    return tuple(max(0, min(255, v + d)) for v in c[:3]) + (255,)


def fill(img, x, y, w, h, c, n=10):
    for j in range(y, y + h):
        for i in range(x, x + w):
            if 0 <= i < img.width and 0 <= j < img.height:
                img.putpixel((i, j), jitter(c, n))


def faces(u, v, w, h, d):
    return {"top": (u + d, v, w, d), "bottom": (u + d + w, v, w, d), "right": (u, v + d, d, h),
            "front": (u + d, v + d, w, h), "left": (u + d + w, v + d, d, h), "back": (u + 2 * d + w, v + d, w, h)}


def plate(img, uv, size, base, light, dark):
    """An armor box in the standard skin/armor UV layout: plates with a light rim and dark rivets."""
    for name, (x, y, w, h) in faces(*uv, *size).items():
        fill(img, x, y, w, h, light if name == "top" else base)
        for i in range(w):  # rims
            img.putpixel((x + i, y), jitter(light, 6))
            if h > 1:
                img.putpixel((x + i, y + h - 1), jitter(dark, 6))
        if w > 3 and h > 3:
            img.putpixel((x + 1, y + 1), dark + (255,))
            img.putpixel((x + w - 2, y + 1), dark + (255,))


def layers(key, base, light, dark):
    l1 = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    plate(l1, (0, 0), (8, 8, 8), base, light, dark)  # helmet
    for x in range(9, 15):  # a visor slit on the front
        l1.putpixel((x, 12), dark + (255,))
    plate(l1, (16, 16), (8, 12, 4), base, light, dark)  # chest
    plate(l1, (40, 16), (4, 12, 4), base, light, dark)  # arms (pauldrons)
    plate(l1, (0, 16), (4, 12, 4), base, light, dark)  # boots (lower legs)
    l2 = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    plate(l2, (0, 16), (4, 12, 4), base, light, dark)  # leggings
    plate(l2, (16, 16), (8, 12, 4), base, light, dark)  # belt / hips
    os.makedirs(f"{RP}/textures/models/armor", exist_ok=True)
    l1.save(f"{RP}/textures/models/armor/{key}_1.png")
    l2.save(f"{RP}/textures/models/armor/{key}_2.png")


def icon(piece, base, light, dark):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    shapes = {
        "helmet": [(3, 3, 10, 3), (2, 6, 12, 4), (2, 10, 3, 3), (11, 10, 3, 3)],
        "chestplate": [(2, 2, 4, 3), (10, 2, 4, 3), (3, 4, 10, 10)],
        "leggings": [(3, 2, 10, 4), (3, 6, 4, 8), (9, 6, 4, 8)],
        "boots": [(2, 7, 4, 6), (10, 7, 4, 6), (1, 12, 5, 2), (10, 12, 5, 2)],
    }
    for x, y, w, h in shapes[piece]:
        fill(img, x, y, w, h, base, 8)
    for x, y, w, h in shapes[piece][:1]:
        for i in range(w):
            img.putpixel((x + i, y), jitter(light, 4))
    if piece == "helmet":
        for x in range(4, 12):
            img.putpixel((x, 8), dark + (255,))
    os.makedirs(f"{RP}/textures/items/armor", exist_ok=True)
    return img


def main():
    defs, textures = {}, {}
    langp = f"{RP}/texts/en_US.lang"
    for key, set_name, tier, smithing, ingot, extra, prot, dur_k, xp, (base, light, dark), color in METALS:
        layers(key, base, light, dark)
        for i, (piece, label, slot, wslot, ench, geo, var, layer, ingots, dur_m, xp_w) in enumerate(PIECES):
            ident = f"ponce:{key}_{piece}"
            name = f"{set_name} {label}"
            durability = dur_k * dur_m
            mats = [{"item": ingot, "count": ingots}] + ([{"item": extra, "count": 1}] if extra else [])
            icon(piece, base, light, dark).save(f"{RP}/textures/items/armor/{key}_{piece}.png")
            textures[f"ponce_{key}_{piece}"] = {"textures": f"textures/items/armor/{key}_{piece}"}
            write_json(f"{BP}/items/armor/{key}_{piece}.json", {"format_version": "1.21.40", "minecraft:item": {
                "description": {"identifier": ident, "menu_category": {"category": "equipment"}},
                "components": {
                    "minecraft:icon": f"ponce_{key}_{piece}",
                    "minecraft:display_name": {"value": f"§{color}{name}"},
                    "minecraft:max_stack_size": 1,
                    "minecraft:wearable": {"slot": wslot, "protection": prot[i]},
                    "minecraft:durability": {"max_durability": durability},
                    "minecraft:enchantable": {"slot": ench, "value": 10 + tier * 2},
                    "minecraft:repairable": {"repair_items": [{"items": [ingot], "repair_amount": durability // 3}]},
                    "minecraft:tags": {"tags": ["ponce:armor", f"ponce:armor_tier_{tier}", f"ponce:armor_{slot}"]},
                }}})
            write_json(f"{RP}/attachables/{key}_{piece}.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {
                "identifier": ident,
                "materials": {"default": "armor", "enchanted": "armor_enchanted"},
                "textures": {"default": f"textures/models/armor/{key}_{layer}", "enchanted": "textures/misc/enchanted_item_glint"},
                "geometry": {"default": f"geometry.humanoid.armor.{geo}"},
                "scripts": {"parent_setup": f"variable.{var} = 0.0;"},
                "render_controllers": ["controller.render.armor"],
            }}})
            defs[ident] = {"name": name, "kind": "armor", "type": piece, "slot": slot, "set": set_name, "tier": tier,
                           "protection": prot[i], "durability": durability,
                           "forge": {"smithing": smithing, "xp": round(xp * xp_w), "slots": SLOTS[tier], "materials": mats}}

    path = f"{RP}/textures/item_texture.json"
    data = json.load(open(path))
    data["texture_data"].update(textures)
    write_json(path, data)
    with open(f"{BP}/scripts/armor_data.js", "w") as f:
        f.write("// Generated by tools/gen_armor.py. Edit the generator, not this file.\n\n")
        f.write("export const ARMOR_DEFS = " + json.dumps(defs, indent=2) + ";\n\n")
        f.write("export const ARMOR_INFUSIONS = " + json.dumps(ARMOR_INFUSIONS, indent=2) + ";\n")
    print(f"Generated {len(defs)} armor pieces.")


if __name__ == "__main__":
    main()
