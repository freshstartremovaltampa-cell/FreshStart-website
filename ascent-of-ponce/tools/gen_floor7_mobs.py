#!/usr/bin/env python3
"""Generates the Floor 7 (Canyon Badlands) creatures: Dust Jackal, Sand Viper,
Carrion Vulture, Mesa Tortoise, and the guardian Venomaw, the Sand Tyrant (a
giant scorpion). Also their drops, the Scorpion Idol that summons the guardian,
and lang entries.

Run from the add-on folder after gen_mobs.py:  python3 tools/gen_floor7_mobs.py
Floor 7 mobs have no natural spawn rules: the floor's spawner places them.
"""
import json
import os
import random
import sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_mobs as m  # noqa: E402  (shared helpers)
from gen_floor2_mobs import entity_files, save, swing  # noqa: E402

BP, RP = m.BP, m.RP
random.seed(707)
cube, paint_box, fill, blob, eyes, write_json = m.cube, m.paint_box, m.fill, m.blob, m.eyes, m.write_json

SAND, RUST, BONE = (214, 170, 110), (170, 84, 50), (236, 226, 200)


def walker_anims(name, amp=45):
    bones = {"leg0": {"rotation": [swing(amp), 0, 0]}, "leg3": {"rotation": [swing(amp), 0, 0]},
             "leg1": {"rotation": [f"-{swing(amp)}", 0, 0]}, "leg2": {"rotation": [f"-{swing(amp)}", 0, 0]},
             "head": {"rotation": ["math.sin(query.anim_time * 60) * 3", 0, 0]}}
    return {f"animation.ponce.{name}.walk": {"loop": True, "bones": bones}}


# ================================================================ DUST JACKAL (Lv 34)

