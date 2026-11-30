#!/usr/bin/env python3
"""Generates the Floor 8 (the Shining Lake) creatures: Lake Eel, Kelpie, Nixie,
Drowned Knight, and the guardian Thalassa, the Lake Serpent. Also their drops, the
Tidal Conch that summons the guardian, and lang entries.

Run from the add-on folder after gen_mobs.py:  python3 tools/gen_floor8_mobs.py
Floor 8 mobs have no natural spawn rules: the floor's spawner places them.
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
random.seed(808)
cube, paint_box, fill, blob, eyes, write_json = m.cube, m.paint_box, m.fill, m.blob, m.eyes, m.write_json

TEAL, DEEP, FOAM = (40, 120, 130), (20, 60, 80), (200, 235, 240)


def swimmer(comps, speed=0.3):
    """Swaps walking for swimming: it stays in the water and never floats to the top."""
    for k in ("minecraft:navigation.walk", "minecraft:jump.static", "minecraft:behavior.random_stroll", "minecraft:behavior.float"):
        comps.pop(k, None)
    comps.update({
        "minecraft:navigation.generic": {"is_amphibious": True, "can_path_over_water": False, "can_swim": True, "can_walk": False, "can_breach": True, "can_sink": False},
        "minecraft:underwater_movement": {"value": speed},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True, "breathes_air": True},
        "minecraft:behavior.random_swim": {"priority": 7, "speed_multiplier": 1.0, "xz_dist": 16, "y_dist": 4},
    })


# ================================================================ LAKE EEL (Lv 40)

def lake_eel():
    ident, name = "ponce:lake_eel", "lake_eel"
    comps = m.base_components(["eel", "monster"], hp=120, damage=12, speed=0.3, box=(0.9, 0.6), loot=name)
    swimmer(comps, 0.32)
    comps.update({
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.6, "track_target": True, "cooldown_time": 1.4},
        **m.hostile_to_players(14),
    })
    segs = [("seg0", 0, [0, 0]), ("seg1", 6, [0, 10]), ("seg2", 12, [0, 20]), ("seg3", 18, [32, 20])]
    bones = [{"name": "body", "pivot": [0, 3, 0], "cubes": []},
             {"name": "head", "parent": "body", "pivot": [0, 3, -8], "cubes": [cube([-2.5, 1, -13], [5, 4, 5], [32, 0]), cube([-2, 0, -15], [4, 1, 3], [32, 10])]}]
    parent = "body"
    for sname, z, uv in segs:
        w = 4 if z < 12 else 3
        bones.append({"name": sname, "parent": parent, "pivot": [0, 3, z - 8], "cubes": [cube([-w / 2, 1, z - 8], [w, 3, 6], uv)]})
        parent = sname
    bones.append({"name": "fin", "parent": "seg3", "pivot": [0, 3, 16], "cubes": [cube([0, 0, 16], [0, 6, 5], [52, 0])]})

    def paint(img):
        for _, z, uv in segs:
            w = 4 if z < 12 else 3
            paint_box(img, uv, (w, 3, 6), {"default": DEEP, "bottom": (150, 170, 120)}, noise=10)
            px = img.load()
            for x in range(uv[0] + 6, uv[0] + 6 + w, 2):  # glowing spots down its back
                px[x, uv[1] + 2] = (120, 240, 255, 255)
        paint_box(img, (32, 0), (5, 4, 5), {"default": DEEP}, noise=8)
        paint_box(img, (32, 10), (4, 1, 3), {"default": (150, 170, 120)}, noise=6)
        fill(img, 52, 0, 10, 11, (60, 150, 160), noise=10)
        eyes(img, 38, 7, 2, (255, 240, 80, 255))

    anims = {f"animation.ponce.{name}.swim": {"loop": True, "bones": {
        **{s: {"rotation": [0, f"math.sin(query.anim_time * 380 + {i * 70}) * 20", 0]} for i, (s, _, _) in enumerate(segs)},
        "head": {"rotation": [0, "math.sin(query.anim_time * 380 - 70) * 10", 0]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#143C50", "#78F0FF"),
                 loot_table=m.loot(("ponce:eel_skin", 1, 2, 1), ("ponce:eel_spark", 1, 1, 0.4), ("minecraft:cod", 0, 1, 1)), bounds=(2, 1))
    m.drop_item("eel_skin", "§3Eel Skin", lambda img: (fill(img, 3, 4, 10, 8, DEEP + (255,), noise=10),
                                                     [img.putpixel((x, 7), (120, 240, 255, 255)) for x in range(4, 13, 3)]))
    m.drop_item("eel_spark", "§bEel Spark", lambda img: (blob(img, 7.5, 7.5, 4, 4, (120, 240, 255, 230), noise=10),
                                                       [img.putpixel((7 + d, 3 + abs(d) * 2), (255, 255, 200, 255)) for d in (-2, -1, 0, 1, 2)]),
                 extra={"minecraft:glint": True})


# ================================================================ KELPIE (Lv 41)

def kelpie():
    """A water horse: it lures you to the shore and drags you under (the script pulls you toward the water)."""
    ident, name = "ponce:kelpie", "kelpie"
    comps = m.base_components(["kelpie", "monster"], hp=150, damage=13, speed=0.3, box=(1.2, 1.7), loot=name)
    comps.update({
        "minecraft:navigation.walk": {"avoid_water": False, "can_path_over_water": True, "can_swim": True},
        "minecraft:underwater_movement": {"value": 0.25},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True, "breathes_air": True},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.5, "track_target": True, "cooldown_time": 1.6},
        **m.hostile_to_players(14),
    })
    legs = [("leg0", [-4, 0, -7], [0, 40]), ("leg1", [1, 0, -7], [12, 40]), ("leg2", [-4, 0, 5], [24, 40]), ("leg3", [1, 0, 5], [36, 40])]
    bones = [
        {"name": "body", "pivot": [0, 13, 0], "cubes": [cube([-5, 11, -9], [10, 9, 18], [0, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 18, -8], "rotation": [30, 0, 0], "cubes": [
            cube([-2.5, 17, -13], [5, 10, 5], [56, 0]),  # neck
            cube([-3, 24, -19], [6, 5, 8], [56, 16]),  # head
            cube([-0.5, 17, -9], [1, 12, 4], [86, 0])]},  # kelp mane
        {"name": "tail", "parent": "body", "pivot": [0, 18, 9], "rotation": [-30, 0, 0], "cubes": [cube([-1.5, 9, 9], [3, 10, 3], [86, 18])]},
    ] + [{"name": n, "parent": "body", "pivot": [o[0] + 1.5, 11, o[2] + 1.5], "cubes": [cube(o, [3, 11, 3], uv)]} for n, o, uv in legs]

    def paint(img):
        hide, dark, kelp = (40, 70, 80), (24, 44, 52), (60, 120, 50)
        paint_box(img, (0, 0), (10, 9, 18), {"default": hide, "top": dark}, noise=12)
        px = img.load()
        for _ in range(90):  # wet sheen
            x, y = random.randint(0, 55), random.randint(18, 26)
            px[x, y] = m.jitter((90, 150, 160), 10)
        paint_box(img, (56, 0), (5, 10, 5), {"default": hide}, noise=10)
        paint_box(img, (56, 16), (6, 5, 8), {"default": hide, "top": dark}, noise=10)
        paint_box(img, (86, 0), (1, 12, 4), {"default": kelp}, noise=16)
        paint_box(img, (86, 18), (3, 10, 3), {"default": kelp}, noise=16)
        for _, _, uv in legs:
            paint_box(img, uv, (3, 11, 3), {"default": hide, "bottom": (20, 30, 30)}, noise=10)
        eyes(img, 66, 26, 3, (120, 255, 200, 255))

    anims = {f"animation.ponce.{name}.walk": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(40), 0, 0]}, "leg3": {"rotation": [swing(40), 0, 0]},
        "leg1": {"rotation": [f"-{swing(40)}", 0, 0]}, "leg2": {"rotation": [f"-{swing(40)}", 0, 0]},
        "tail": {"rotation": [0, "math.sin(query.anim_time * 200) * 10", 0]}}}}
    entity_files(ident, name, comps, bones, (128, 64), paint, anims, None, ("#28464F", "#3C7832"),
                 loot_table=m.loot(("ponce:kelpie_mane", 1, 2, 1), ("minecraft:kelp", 1, 3, 1)), bounds=(2.5, 2.5))
    m.drop_item("kelpie_mane", "§2Kelpie Mane", lambda img: [img.putpixel((x, y), m.jitter((60, 120, 50), 18))
                                                             for x in range(4, 12) for y in range(2 + (x % 3), 14) if (x + y) % 2 == 0])


# ================================================================ NIXIE (Lv 42)

def nixie():
    ident, name = "ponce:nixie", "nixie"
    comps = m.base_components(["nixie", "monster"], hp=80, damage=9, speed=0.28, box=(0.6, 1.2), loot=name)
    for k in ("minecraft:movement.basic", "minecraft:navigation.walk", "minecraft:jump.static",
              "minecraft:behavior.random_stroll", "minecraft:behavior.float"):
        comps.pop(k)
    comps.update({
        "minecraft:can_fly": {}, "minecraft:movement.hover": {}, "minecraft:flying_speed": {"value": 0.18},
        "minecraft:navigation.hover": {"can_path_over_water": True, "can_sink": False, "can_path_from_air": True},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.6, "track_target": True, "cooldown_time": 1.8},
        **m.hostile_to_players(18),
        "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 12, "y_dist": 3, "y_offset": 0, "interval": 1, "hover_height": [1, 4]},
    })
    bones = [
        {"name": "body", "pivot": [0, 8, 0], "cubes": [cube([-2, 5, -1.5], [4, 7, 3], [0, 0]), cube([-2.5, 2, -2], [5, 3, 4], [0, 10])]},
        {"name": "head", "parent": "body", "pivot": [0, 12, 0], "cubes": [cube([-2.5, 12, -2.5], [5, 5, 5], [20, 0]), cube([-3, 14, 1], [6, 6, 2], [20, 10])]},
        {"name": "wing_l", "parent": "body", "pivot": [-1, 10, 1.5], "cubes": [cube([-8, 7, 1.5], [7, 8, 0], [0, 18])]},
        {"name": "wing_r", "parent": "body", "pivot": [1, 10, 1.5], "cubes": [cube([1, 7, 1.5], [7, 8, 0], [14, 18])]},
    ]

    def paint(img):
        paint_box(img, (0, 0), (4, 7, 3), {"default": (90, 170, 210, 220)}, noise=10)
        paint_box(img, (0, 10), (5, 3, 4), {"default": (60, 140, 190, 180)}, noise=10)
        paint_box(img, (20, 0), (5, 5, 5), {"default": (170, 220, 235, 230)}, noise=8)
        paint_box(img, (20, 10), (6, 6, 2), {"default": (40, 110, 150, 230)}, noise=12)  # long wet hair
        fill(img, 0, 18, 7, 8, (180, 230, 255, 120), noise=10)
        fill(img, 14, 18, 7, 8, (180, 230, 255, 120), noise=10)
        eyes(img, 26, 7, 2, (20, 60, 120, 255))

    flap = "math.sin(query.anim_time * 900) * 35"
    anims = {f"animation.ponce.{name}.flutter": {"loop": True, "bones": {
        "wing_l": {"rotation": [0, flap, 0]}, "wing_r": {"rotation": [0, f"-{flap}", 0]},
        "body": {"position": [0, "math.sin(query.anim_time * 140) * 1.0", 0]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#5AAAD2", "#B4E6FF"),
                 loot_table=m.loot(("ponce:nixie_tear", 1, 2, 1)), materials={"default": "entity_emissive_alpha"}, bounds=(1.5, 1.5))
    m.drop_item("nixie_tear", "§bNixie Tear", lambda img: (blob(img, 7.5, 9, 3.5, 4, (120, 200, 255, 230), noise=8),
                                                         [img.putpixel((7, y), (160, 220, 255, 255)) for y in range(3, 6)],
                                                         img.putpixel((6, 8), (240, 250, 255, 255))))


# ================================================================ DROWNED KNIGHT (Lv 43)

def drowned_knight():
    """A knight of the old castle, drowned in its armor. Its shield turns blows from the front: hit it from the side or behind."""
    ident, name = "ponce:drowned_knight", "drowned_knight"
    comps = m.base_components(["knight", "monster", "undead"], hp=180, damage=15, speed=0.24, box=(0.7, 2.0), loot=name)
    comps.update({
        "minecraft:navigation.walk": {"avoid_water": False, "can_path_over_water": True, "can_swim": True},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True, "breathes_air": True},
        "minecraft:knockback_resistance": {"value": 0.7},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.3, "track_target": True, "cooldown_time": 1.6},
        **m.hostile_to_players(16),
    })
    bones = [
        {"name": "body", "pivot": [0, 24, 0], "cubes": [cube([-4, 12, -2], [8, 12, 4], [16, 16])]},
        {"name": "head", "parent": "body", "pivot": [0, 24, 0], "cubes": [cube([-4, 24, -4], [8, 8, 8], [0, 0]), cube([-0.5, 32, -3], [1, 3, 7], [32, 0])]},  # great helm + plume
        {"name": "arm_r", "parent": "body", "pivot": [-5, 22, 0], "rotation": [-30, 0, 0], "cubes": [
            cube([-8, 12, -2], [4, 12, 4], [40, 16]), cube([-6.5, 10, -12], [1, 1, 12], [64, 0])]},  # sword arm and blade
        {"name": "arm_l", "parent": "body", "pivot": [5, 22, 0], "rotation": [-40, 0, 0], "cubes": [
            cube([4, 12, -2], [4, 12, 4], [40, 32]), cube([8, 10, -6], [1, 12, 10], [0, 40])]},  # shield arm and shield
        {"name": "leg0", "parent": "body", "pivot": [-2, 12, 0], "cubes": [cube([-4, 0, -2], [4, 12, 4], [0, 16])]},
        {"name": "leg1", "parent": "body", "pivot": [2, 12, 0], "cubes": [cube([0, 0, -2], [4, 12, 4], [24, 32])]},
    ]

    def paint(img):
        steel, rust, weed = (130, 140, 140), (120, 80, 50), (60, 110, 60)
        for uv, size in (((16, 16), (8, 12, 4)), ((0, 0), (8, 8, 8)), ((40, 16), (4, 12, 4)), ((40, 32), (4, 12, 4)), ((0, 16), (4, 12, 4)), ((24, 32), (4, 12, 4))):
            paint_box(img, uv, size, {"default": steel}, noise=14)
        px = img.load()
        for _ in range(260):  # rust and pondweed
            x, y = random.randint(0, 63), random.randint(0, 47)
            if px[x, y][3]:
                px[x, y] = m.jitter(rust if random.random() < 0.6 else weed, 12)
        for x in range(9, 15):  # the helm's dark visor slit
            px[x, 11] = (20, 30, 30, 255)
        px[10, 12] = px[13, 12] = (90, 220, 200, 255)  # ghostly eyes
        paint_box(img, (32, 0), (1, 3, 7), {"default": (40, 90, 140)}, noise=10)
        paint_box(img, (64, 0), (1, 1, 12), {"default": (190, 196, 200)}, noise=6)
        paint_box(img, (0, 40), (1, 12, 10), {"default": (230, 230, 225), "left": (40, 80, 160)}, noise=8)  # a white shield with a blue face

    anims = {f"animation.ponce.{name}.walk": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(30), 0, 0]}, "leg1": {"rotation": [f"-{swing(30)}", 0, 0]},
        "arm_r": {"rotation": [f"{swing(15)}", 0, 0]}}}}
    entity_files(ident, name, comps, bones, (128, 64), paint, anims, None, ("#828C8C", "#2850A0"),
                 loot_table=m.loot(("ponce:drowned_plate", 1, 1, 1), ("ponce:raw_stormsteel", 0, 2, 1)), bounds=(1.5, 2.5))
    m.drop_item("drowned_plate", "§7Drowned Plate", lambda img: (fill(img, 3, 3, 10, 10, (130, 140, 140, 255), noise=12),
                                                               [img.putpixel((random.randint(3, 12), random.randint(3, 12)), (120, 80, 50, 255)) for _ in range(14)]))


# ================================================================ THALASSA, THE LAKE SERPENT (Floor 8 guardian)

def thalassa():
    """A sea serpent that rises out of the Grotto's pools. ponce:pose 1 rear (head drawn back, about to spit a water jet),
    2 dive (sunk out of sight), 3 roar (calling a tidal surge), 4 bite (lunging forward)."""
    ident, name = "ponce:thalassa", "thalassa"
    comps = m.base_components(["serpent", "monster", "ponce_boss"], hp=5600, damage=16, speed=0.0, box=(2.0, 4.0), loot=name)
    for k in ("minecraft:despawn", "minecraft:behavior.random_stroll", "minecraft:pushable", "minecraft:behavior.look_at_player",
              "minecraft:navigation.walk", "minecraft:jump.static", "minecraft:behavior.float"):
        comps.pop(k, None)
    comps.update({
        "minecraft:scale": {"value": 2.2},
        "minecraft:physics": {"has_gravity": False, "has_collision": True},
        "minecraft:boss": {"should_darken_sky": True, "hud_range": 48},
        "minecraft:persistent": {},
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0, "breathes_water": True, "breathes_air": True},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}, {"cause": "suffocation", "deals_damage": "no"},
                                                 {"cause": "drowning", "deals_damage": "no"}]},
        "minecraft:experience_reward": {"on_death": "240"},
        "minecraft:fire_immune": {},
        "minecraft:behavior.look_at_player": {"priority": 4, "look_distance": 40},
    })
    groups = {"ponce:enraged": {"minecraft:attack": {"damage": 21}}}
    events = {"ponce:enrage": {"add": {"component_groups": ["ponce:enraged"]}}}
    ent = m.bp_entity(ident, comps, groups, events)
    ent["minecraft:entity"]["description"]["properties"] = {"ponce:pose": {"type": "int", "range": [0, 4], "default": 0, "client_sync": True}}
    write_json(f"{BP}/entities/{name}.json", ent)
    write_json(f"{BP}/loot_tables/entities/{name}.json", m.loot(
        ("ponce:serpent_fang", 1, 1, 1), ("ponce:serpent_scale", 3, 5, 1), ("ponce:eel_spark", 1, 2, 1), ("ponce:tamahagane_ingot", 2, 4, 1)))

    bones = [
        {"name": "coil", "pivot": [0, 0, 0], "cubes": [cube([-6, -2, -6], [12, 8, 12], [0, 0])]},
        {"name": "neck1", "parent": "coil", "pivot": [0, 6, 0], "cubes": [cube([-4, 6, -4], [8, 10, 8], [0, 20]),
                                                                          cube([-0.5, 6, 4], [1, 10, 6], [94, 20])]},
        {"name": "neck2", "parent": "neck1", "pivot": [0, 16, 0], "rotation": [12, 0, 0], "cubes": [cube([-3.5, 16, -3.5], [7, 10, 7], [32, 20])]},
        {"name": "neck3", "parent": "neck2", "pivot": [0, 26, 0], "rotation": [15, 0, 0], "cubes": [cube([-3, 26, -3], [6, 10, 6], [48, 0])]},
        {"name": "head", "parent": "neck3", "pivot": [0, 36, 0], "rotation": [-27, 0, 0], "cubes": [
            cube([-4, 36, -10], [8, 5, 12], [72, 0]), cube([-3, 41, -2], [6, 3, 1], [112, 40])]},  # head and a frilled crest
        {"name": "jaw", "parent": "head", "pivot": [0, 36, 1], "cubes": [cube([-3.5, 34, -9], [7, 2, 10], [60, 20])]},
        {"name": "fin_l", "parent": "neck1", "pivot": [4, 10, 0], "rotation": [0, 0, -20], "cubes": [cube([4, 10, -3], [6, 0, 6], [0, 40])]},
        {"name": "fin_r", "parent": "neck1", "pivot": [-4, 10, 0], "rotation": [0, 0, 20], "cubes": [cube([-10, 10, -3], [6, 0, 6], [24, 40])]},
    ]
    img = Image.new("RGBA", (128, 64), (0, 0, 0, 0))
    scale, belly, frill = (30, 110, 120), (190, 210, 170), (60, 200, 190)
    paint_box(img, (0, 0), (12, 8, 12), {"default": scale, "top": DEEP}, noise=12)
    paint_box(img, (0, 20), (8, 10, 8), {"default": scale, "front": belly}, noise=12)
    paint_box(img, (32, 20), (7, 10, 7), {"default": scale, "front": belly}, noise=12)
    paint_box(img, (48, 0), (6, 10, 6), {"default": scale, "front": belly}, noise=12)
    paint_box(img, (72, 0), (8, 5, 12), {"default": scale, "top": DEEP}, noise=10)
    paint_box(img, (112, 40), (6, 3, 1), {"default": frill}, noise=10)
    paint_box(img, (60, 20), (7, 2, 10), {"default": belly}, noise=8)
    paint_box(img, (94, 20), (1, 10, 6), {"default": frill}, noise=12)
    fill(img, 0, 40, 24, 7, frill, noise=12)
    fill(img, 24, 40, 24, 7, frill, noise=12)
    px = img.load()
    for x in (85, 90):  # glowing eyes on the head's sides
        px[x, 15] = (255, 230, 80, 255)
    for x in range(61, 69, 2):  # teeth
        px[x, 30] = (240, 240, 230, 255)
    save(img, f"{RP}/textures/entity/{name}.png")
    write_json(f"{RP}/models/entity/{name}.geo.json", m.geometry(f"geometry.ponce.{name}", 128, 64, bones, bounds=(6, 9)))

    anims = {f"animation.ponce.{name}.idle": {"loop": True, "bones": {
        "neck1": {"rotation": [0, 0, "math.sin(query.anim_time * 60) * 4"]},
        "neck3": {"rotation": [0, "math.sin(query.anim_time * 45) * 8", 0]},
        "jaw": {"rotation": ["math.max(0, math.sin(query.anim_time * 90)) * 8", 0, 0]},
        "fin_l": {"rotation": [0, 0, "math.sin(query.anim_time * 200) * 10"]}, "fin_r": {"rotation": [0, 0, "-math.sin(query.anim_time * 200) * 10"]}}}}
    poses = {
        "rear": {"neck2": {"rotation": [-20, 0, 0]}, "neck3": {"rotation": [-15, 0, 0]}, "head": {"rotation": [-15, 0, 0]}, "jaw": {"rotation": [25, 0, 0]}},
        "dive": {"coil": {"position": [0, -70, 0]}},
        "roar": {"head": {"rotation": [-45, 0, 0]}, "jaw": {"rotation": [35, 0, 0]}, "neck2": {"rotation": [-10, 0, 0]}},
        "bite": {"neck2": {"rotation": [30, 0, 0]}, "neck3": {"rotation": [25, 0, 0]}, "head": {"rotation": [10, 0, 0]}, "jaw": {"rotation": [30, 0, 0]}},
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
        ["idle", "pose"], ("#1E6E78", "#3CC8BE")))

    def fang(img):
        for i in range(10):
            img.putpixel((4 + i // 2, 3 + i), (240, 240, 230, 255))
            img.putpixel((5 + i // 2, 3 + i), (200, 210, 200, 255))
        blob(img, 10, 4, 2.5, 2, (60, 200, 190, 255), noise=8)
    m.drop_item("serpent_fang", "§3Serpent's Fang", fang, extra={"minecraft:glint": True})
    m.drop_item("serpent_scale", "§3Serpent Scale", lambda img: (blob(img, 7.5, 7.5, 5.5, 5, (30, 110, 120, 255), noise=10),
                                                               blob(img, 6.5, 6.5, 2.5, 2, (60, 200, 190, 255), noise=8)))

    # Tidal Conch: blown inside the Serpent's Grotto to call the guardian
    def conch(img):
        blob(img, 8, 9, 5, 4, (240, 210, 190, 255), noise=8)
        blob(img, 6, 8, 2, 1.5, (230, 150, 140, 255), noise=6)
        for i in range(4):
            img.putpixel((11 + i // 2, 6 - i), (240, 210, 190, 255))
    m.drop_item("tidal_conch", "§3Tidal Conch", conch, extra={
        "minecraft:max_stack_size": 1, "minecraft:cooldown": {"category": "ponce_horn", "duration": 2}})
    write_json(f"{BP}/recipes/tidal_conch.json", {"format_version": "1.20.10", "minecraft:recipe_shaped": {
        "description": {"identifier": "ponce:tidal_conch"}, "tags": ["crafting_table"],
        "pattern": ["TST", "EKE", " P "],
        "key": {"T": {"item": "ponce:nixie_tear"}, "S": {"item": "ponce:eel_spark"}, "E": {"item": "ponce:eel_skin"},
                "K": {"item": "ponce:kelpie_mane"}, "P": {"item": "ponce:drowned_plate"}},
        "unlock": [{"item": "ponce:eel_skin"}], "result": {"item": "ponce:tidal_conch"}}})


def resources():
    path = f"{RP}/textures/item_texture.json"
    data = json.load(open(path))
    data["texture_data"].update(m.ITEM_TEXTURES)
    write_json(path, data)
    sounds_path = f"{RP}/sounds.json"
    sounds = json.load(open(sounds_path))
    sounds["entity_sounds"]["entities"].update({
        "ponce:lake_eel": {"volume": 0.8, "pitch": [0.8, 1.0], "events": {"hurt": "mob.guardian.hit", "death": "mob.guardian.death"}},
        "ponce:kelpie": {"volume": 1.0, "pitch": [0.7, 0.8], "events": {
            "ambient": "mob.horse.idle", "hurt": "mob.horse.hit", "death": "mob.horse.death", "step": {"sound": "mob.horse.wood", "volume": 0.4}}},
        "ponce:nixie": {"volume": 0.8, "pitch": [1.3, 1.5], "events": {"ambient": "mob.allay.idle", "hurt": "mob.allay.hurt", "death": "mob.allay.death"}},
        "ponce:drowned_knight": {"volume": 1.0, "pitch": [0.7, 0.8], "events": {
            "ambient": "mob.drowned.say", "hurt": "mob.drowned.hurt", "death": "mob.drowned.death", "step": {"sound": "mob.drowned.step", "volume": 0.5}}},
        "ponce:thalassa": {"volume": 2.0, "pitch": [0.4, 0.5], "events": {
            "ambient": "mob.elderguardian.idle", "hurt": "mob.elderguardian.hit", "death": "mob.elderguardian.death"}},
    })
    write_json(sounds_path, sounds)
    names = {"lake_eel": "Lake Eel", "kelpie": "Kelpie", "nixie": "Nixie", "drowned_knight": "Drowned Knight",
             "thalassa": "Thalassa, the Lake Serpent"}
    langp = f"{RP}/texts/en_US.lang"
    lines = [l for l in open(langp).read().splitlines() if not any(f"ponce:{k}." in l for k in names)]
    for k, n in names.items():
        lines += [f"entity.ponce:{k}.name={n}", f"item.spawn_egg.entity.ponce:{k}.name={n} Spawn Egg"]
    with open(langp, "w") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    lake_eel()
    kelpie()
    nixie()
    drowned_knight()
    thalassa()
    resources()
    print("Generated Floor 8 creatures.")