def dust_jackal():
    ident, name = "ponce:dust_jackal", "dust_jackal"
    comps = m.base_components(["jackal", "monster"], hp=110, damage=11, speed=0.34, box=(0.8, 0.9), loot=name)
    comps.update({
        "minecraft:behavior.hurt_by_target": {"priority": 1, "alert_same_type": True},  # hunts in packs
        "minecraft:behavior.leap_at_target": {"priority": 2, "yd": 0.4, "must_be_on_ground": True},
        "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.5, "track_target": True, "cooldown_time": 1.0},
        **m.hostile_to_players(18),
    })
    legs = [("leg0", [-3, 0, -5], [0, 20]), ("leg1", [1, 0, -5], [8, 20]), ("leg2", [-3, 0, 4], [16, 20]), ("leg3", [1, 0, 4], [24, 20])]
    bones = [
        {"name": "body", "pivot": [0, 8, 0], "cubes": [cube([-3, 6, -6], [6, 5, 12], [0, 0]), cube([-1, 8, 6], [2, 2, 6], [36, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 10, -6], "cubes": [
            cube([-2.5, 8, -10], [5, 5, 4], [36, 10]), cube([-1, 8, -13], [2, 2, 3], [36, 22]),
            cube([-2.5, 13, -8], [1, 4, 1], [48, 22]), cube([1.5, 13, -8], [1, 4, 1], [52, 22])]},  # tall ears
    ] + [{"name": n, "parent": "body", "pivot": [o[0] + 1, 6, o[2] + 1], "cubes": [cube(o, [2, 6, 2], uv)]} for n, o, uv in legs]

    def paint(img):
        fur, dark = (196, 150, 96), (120, 86, 56)
        paint_box(img, (0, 0), (6, 5, 12), {"default": fur, "top": dark}, noise=14)
        paint_box(img, (36, 0), (2, 2, 6), {"default": dark}, noise=10)
        paint_box(img, (36, 10), (5, 5, 4), {"default": fur, "top": dark}, noise=12)
        paint_box(img, (36, 22), (2, 2, 3), {"default": BONE}, noise=8)
        for uv in ((48, 22), (52, 22)):
            paint_box(img, uv, (1, 4, 1), {"default": dark}, noise=8)
        for _, _, uv in legs:
            paint_box(img, uv, (2, 6, 2), {"default": fur, "bottom": dark}, noise=10)
        eyes(img, 41, 15, 2, (240, 190, 40, 255))

    entity_files(ident, name, comps, bones, (64, 32), paint, walker_anims(name, 50), None, ("#C49660", "#785638"),
                 loot_table=m.loot(("ponce:dust_pelt", 1, 2, 1), ("ponce:jackal_fang", 0, 1, 1)), bounds=(1.5, 1.4))
    m.drop_item("dust_pelt", "§6Dust Pelt", lambda img: (fill(img, 3, 3, 10, 10, (196, 150, 96, 255), noise=16),
                                                       [img.putpixel((x, random.randint(3, 12)), (120, 86, 56, 255)) for x in range(3, 13, 2)]))

    def fang(img):
        for i, (x, y) in enumerate([(6, 3), (6, 4), (7, 5), (7, 6), (7, 7), (8, 8), (8, 9), (8, 10), (9, 11), (9, 12)]):
            img.putpixel((x, y), BONE + (255,))
            img.putpixel((x + 1, y), (196, 186, 160, 255) if i < 8 else BONE + (255,))
    m.drop_item("jackal_fang", "§fJackal Fang", fang)


# ================================================================ SAND VIPER (Lv 35)

def sand_viper():
    ident, name = "ponce:sand_viper", "sand_viper"
    comps = m.base_components(["viper", "monster"], hp=90, damage=10, speed=0.28, box=(0.8, 0.5), loot=name)
    comps.update({
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.leap_at_target": {"priority": 2, "yd": 0.3, "must_be_on_ground": True},  # it lunges
        "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.4, "track_target": True, "cooldown_time": 1.4},
        **m.hostile_to_players(12),
    })
    segs = [("seg0", 0, [0, 0]), ("seg1", 5, [0, 8]), ("seg2", 10, [0, 16]), ("seg3", 15, [0, 24])]
    bones = [{"name": "body", "pivot": [0, 1, 0], "cubes": []},
             {"name": "head", "parent": "body", "pivot": [0, 2, -6], "cubes": [cube([-2, 0, -10], [4, 3, 4], [32, 0]), cube([-1.5, 0, -12], [3, 2, 2], [32, 8])]}]
    parent = "body"
    for sname, z, uv in segs:
        w = 3 if z < 10 else 2
        bones.append({"name": sname, "parent": parent, "pivot": [0, 1, z - 6], "cubes": [cube([-w / 2, 0, z - 6], [w, 2, 5], uv)]})
        parent = sname

    def paint(img):
        for _, z, uv in segs:
            w = 3 if z < 10 else 2
            paint_box(img, uv, (w, 2, 5), {"default": SAND, "top": RUST}, noise=12)
            px = img.load()
            for x in range(uv[0] + 5, uv[0] + 5 + w):  # dark diamonds down the back
                px[x, uv[1] + 2] = (90, 50, 30, 255)
        paint_box(img, (32, 0), (4, 3, 4), {"default": SAND, "top": RUST}, noise=10)
        paint_box(img, (32, 8), (3, 2, 2), {"default": SAND}, noise=8)
        eyes(img, 36, 6, 2, (230, 40, 40, 255))

    slither = {s: {"rotation": [0, f"math.sin(query.anim_time * 400 + {i * 60}) * 18", 0]} for i, (s, _, _) in enumerate(segs)}
    anims = {f"animation.ponce.{name}.slither": {"loop": True, "bones": {
        **slither, "head": {"rotation": [0, "math.sin(query.anim_time * 400 - 60) * 10", 0]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#D6AA6E", "#AA5432"),
                 loot_table=m.loot(("ponce:viper_venom", 1, 1, 0.6), ("ponce:viper_scale", 1, 2, 1)), bounds=(1.5, 1))
    m.drop_item("viper_venom", "§aViper Venom", lambda img: (blob(img, 7.5, 9, 4, 4.5, (120, 210, 70, 230), noise=10),
                                                           fill(img, 6, 2, 3, 4, (200, 200, 190, 255), noise=6)))
    m.drop_item("viper_scale", "§6Viper Scale", lambda img: (blob(img, 7.5, 7.5, 5, 4, SAND + (255,), noise=12),
                                                           [img.putpixel((x, 7), (90, 50, 30, 255)) for x in range(4, 12, 2)]))


# ================================================================ CARRION VULTURE (Lv 36)

def carrion_vulture():
    ident, name = "ponce:carrion_vulture", "carrion_vulture"
    comps = m.base_components(["vulture", "monster"], hp=85, damage=9, speed=0.3, box=(0.9, 0.7), loot=name)
    for k in ("minecraft:movement.basic", "minecraft:navigation.walk", "minecraft:jump.static",
              "minecraft:behavior.random_stroll", "minecraft:behavior.float"):
        comps.pop(k)
    comps.update({
        "minecraft:can_fly": {}, "minecraft:movement.hover": {}, "minecraft:flying_speed": {"value": 0.2},
        "minecraft:navigation.hover": {"can_path_over_water": True, "can_sink": False, "can_path_from_air": True},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.8, "track_target": True, "cooldown_time": 1.8},
        **m.hostile_to_players(20),
        "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 14, "y_dist": 6, "y_offset": 2, "interval": 1, "hover_height": [6, 12]},
    })
    bones = [
        {"name": "body", "pivot": [0, 8, 0], "cubes": [cube([-2.5, 6, -3], [5, 4, 8], [0, 0]), cube([-2, 7, 5], [4, 0, 4], [34, 26])]},
        {"name": "head", "parent": "body", "pivot": [0, 9, -3], "cubes": [
            cube([-1, 9, -6], [2, 2, 3], [26, 0]),  # bald head on a long neck
            cube([-0.5, 8.5, -7.5], [1, 1.5, 2], [36, 0]),
            cube([-2, 7.5, -3.5], [4, 2, 1], [26, 6])]},  # ruff
        {"name": "wing_l", "parent": "body", "pivot": [-2.5, 9, 0], "cubes": [cube([-12.5, 9, -2], [10, 0, 6], [0, 13])]},
        {"name": "wing_r", "parent": "body", "pivot": [2.5, 9, 0], "cubes": [cube([2.5, 9, -2], [10, 0, 6], [0, 20])]},
    ]

    def paint(img):
        black, ruff, skin = (46, 38, 36), (200, 190, 176), (200, 120, 110)
        paint_box(img, (0, 0), (5, 4, 8), {"default": black}, noise=10)
        paint_box(img, (26, 0), (2, 2, 3), {"default": skin}, noise=8)
        paint_box(img, (36, 0), (1, 2, 2), {"default": (220, 210, 160)}, noise=4)
        paint_box(img, (26, 6), (4, 2, 1), {"default": ruff}, noise=10)
        for v in (13, 20):
            fill(img, 0, v, 32, 6, black, noise=10)
            for x in range(0, 32, 3):
                img.putpixel((x, v + 5), (90, 80, 76, 255))
        fill(img, 34, 26, 16, 4, black, noise=8)
        img.putpixel((29, 4), (230, 60, 30, 255))

    flap = "math.sin(query.anim_time * 300) * 18"  # slow, heavy wingbeats
    anims = {f"animation.ponce.{name}.fly": {"loop": True, "bones": {
        "wing_l": {"rotation": [0, 0, flap]}, "wing_r": {"rotation": [0, 0, f"-{flap}"]},
        "body": {"position": [0, "math.sin(query.anim_time * 90) * 0.8", 0]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#2E2624", "#C8BEB0"),
                 loot_table=m.loot(("ponce:vulture_feather", 1, 2, 1)), bounds=(2.5, 1))

    def feather(img):
        for i in range(10):
            img.putpixel((3 + i, 12 - i), (46, 38, 36, 255))
            if i > 1:
                img.putpixel((4 + i, 12 - i), (80, 70, 66, 255))
                img.putpixel((3 + i, 11 - i), (80, 70, 66, 255))
        img.putpixel((12, 3), (200, 190, 176, 255))
    m.drop_item("vulture_feather", "§8Vulture Feather", feather)


# ================================================================ MESA TORTOISE (Lv 37)

def mesa_tortoise():
    ident, name = "ponce:mesa_tortoise", "mesa_tortoise"
    comps = m.base_components(["tortoise", "monster"], hp=260, damage=15, speed=0.16, box=(1.6, 1.4), loot=name)
    comps.update({
        # A sandstone shell: most blows glance off (the script also checks this); blunt weapons crack it
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.4, "track_target": True, "cooldown_time": 2.4},
        **m.hostile_to_players(10),
    })
    comps["minecraft:type_family"]["family"].append("ponce_armored")
    legs = [("leg0", [-7, 0, -6], [0, 40]), ("leg1", [4, 0, -6], [12, 40]), ("leg2", [-7, 0, 4], [24, 40]), ("leg3", [4, 0, 4], [36, 40])]
    bones = [
        {"name": "body", "pivot": [0, 6, 0], "cubes": [
            cube([-8, 4, -8], [16, 8, 16], [0, 0]),  # the shell, banded like the mesas
            cube([-6, 12, -6], [12, 3, 12], [64, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 7, -8], "cubes": [cube([-2.5, 4, -13], [5, 5, 5], [64, 16])]},
    ] + [{"name": n, "parent": "body", "pivot": [o[0] + 1.5, 5, o[2] + 1.5], "cubes": [cube(o, [3, 5, 3], uv)]} for n, o, uv in legs]

    def paint(img):
        bands = [(186, 100, 60), (210, 150, 100), (160, 80, 50), (220, 190, 140)]
        paint_box(img, (0, 0), (16, 8, 16), {"default": bands[0], "top": bands[3]}, noise=10)
        px = img.load()
        for y in range(16, 24):  # horizontal bands across the shell's sides
            for x in range(0, 64):
                px[x, y] = m.jitter(bands[(y - 16) // 2 % 4], 8)
        paint_box(img, (64, 0), (12, 3, 12), {"default": bands[1], "top": bands[3]}, noise=10)
        paint_box(img, (64, 16), (5, 5, 5), {"default": (130, 120, 96)}, noise=10)
        for _, _, uv in legs:
            paint_box(img, uv, (3, 5, 3), {"default": (130, 120, 96)}, noise=10)
        eyes(img, 70, 23, 2, (20, 20, 20, 255))

    entity_files(ident, name, comps, bones, (128, 64), paint, walker_anims(name, 25), None, ("#BA643C", "#DCBE8C"),
                 loot_table=m.loot(("ponce:tortoise_shell", 1, 1, 1), ("minecraft:red_sand", 1, 3, 1)), bounds=(2.5, 2))
    m.drop_item("tortoise_shell", "§6Tortoise Shell", lambda img: (
        blob(img, 7.5, 8, 6, 5, (186, 100, 60, 255), noise=8),
        [img.putpixel((x, y), (220, 190, 140, 255)) for y in (6, 9) for x in range(3, 13) if ((x - 7.5) / 6) ** 2 + ((y - 8) / 5) ** 2 <= 1]))


# ================================================================ VENOMAW, THE SAND TYRANT (Floor 7 guardian)

SCORP_LEGS = [(f"leg{i}", side, z) for i, (side, z) in enumerate([(1, -7), (1, -3), (1, 1), (1, 5), (-1, -7), (-1, -3), (-1, 1), (-1, 5)])]
TAIL = [("tail1", 8, [5, 4, 6], 20, [0, 36]), ("tail2", 14, [4, 4, 6], 40, [24, 36]), ("tail3", 20, [4, 4, 5], 45, [46, 36]),
        ("tail4", 25, [3, 3, 5], 40, [66, 36])]


def venomaw():
    """A giant scorpion. ponce:pose 1 raise (tail cocked to strike), 2 stuck (tail buried after a strike:
    its weak point is open), 3 burrow (sunk under the sand), 4 snap (claws thrown open)."""
    ident, name = "ponce:venomaw", "venomaw"
    comps = m.base_components(["scorpion", "monster", "ponce_boss"], hp=4800, damage=16, speed=0.24, box=(3.0, 2.0), loot=name)
    for k in ("minecraft:despawn", "minecraft:behavior.random_stroll", "minecraft:pushable", "minecraft:behavior.look_at_player"):
        comps.pop(k)
    comps.update({
        "minecraft:scale": {"value": 2.2},
        "minecraft:boss": {"should_darken_sky": True, "hud_range": 48},
        "minecraft:persistent": {},
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}, {"cause": "suffocation", "deals_damage": "no"},
                                                 {"cause": "magic", "deals_damage": "no"}]},
        "minecraft:experience_reward": {"on_death": "220"},
        "minecraft:follow_range": {"value": 40, "max": 40},
        "minecraft:fire_immune": {},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.2, "track_target": True, "cooldown_time": 1.8},
        "minecraft:behavior.nearest_attackable_target": {
            "priority": 3, "must_see": False, "reselect_targets": True, "within_radius": 32, "entity_types": m.PLAYER_TARGET},
        "minecraft:behavior.look_at_player": {"priority": 4, "look_distance": 32},
    })
    comps["minecraft:type_family"]["family"].append("ponce_armored")
    groups = {"ponce:enraged": {"minecraft:attack": {"damage": 21}, "minecraft:movement": {"value": 0.3}}}
    events = {"ponce:enrage": {"add": {"component_groups": ["ponce:enraged"]}}}
    ent = m.bp_entity(ident, comps, groups, events)
    ent["minecraft:entity"]["description"]["properties"] = {"ponce:pose": {"type": "int", "range": [0, 4], "default": 0, "client_sync": True}}
    write_json(f"{BP}/entities/{name}.json", ent)
    write_json(f"{BP}/loot_tables/entities/{name}.json", m.loot(
        ("ponce:tyrant_stinger", 1, 1, 1), ("ponce:chitin_plate", 3, 5, 1), ("ponce:viper_venom", 2, 4, 1), ("ponce:raw_tamahagane", 2, 4, 1)))

    bones = [
        {"name": "body", "pivot": [0, 6, 0], "cubes": [cube([-6, 4, -8], [12, 5, 16], [0, 0]), cube([-4, 9, -6], [8, 1, 12], [0, 22])]},
        {"name": "head", "parent": "body", "pivot": [0, 6, -8], "cubes": [cube([-4, 4, -12], [8, 4, 4], [58, 0])]},
        {"name": "claw_l", "parent": "body", "pivot": [7, 6, -9], "rotation": [0, -15, 0], "cubes": [
            cube([6, 5, -16], [3, 3, 8], [84, 0]), cube([5.5, 4, -23], [5, 4, 7], [84, 12])]},
        {"name": "claw_r", "parent": "body", "pivot": [-7, 6, -9], "rotation": [0, 15, 0], "cubes": [
            cube([-9, 5, -16], [3, 3, 8], [106, 0]), cube([-10.5, 4, -23], [5, 4, 7], [104, 24])]},
    ]
    parent = "body"
    for tname, z, size, rot, uv in TAIL:
        bones.append({"name": tname, "parent": parent, "pivot": [0, 7, z], "rotation": [rot, 0, 0],
                      "cubes": [cube([-size[0] / 2, 7 - size[1] / 2, z], size, uv)]})
        parent = tname
    bones.append({"name": "stinger", "parent": "tail4", "pivot": [0, 7, 30], "rotation": [35, 0, 0], "cubes": [
        cube([-1.5, 5.5, 30], [3, 3, 3], [84, 36]), cube([-0.5, 6.5, 33], [1, 1, 3], [96, 36])]})
    for i, (lname, side, z) in enumerate(SCORP_LEGS):
        x = 6 if side > 0 else -8
        bones.append({"name": lname, "parent": "body", "pivot": [x + 1, 6, z + 1], "rotation": [0, 0, -35 * side],
                      "cubes": [cube([x, 0, z], [2, 7, 2], [i * 8, 48])]})

    img = Image.new("RGBA", (128, 64), (0, 0, 0, 0))
    shell, dark, belly, venom = (150, 58, 34), (96, 34, 22), (200, 140, 90), (150, 230, 70)
    paint_box(img, (0, 0), (12, 5, 16), {"default": shell, "top": shell, "bottom": belly}, noise=12)
    px = img.load()
    for y in range(0, 16):  # plated segments across the back
        if y % 4 == 0:
            for x in range(16, 28):
                px[x, y] = m.jitter(dark, 6)
    paint_box(img, (0, 22), (8, 1, 12), {"default": dark}, noise=10)
    paint_box(img, (58, 0), (8, 4, 4), {"default": shell, "top": dark}, noise=10)
    for x in (62, 64, 67, 69):  # a row of small eyes
        px[x, 5] = (240, 220, 60, 255)
    for uv, size in (((84, 0), (3, 3, 8)), ((106, 0), (3, 3, 8)), ((84, 12), (5, 4, 7)), ((104, 24), (5, 4, 7))):
        paint_box(img, uv, size, {"default": shell, "top": dark}, noise=12)
    for _, _, size, _, uv in TAIL:
        paint_box(img, uv, tuple(size), {"default": shell, "top": dark, "bottom": belly}, noise=10)
    paint_box(img, (84, 36), (3, 3, 3), {"default": venom}, noise=12)  # the venom bulb glows green
    paint_box(img, (96, 36), (1, 1, 3), {"default": (30, 24, 20)}, noise=4)
    for i in range(8):
        paint_box(img, (i * 8, 48), (2, 7, 2), {"default": dark, "bottom": (40, 20, 14)}, noise=8)
    save(img, f"{RP}/textures/entity/{name}.png")
    write_json(f"{RP}/models/entity/{name}.geo.json", m.geometry(f"geometry.ponce.{name}", 128, 64, bones, bounds=(8, 6)))

    walk = {lname: {"rotation": [f"{'-' if i % 2 else ''}{swing(25, 60)}", 0, 0]} for i, (lname, _, _) in enumerate(SCORP_LEGS)}
    walk["tail1"] = {"rotation": [0, "math.sin(query.anim_time * 90) * 6", 0]}
    walk["claw_l"] = {"rotation": [0, "math.sin(query.anim_time * 120) * 5", 0]}
    walk["claw_r"] = {"rotation": [0, "-math.sin(query.anim_time * 120) * 5", 0]}
    anims = {f"animation.ponce.{name}.walk": {"loop": True, "bones": walk}}
    poses = {
        "raise": {"tail1": {"rotation": [15, 0, 0]}, "tail2": {"rotation": [15, 0, 0]}, "tail3": {"rotation": [10, 0, 0]},
                  "stinger": {"rotation": ["math.sin(query.anim_time * 1400) * 10", 0, 0]}},
        "stuck": {"tail1": {"rotation": [70, 0, 0]}, "tail2": {"rotation": [5, 0, 0]}, "tail4": {"rotation": [-10, 0, 0]},
                  "stinger": {"rotation": [-5, "math.sin(query.anim_time * 900) * 6", 0]}, "body": {"rotation": [-8, 0, 0]}},
        "burrow": {"body": {"position": [0, -14, 0]}},
        "snap": {"claw_l": {"rotation": [0, -35, 0]}, "claw_r": {"rotation": [0, 35, 0]}, "head": {"rotation": [-10, 0, 0]}},
    }
    for pname, pbones in poses.items():
        anims[f"animation.ponce.{name}.{pname}"] = {"loop": True, "bones": pbones}
    write_json(f"{RP}/animations/{name}.animation.json", {"format_version": "1.8.0", "animations": anims})
    states = {"idle": {"transitions": [{p: f"query.property('ponce:pose') == {i + 1}"} for i, p in enumerate(poses)]}}
    for i, p in enumerate(poses):
        states[p] = {"animations": [p], "transitions": [{"idle": f"query.property('ponce:pose') != {i + 1}"}]}
    write_json(f"{RP}/animation_controllers/{name}.animation_controllers.json", {"format_version": "1.10.0", "animation_controllers": {
        f"controller.animation.ponce.{name}": {"initial_state": "idle", "states": states}}})
    write_json(f"{RP}/entity/{name}.entity.json", m.rp_entity(
        ident, name,
        {**{k.split(".")[-1]: k for k in anims}, "pose": f"controller.animation.ponce.{name}", "look_at_target": "animation.common.look_at_target"},
        ["walk", "pose"], ("#963A22", "#96E646")))

    def stinger(img):
        for i in range(9):
            img.putpixel((4 + i, 12 - i), (150, 58, 34, 255))
            img.putpixel((5 + i, 12 - i), (96, 34, 22, 255))
        blob(img, 5, 11, 2.5, 2.5, (150, 230, 70, 255), noise=8)
        img.putpixel((13, 3), (30, 24, 20, 255))
    m.drop_item("tyrant_stinger", "§aTyrant's Stinger", stinger, extra={"minecraft:glint": True})
    m.drop_item("chitin_plate", "§cChitin Plate", lambda img: (blob(img, 7.5, 8, 6, 4.5, (150, 58, 34, 255), noise=10),
                                                             [img.putpixel((x, 8), (96, 34, 22, 255)) for x in range(3, 13)]))

    # Scorpion Idol: raised inside the Scorpion's Hollow to challenge the guardian
    def idol(img):
        fill(img, 5, 11, 6, 3, (200, 170, 110, 255), noise=8)  # a sandstone plinth
        blob(img, 8, 7, 3, 3.5, (150, 58, 34, 255), noise=8)  # a little red scorpion on top
        for x in (4, 12):
            img.putpixel((x, 6), (150, 58, 34, 255))
        img.putpixel((8, 2), (150, 230, 70, 255))
        img.putpixel((8, 3), (150, 58, 34, 255))
    m.drop_item("scorpion_idol", "§6Scorpion Idol", idol, extra={
        "minecraft:max_stack_size": 1, "minecraft:cooldown": {"category": "ponce_horn", "duration": 2}})
    write_json(f"{BP}/recipes/scorpion_idol.json", {"format_version": "1.20.10", "minecraft:recipe_shaped": {
        "description": {"identifier": "ponce:scorpion_idol"}, "tags": ["crafting_table"],
        "pattern": ["FVF", "SJS", " T "],
        "key": {"F": {"item": "ponce:vulture_feather"}, "V": {"item": "ponce:viper_venom"}, "S": {"item": "ponce:viper_scale"},
                "J": {"item": "ponce:jackal_fang"}, "T": {"item": "ponce:tortoise_shell"}},
        "unlock": [{"item": "ponce:viper_venom"}], "result": {"item": "ponce:scorpion_idol"}}})


def resources():
    path = f"{RP}/textures/item_texture.json"
    data = json.load(open(path))
    data["texture_data"].update(m.ITEM_TEXTURES)
    write_json(path, data)
    sounds_path = f"{RP}/sounds.json"
    sounds = json.load(open(sounds_path))
    sounds["entity_sounds"]["entities"].update({
        "ponce:dust_jackal": {"volume": 1.0, "pitch": [1.1, 1.3], "events": {
            "ambient": "mob.wolf.growl", "hurt": "mob.wolf.hurt", "death": "mob.wolf.death", "step": {"sound": "mob.wolf.step", "volume": 0.3}}},
        "ponce:sand_viper": {"volume": 0.8, "pitch": [1.2, 1.4], "events": {
            "ambient": "mob.cat.hiss", "hurt": "mob.silverfish.hit", "death": "mob.silverfish.kill"}},
        "ponce:carrion_vulture": {"volume": 1.0, "pitch": [0.6, 0.7], "events": {
            "ambient": "mob.phantom.idle", "hurt": "mob.phantom.hurt", "death": "mob.phantom.death"}},
        "ponce:mesa_tortoise": {"volume": 1.0, "pitch": [0.5, 0.6], "events": {
            "hurt": "mob.turtle.hurt", "death": "mob.turtle.death", "step": {"sound": "mob.turtle.step", "volume": 0.5}}},
        "ponce:venomaw": {"volume": 2.0, "pitch": [0.4, 0.5], "events": {
            "ambient": "mob.spider.say", "hurt": "mob.spider.say", "death": "mob.spider.death",
            "step": {"sound": "mob.spider.step", "volume": 1.0}}},
    })
    write_json(sounds_path, sounds)
    names = {"dust_jackal": "Dust Jackal", "sand_viper": "Sand Viper", "carrion_vulture": "Carrion Vulture",
             "mesa_tortoise": "Mesa Tortoise", "venomaw": "Venomaw, the Sand Tyrant"}
    langp = f"{RP}/texts/en_US.lang"
    lines = [l for l in open(langp).read().splitlines() if not any(f"ponce:{k}." in l for k in names)]
    for k, n in names.items():
        lines += [f"entity.ponce:{k}.name={n}", f"item.spawn_egg.entity.ponce:{k}.name={n} Spawn Egg"]
    with open(langp, "w") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    dust_jackal()
    sand_viper()
    carrion_vulture()
    mesa_tortoise()
    venomaw()
    resources()
    print("Generated Floor 7 creatures.")
