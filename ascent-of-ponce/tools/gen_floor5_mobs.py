#!/usr/bin/env python3
"""Generates the Floor 5 (Palace of a Hundred Yokai) creatures, drawn from Japanese folklore:
  mobs     Kasa-obake (hopping umbrella), Chochin-obake (lantern ghost), Kamaitachi (sickle weasel), Tanuki
  yokai    Kasumi the Kitsune (+ her foxfire illusions), Mizuchi the Kappa, Hayate the Tengu,
           and the floor guardian Akagane the Oni
  armor    the Yokai Regalia: Kitsune Mask, Kappa Shell Cuirass, Tengu Hakama, Oni-Iron Greaves
Plus their drops and lang entries. Bosses with a "pose" use a synced int property ponce:pose,
which the scripts set to show their telegraphs.

Run from the add-on folder after gen_mobs.py:  python3 tools/gen_floor5_mobs.py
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
random.seed(505)
cube, paint_box, fill, blob, eyes, write_json = m.cube, m.paint_box, m.fill, m.blob, m.eyes, m.write_json


def flyer(comps, speed=0.16, height=(2, 5)):
    for k in ("minecraft:movement.basic", "minecraft:navigation.walk", "minecraft:jump.static",
              "minecraft:behavior.random_stroll", "minecraft:behavior.float"):
        comps.pop(k, None)
    comps.update({
        "minecraft:can_fly": {}, "minecraft:movement.hover": {}, "minecraft:flying_speed": {"value": speed},
        "minecraft:navigation.hover": {"can_path_over_water": True, "can_sink": False, "can_path_from_air": True},
        "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 8, "y_dist": 3, "y_offset": 0, "interval": 1, "hover_height": list(height)},
    })
    dmg = comps.setdefault("minecraft:damage_sensor", {"triggers": []})
    dmg["triggers"].append({"cause": "fall", "deals_damage": "no"})


# ================================================================ KASA-OBAKE (Lv 28)

def kasa_obake():
    ident, name = "ponce:kasa_obake", "kasa_obake"
    comps = m.base_components(["kasa_obake", "yokai", "monster"], hp=90, damage=9, speed=0.26, box=(0.9, 1.2), loot=name)
    comps.update({
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.leap_at_target": {"priority": 2, "yd": 0.55, "must_be_on_ground": True},
        "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.3, "track_target": True, "cooldown_time": 1.2},
        **m.hostile_to_players(16),
    })
    bones = [
        {"name": "leg", "pivot": [0, 0, 0], "cubes": [cube([-0.5, 0, -0.5], [1, 8, 1], [52, 8]), cube([-1.5, 0, -2], [3, 1, 4], [8, 26])]},
        {"name": "canopy", "parent": "leg", "pivot": [0, 8, 0], "cubes": [
            cube([-6, 8, -6], [12, 2, 12], [0, 0]), cube([-4, 10, -4], [8, 2, 8], [0, 0]),
            cube([-2, 12, -2], [4, 2, 4], [0, 0]), cube([-0.5, 14, -0.5], [1, 2, 1], [52, 8])]},
        {"name": "eye", "parent": "canopy", "pivot": [0, 9.5, -6], "cubes": [cube([-1.5, 8.2, -6.5], [3, 3, 1], [48, 0])]},
        {"name": "tongue", "parent": "canopy", "pivot": [0, 8, -6], "cubes": [cube([-0.5, 5, -6.8], [1, 3, 0.5], [56, 0])]},
    ]

    def paint(img):
        paper, rib = (150, 40, 60), (90, 20, 36)
        paint_box(img, (0, 0), (12, 2, 12), {"default": paper, "top": paper}, noise=10)
        px = img.load()
        for x in range(0, 48, 4):  # bamboo ribs
            for y in range(0, 14):
                px[x, y] = rib + (255,)
        paint_box(img, (52, 8), (1, 8, 1), {"default": (190, 160, 100)}, noise=6)
        paint_box(img, (8, 26), (3, 1, 4), {"default": (120, 84, 50)}, noise=6)
        paint_box(img, (48, 0), (3, 3, 1), {"default": (245, 245, 235)}, noise=4)
        px[49, 2] = px[50, 2] = (20, 20, 20, 255)
        paint_box(img, (56, 0), (1, 3, 0.5), {"default": (220, 60, 80)}, noise=4)

    anims = {f"animation.ponce.{name}.hop": {"loop": True, "bones": {
        "leg": {"position": [0, "math.abs(math.sin(query.anim_time * 280)) * 3", 0]},
        "canopy": {"rotation": [0, 0, "math.sin(query.anim_time * 140) * 6"]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#96283C", "#F5F5EB"),
                 loot_table=m.loot(("ponce:washi_paper", 1, 2, 1)), bounds=(1.5, 1.5))
    m.drop_item("washi_paper", "§fWashi Paper", lambda img: (fill(img, 3, 2, 10, 12, (240, 232, 214, 255), noise=6),
                                                           [img.putpixel((x, 8), (200, 190, 170, 255)) for x in range(3, 13)]))


# ================================================================ CHOCHIN-OBAKE (Lv 29)

def chochin_obake():
    ident, name = "ponce:chochin_obake", "chochin_obake"
    comps = m.base_components(["chochin_obake", "yokai", "monster"], hp=70, damage=6, speed=0.24, box=(0.8, 1.1), loot=name)
    comps.update({
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.3, "track_target": True, "cooldown_time": 1.8},
        **m.hostile_to_players(16),
        "minecraft:fire_immune": {},
    })
    flyer(comps)
    bones = [
        {"name": "body", "pivot": [0, 8, 0], "cubes": [
            cube([-4, 3, -4], [8, 10, 8], [0, 0]), cube([-3, 13, -3], [6, 1, 6], [32, 0]), cube([-3, 2, -3], [6, 1, 6], [32, 0])]},
        {"name": "tongue", "parent": "body", "pivot": [0, 5, -4], "cubes": [cube([-1, 1, -4.6], [2, 4, 0.5], [32, 8])]},
    ]

    def paint(img):
        glow = (250, 200, 110, 150)  # alpha < 255 renders emissive: the paper glows
        paint_box(img, (0, 0), (8, 10, 8), {"default": glow, "top": glow}, noise=8)
        px = img.load()
        for y in range(9, 18, 3):  # paper ribs
            for x in range(0, 32):
                px[x, y] = (200, 130, 60, 160)
        paint_box(img, (32, 0), (6, 1, 6), {"default": (30, 26, 24)}, noise=4)
        paint_box(img, (32, 8), (2, 4, 0.5), {"default": (220, 50, 60)}, noise=4)
        fx, fy = 8, 8  # face: a single eye and a torn mouth
        for x in range(fx + 3, fx + 6):
            px[x, fy + 3] = (20, 16, 16, 255)
        px[fx + 4, fy + 2] = (20, 16, 16, 255)
        for x in range(fx + 1, fx + 7):
            px[x, fy + 7] = (60, 20, 20, 255)

    anims = {f"animation.ponce.{name}.float": {"loop": True, "bones": {
        "body": {"position": [0, "math.sin(query.anim_time * 120) * 1.2", 0], "rotation": [0, 0, "math.sin(query.anim_time * 80) * 5"]},
        "tongue": {"rotation": ["math.sin(query.anim_time * 300) * 15", 0, 0]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#FAC86E", "#DC323C"),
                 loot_table=m.loot(("ponce:lantern_ember", 1, 2, 1)), materials={"default": "entity_emissive_alpha"}, bounds=(1.2, 1.5))
    m.drop_item("lantern_ember", "§6Lantern Ember", lambda img: (blob(img, 7.5, 9, 4, 4, (240, 120, 40, 255), noise=10),
                                                               blob(img, 7.5, 8, 2, 2, (255, 230, 140, 255), noise=6)))


# ================================================================ KAMAITACHI (Lv 30)

def kamaitachi():
    ident, name = "ponce:kamaitachi", "kamaitachi"
    comps = m.base_components(["kamaitachi", "yokai", "monster"], hp=80, damage=7, speed=0.38, box=(0.8, 0.7), loot=name)
    comps.update({
        "minecraft:behavior.hurt_by_target": {"priority": 1, "alert_same_type": True},
        "minecraft:behavior.leap_at_target": {"priority": 2, "yd": 0.35, "must_be_on_ground": True},
        "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.6, "track_target": True, "cooldown_time": 0.8},
        **m.hostile_to_players(18),
    })
    legs = [("leg0", [-2.5, 0, -5], [0, 20]), ("leg1", [0.5, 0, -5], [8, 20]), ("leg2", [-2.5, 0, 3], [16, 20]), ("leg3", [0.5, 0, 3], [24, 20])]
    bones = [
        {"name": "body", "pivot": [0, 4, 0], "cubes": [cube([-2.5, 3, -6], [5, 4, 12], [0, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 5, -6], "cubes": [
            cube([-2, 4, -10], [4, 4, 4], [34, 0]), cube([-2, 8, -8], [1, 1, 1], [50, 0]), cube([1, 8, -8], [1, 1, 1], [50, 0])]},
        {"name": "tail", "parent": "body", "pivot": [0, 6, 6], "cubes": [cube([-1, 5, 6], [2, 2, 8], [34, 10])]},
    ] + [{"name": n, "parent": "body", "pivot": [o[0] + 1, 3, o[2] + 1], "cubes": [cube(o, [2, 3, 2], uv)]} for n, o, uv in legs]
    # sickle blades on the front legs
    bones[3]["cubes"].append(cube([-3.5, 1, -8], [0.5, 1, 4], [52, 4]))
    bones[4]["cubes"].append(cube([2.5, 1, -8], [0.5, 1, 4], [52, 4]))

    def paint(img):
        fur, belly = (150, 110, 70), (230, 210, 170)
        paint_box(img, (0, 0), (5, 4, 12), {"default": fur, "bottom": belly}, noise=14)
        paint_box(img, (34, 0), (4, 4, 4), {"default": fur}, noise=10)
        paint_box(img, (34, 10), (2, 2, 8), {"default": fur, "top": (110, 80, 50)}, noise=10)
        for _, _, uv in legs:
            paint_box(img, uv, (2, 3, 2), {"default": (110, 80, 50)}, noise=8)
        paint_box(img, (52, 4), (0.5, 1, 4), {"default": (210, 215, 225)}, noise=4)
        eyes(img, 38, 4, 2, (200, 40, 40, 255))

    anims = {f"animation.ponce.{name}.run": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(60, 60), 0, 0]}, "leg3": {"rotation": [swing(60, 60), 0, 0]},
        "leg1": {"rotation": [f"-{swing(60, 60)}", 0, 0]}, "leg2": {"rotation": [f"-{swing(60, 60)}", 0, 0]},
        "tail": {"rotation": ["10 + math.sin(query.anim_time * 400) * 10", 0, 0]}}}}
    entity_files(ident, name, comps, bones, (64, 32), paint, anims, None, ("#966E46", "#D2D7E1"),
                 loot_table=m.loot(("ponce:sickle_claw", 0, 1, 1)), bounds=(1.5, 1))

    def claw(img):
        for i in range(10):
            img.putpixel((3 + i, 12 - int((i * i) / 12)), (210, 215, 225, 255))
            img.putpixel((3 + i, 13 - int((i * i) / 12)), (150, 155, 165, 255))
    m.drop_item("sickle_claw", "§fSickle Claw", claw)


# ================================================================ TANUKI (Lv 30)

def tanuki():
    ident, name = "ponce:tanuki", "tanuki"
    comps = m.base_components(["tanuki", "yokai", "monster"], hp=160, damage=12, speed=0.22, box=(1.0, 1.1), loot=name)
    comps.update({
        "minecraft:knockback_resistance": {"value": 0.7},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.2, "track_target": True, "cooldown_time": 1.8},
        **m.hostile_to_players(12),
    })
    legs = [("leg0", [-4, 0, -3], [0, 30]), ("leg1", [1, 0, -3], [12, 30]), ("leg2", [-4, 0, 3], [24, 30]), ("leg3", [1, 0, 3], [36, 30])]
    bones = [
        {"name": "body", "pivot": [0, 7, 0], "cubes": [cube([-5, 3, -5], [10, 9, 11], [0, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 10, -5], "cubes": [
            cube([-3.5, 8, -10], [7, 6, 5], [40, 44]), cube([-1.5, 8, -12], [3, 2, 2], [24, 56]),
            cube([-3.5, 14, -8], [2, 2, 1], [36, 56]), cube([1.5, 14, -8], [2, 2, 1], [36, 56])]},
        {"name": "tail", "parent": "body", "pivot": [0, 6, 6], "cubes": [cube([-2, 3, 6], [4, 4, 7], [0, 44])]},
    ] + [{"name": n, "parent": "body", "pivot": [o[0] + 1.5, 3, o[2] + 1.5], "cubes": [cube(o, [3, 3, 3], uv)]} for n, o, uv in legs]

    def paint(img):
        fur, dark, cream = (130, 96, 64), (50, 40, 34), (220, 200, 160)
        paint_box(img, (0, 0), (10, 9, 11), {"default": fur, "bottom": cream}, noise=14)
        paint_box(img, (40, 44), (7, 6, 5), {"default": fur}, noise=10)
        px = img.load()
        for x in range(45, 52):  # the dark mask across the eyes (head front face)
            px[x, 51] = px[x, 52] = dark + (255,)
        px[46, 51] = px[50, 51] = (240, 220, 120, 255)
        paint_box(img, (24, 56), (3, 2, 2), {"default": cream}, noise=6)
        paint_box(img, (36, 56), (2, 2, 1), {"default": dark}, noise=6)
        paint_box(img, (0, 44), (4, 4, 7), {"default": fur}, noise=10)
        for x in range(0, 22, 4):  # striped tail
            for y in range(44, 55):
                px[x, y] = px[x + 1, y] = dark + (255,)
        for _, _, uv in legs:
            paint_box(img, uv, (3, 3, 3), {"default": dark}, noise=8)

    anims = {f"animation.ponce.{name}.waddle": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(40), 0, 0]}, "leg3": {"rotation": [swing(40), 0, 0]},
        "leg1": {"rotation": [f"-{swing(40)}", 0, 0]}, "leg2": {"rotation": [f"-{swing(40)}", 0, 0]},
        "body": {"rotation": [0, 0, f"math.sin(query.modified_distance_moved * 30) * 6 * query.modified_move_speed"]}}}}
    entity_files(ident, name, comps, bones, (64, 64), paint, anims, None, ("#826040", "#322822"),
                 loot_table=m.loot(("ponce:tanuki_leaf", 1, 1, 1)), bounds=(1.5, 1.5))
    m.drop_item("tanuki_leaf", "§aTanuki Leaf", lambda img: (blob(img, 7.5, 7.5, 5, 3.5, (90, 150, 60, 255), noise=10),
                                                           [img.putpixel((x, x // 2 + 4), (60, 110, 40, 255)) for x in range(3, 13)]))


# ================================================================ BOSSES

def boss_components(families, hp, damage, speed, box, loot, scale, xp):
    comps = m.base_components(families + ["monster", "ponce_boss"], hp=hp, damage=damage, speed=speed, box=box, loot=loot)
    for k in ("minecraft:despawn", "minecraft:behavior.random_stroll", "minecraft:pushable", "minecraft:behavior.look_at_player"):
        comps.pop(k, None)
    comps.update({
        "minecraft:scale": {"value": scale},
        "minecraft:boss": {"should_darken_sky": True, "hud_range": 40},
        "minecraft:persistent": {},
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}, {"cause": "suffocation", "deals_damage": "no"}]},
        "minecraft:experience_reward": {"on_death": str(xp)},
        "minecraft:follow_range": {"value": 32, "max": 32},
        "minecraft:fire_immune": {},
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.2, "track_target": True, "cooldown_time": 1.6},
        "minecraft:behavior.nearest_attackable_target": {
            "priority": 3, "must_see": False, "reselect_targets": True, "within_radius": 28, "entity_types": m.PLAYER_TARGET},
        "minecraft:behavior.look_at_player": {"priority": 4, "look_distance": 28},
    })
    return comps


def boss_files(ident, name, comps, bones, tex, painter, base_anims, poses, egg, loot_table, extra_props=None, groups=None, events=None,
               materials=None, bounds=(4, 5)):
    """Writes a boss whose synced ponce:pose (0 idle, 1.. named poses) drives an animation controller."""
    props = {"ponce:pose": {"type": "int", "range": [0, max(1, len(poses))], "default": 0, "client_sync": True}}
    props.update(extra_props or {})
    ent = m.bp_entity(ident, comps, groups, events)
    ent["minecraft:entity"]["description"]["properties"] = props
    write_json(f"{BP}/entities/{name}.json", ent)
    write_json(f"{BP}/loot_tables/entities/{name}.json", loot_table)
    img = Image.new("RGBA", tex, (0, 0, 0, 0))
    painter(img)
    save(img, f"{RP}/textures/entity/{name}.png")
    write_json(f"{RP}/models/entity/{name}.geo.json", m.geometry(f"geometry.ponce.{name}", *tex, bones, bounds=bounds))
    anims = dict(base_anims)
    for pname, pbones in poses.items():
        anims[f"animation.ponce.{name}.{pname}"] = {"loop": True, "bones": pbones}
    write_json(f"{RP}/animations/{name}.animation.json", {"format_version": "1.8.0", "animations": anims})
    states = {"idle": {"transitions": [{p: f"query.property('ponce:pose') == {i + 1}"} for i, p in enumerate(poses)]}}
    for i, p in enumerate(poses):
        states[p] = {"animations": [p], "transitions": [{"idle": f"query.property('ponce:pose') != {i + 1}"}]}
    write_json(f"{RP}/animation_controllers/{name}.animation_controllers.json", {"format_version": "1.10.0", "animation_controllers": {
        f"controller.animation.ponce.{name}": {"initial_state": "idle", "states": states}}})
    short = {k.split(".")[-1]: k for k in anims}
    write_json(f"{RP}/entity/{name}.entity.json", m.rp_entity(
        ident, name, {**short, "pose": f"controller.animation.ponce.{name}", "look_at_target": "animation.common.look_at_target"},
        [k.split(".")[-1] for k in base_anims] + ["pose", "look_at_target"], egg, materials=materials))


def kitsune():
    ident, name = "ponce:kitsune", "kitsune"
    comps = boss_components(["kitsune", "yokai"], 1600, 9, 0.3, (1.0, 1.2), name, 2.2, 140)
    legs = [("leg0", [-3.5, 0, -6], [0, 30]), ("leg1", [1.5, 0, -6], [8, 30]), ("leg2", [-3.5, 0, 4], [16, 30]), ("leg3", [1.5, 0, 4], [24, 30])]
    bones = [
        {"name": "body", "pivot": [0, 8, 0], "cubes": [cube([-3.5, 6, -7], [7, 6, 14], [0, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 10, -7], "cubes": [
            cube([-3, 8, -12], [6, 6, 5], [42, 0]), cube([-1.5, 8, -15], [3, 3, 3], [42, 11]),
            cube([-3, 14, -10], [2, 3, 1], [54, 11]), cube([1, 14, -10], [2, 3, 1], [54, 11])]},
    ] + [{"name": n, "parent": "body", "pivot": [o[0] + 1, 6, o[2] + 1], "cubes": [cube(o, [2, 6, 2], uv)]} for n, o, uv in legs]
    for i in range(9):  # nine tails, fanned out behind
        bones.append({"name": f"tail{i}", "parent": "body", "pivot": [0, 10, 7], "rotation": [-35 - abs(i - 4) * 4, (i - 4) * 14, 0],
                      "cubes": [cube([-1, 9, 7], [2, 2, 11], [0, 40])]})

    def paint(img):
        white, red, gold = (240, 236, 228), (200, 40, 50), (230, 190, 80)
        paint_box(img, (0, 0), (7, 6, 14), {"default": white, "top": white}, noise=8)
        paint_box(img, (42, 0), (6, 6, 5), {"default": white}, noise=6)
        paint_box(img, (42, 11), (3, 3, 3), {"default": white}, noise=6)
        paint_box(img, (54, 11), (2, 3, 1), {"default": white, "front": red}, noise=6)
        px = img.load()
        fx, fy = 47, 5  # face: red markings and golden eyes
        for x in range(fx, fx + 6):
            px[x, fy] = red + (255,)
        px[fx + 1, fy + 2] = px[fx + 4, fy + 2] = gold + (255,)
        for _, _, uv in legs:
            paint_box(img, uv, (2, 6, 2), {"default": white, "bottom": red}, noise=6)
        paint_box(img, (0, 40), (2, 2, 11), {"default": white}, noise=8)
        for x in range(0, 26, 2):  # tails tipped with foxfire blue
            px[x, 41] = (120, 200, 255, 255)
        for y in range(0, 14, 4):  # red swirl markings on the flanks
            for x in range(14, 21):
                px[x, y + 2] = red + (255,)

    tails = {f"tail{i}": {"rotation": [f"math.sin(query.anim_time * 90 + {i * 40}) * 8", f"math.sin(query.anim_time * 70 + {i * 30}) * 6", 0]} for i in range(9)}
    base = {f"animation.ponce.{name}.walk": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(45), 0, 0]}, "leg3": {"rotation": [swing(45), 0, 0]},
        "leg1": {"rotation": [f"-{swing(45)}", 0, 0]}, "leg2": {"rotation": [f"-{swing(45)}", 0, 0]}, **tails}}}
    poses = {"cast": {"head": {"rotation": [-30, 0, 0]}, **{f"tail{i}": {"rotation": [-25, (i - 4) * 6, 0]} for i in range(9)}}}
    boss_files(ident, name, comps, bones, (64, 64), paint, base, poses, ("#F0ECE4", "#C82832"),
               m.loot(("ponce:fox_tail", 1, 1, 1), ("ponce:tanuki_leaf", 1, 3, 1)), materials={"default": "entity_alphatest"}, bounds=(4, 3))
    # The foxfire illusions: same look, 1 HP, they burst when struck
    icomps = m.base_components(["kitsune", "yokai", "monster", "ponce_illusion"], hp=1, damage=3, speed=0.3, box=(1.0, 1.2), loot="kitsune_illusion")
    icomps.pop("minecraft:despawn")
    icomps.update({"minecraft:scale": {"value": 2.2}, "minecraft:fire_immune": {},
                   "minecraft:behavior.hurt_by_target": {"priority": 1},
                   "minecraft:behavior.melee_attack": {"priority": 2, "speed_multiplier": 1.2, "track_target": True, "cooldown_time": 1.6},
                   **m.hostile_to_players(28)})
    write_json(f"{BP}/entities/kitsune_illusion.json", m.bp_entity("ponce:kitsune_illusion", icomps))
    write_json(f"{BP}/loot_tables/entities/kitsune_illusion.json", {"pools": []})
    rp = m.rp_entity("ponce:kitsune_illusion", name, {"walk": f"animation.ponce.{name}.walk", "look_at_target": "animation.common.look_at_target"},
                     ["walk", "look_at_target"], ("#F0ECE4", "#78C8FF"))
    rp["minecraft:client_entity"]["description"]["identifier"] = "ponce:kitsune_illusion"
    write_json(f"{RP}/entity/kitsune_illusion.entity.json", rp)
    m.drop_item("fox_tail", "§bFoxfire Tail", lambda img: (blob(img, 7.5, 8, 3.5, 6, (240, 236, 228, 255), noise=6),
                                                         blob(img, 7.5, 3.5, 2, 2, (120, 200, 255, 255), noise=4)))


def kappa():
    ident, name = "ponce:kappa", "kappa"
    comps = boss_components(["kappa", "yokai"], 1800, 11, 0.24, (0.9, 1.6), name, 2.0, 150)
    comps["minecraft:navigation.walk"] = {"avoid_water": False, "can_path_over_water": True, "can_swim": True}
    bones = [
        {"name": "body", "pivot": [0, 8, 0], "cubes": [cube([-4, 6, -3], [8, 8, 6], [0, 0])]},
        {"name": "shell", "parent": "body", "pivot": [0, 10, 3], "cubes": [cube([-5, 5, 3], [10, 10, 3], [28, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 14, 0], "cubes": [
            cube([-3.5, 14, -3.5], [7, 6, 7], [0, 16]), cube([-1.5, 15, -6], [3, 2, 3], [28, 16])]},
        {"name": "dish", "parent": "head", "pivot": [0, 20, 0], "cubes": [cube([-2.5, 20, -2.5], [5, 1, 5], [40, 16])]},
        {"name": "water", "parent": "dish", "pivot": [0, 20.6, 0], "cubes": [cube([-2, 20.6, -2], [4, 0.6, 4], [40, 24])]},
        {"name": "arm_l", "parent": "body", "pivot": [5, 13, 0], "cubes": [cube([4, 6, -1], [2, 8, 2], [0, 32])]},
        {"name": "arm_r", "parent": "body", "pivot": [-5, 13, 0], "cubes": [cube([-6, 6, -1], [2, 8, 2], [8, 32])]},
        {"name": "leg0", "parent": "body", "pivot": [-2, 6, 0], "cubes": [cube([-3.5, 0, -1.5], [3, 6, 3], [16, 32])]},
        {"name": "leg1", "parent": "body", "pivot": [2, 6, 0], "cubes": [cube([0.5, 0, -1.5], [3, 6, 3], [28, 32])]},
    ]

    def paint(img):
        skin, shell, belly = (90, 150, 90), (70, 90, 50), (200, 200, 130)
        paint_box(img, (0, 0), (8, 8, 6), {"default": skin, "front": belly}, noise=10)
        paint_box(img, (28, 0), (10, 10, 3), {"default": shell}, noise=12)
        px = img.load()
        for x in range(28, 54, 4):  # shell plates
            for y in range(3, 16, 4):
                px[x, y] = (40, 54, 30, 255)
        paint_box(img, (0, 16), (7, 6, 7), {"default": skin, "top": (40, 60, 40)}, noise=10)
        paint_box(img, (28, 16), (3, 2, 3), {"default": (220, 180, 60)}, noise=6)
        paint_box(img, (40, 16), (5, 1, 5), {"default": (200, 200, 200)}, noise=6)
        paint_box(img, (40, 24), (4, 0.6, 4), {"default": (80, 160, 230)}, noise=8)
        for uv in ((0, 32), (8, 32)):
            paint_box(img, uv, (2, 8, 2), {"default": skin}, noise=8)
        for uv in ((16, 32), (28, 32)):
            paint_box(img, uv, (3, 6, 3), {"default": skin}, noise=8)
        eyes(img, 7, 23, 3, (250, 220, 60, 255))

    base = {f"animation.ponce.{name}.walk": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(35), 0, 0]}, "leg1": {"rotation": [f"-{swing(35)}", 0, 0]},
        "arm_l": {"rotation": [f"-{swing(30)}", 0, 0]}, "arm_r": {"rotation": [swing(30), 0, 0]},
        "water": {"scale": ["query.property('ponce:dish') == 1 ? 1 : 0"] * 3}}}}
    poses = {
        "bow": {"body": {"rotation": [55, 0, 0]}, "arm_l": {"rotation": [-20, 0, 0]}, "arm_r": {"rotation": [-20, 0, 0]}},
        "spin": {"body": {"rotation": [80, "query.anim_time * 1080", 0]}, "head": {"scale": 0.6}},
    }
    boss_files(ident, name, comps, bones, (64, 64), paint, base, poses, ("#5A965A", "#50A0E6"),
               m.loot(("ponce:kappa_scale", 1, 1, 1), ("ponce:tanuki_leaf", 1, 3, 1)),
               extra_props={"ponce:dish": {"type": "int", "range": [0, 1], "default": 1, "client_sync": True}}, bounds=(3, 4))
    m.drop_item("kappa_scale", "§aKappa Scale", lambda img: (blob(img, 7.5, 7.5, 5.5, 5, (70, 90, 50, 255), noise=8),
                                                           blob(img, 7.5, 7.5, 2.5, 2, (90, 150, 90, 255), noise=6)))


def tengu():
    ident, name = "ponce:tengu", "tengu"
    comps = boss_components(["tengu", "yokai"], 1700, 10, 0.28, (0.8, 2.0), name, 1.9, 160)
    flyer(comps, speed=0.2, height=(2, 6))
    bones = [
        {"name": "body", "pivot": [0, 18, 0], "cubes": [cube([-4, 12, -2], [8, 12, 4], [0, 0])]},
        {"name": "head", "parent": "body", "pivot": [0, 24, 0], "cubes": [
            cube([-4, 24, -4], [8, 8, 8], [24, 0]), cube([-1, 26, -8], [2, 2, 4], [44, 40]), cube([-2, 32, -2], [4, 1, 4], [32, 50])]},
        {"name": "arm_l", "parent": "body", "pivot": [5, 22, 0], "cubes": [cube([4, 12, -2], [3, 12, 4], [0, 16])]},
        {"name": "arm_r", "parent": "body", "pivot": [-5, 22, 0], "cubes": [cube([-7, 12, -2], [3, 12, 4], [14, 16])]},
        {"name": "fan", "parent": "arm_r", "pivot": [-5.5, 12, 0], "cubes": [cube([-8, 4, -0.5], [5, 8, 1], [48, 48])]},
        {"name": "wing_l", "parent": "body", "pivot": [2, 22, 2], "cubes": [cube([2, 10, 2], [14, 14, 1], [0, 34])]},
        {"name": "wing_r", "parent": "body", "pivot": [-2, 22, 2], "cubes": [cube([-16, 10, 2], [14, 14, 1], [0, 34])]},
        {"name": "leg0", "parent": "body", "pivot": [-2, 12, 0], "cubes": [cube([-4, 0, -2], [4, 12, 4], [28, 16]), cube([-4, -2, -3], [4, 2, 6], [44, 26])]},
        {"name": "leg1", "parent": "body", "pivot": [2, 12, 0], "cubes": [cube([0, 0, -2], [4, 12, 4], [28, 16]), cube([0, -2, -3], [4, 2, 6], [44, 26])]},
    ]

    def paint(img):
        robe, red, black = (230, 228, 220), (190, 40, 40), (30, 30, 36)
        paint_box(img, (0, 0), (8, 12, 4), {"default": robe}, noise=8)
        px = img.load()
        for y in range(4, 16):  # a dark sash and pom-poms
            px[12, y] = px[13, y] = black + (255,)
        paint_box(img, (24, 0), (8, 8, 8), {"default": red, "top": black}, noise=8)
        paint_box(img, (44, 40), (2, 2, 4), {"default": red}, noise=6)
        paint_box(img, (32, 50), (4, 1, 4), {"default": black}, noise=4)
        for uv in ((0, 16), (14, 16)):
            paint_box(img, uv, (3, 12, 4), {"default": robe, "bottom": red}, noise=8)
        paint_box(img, (48, 48), (5, 8, 1), {"default": (60, 50, 40)}, noise=10)
        paint_box(img, (0, 34), (14, 14, 1), {"default": black}, noise=14)
        for x in range(0, 30, 3):  # feather edges
            px[x, 47] = (70, 70, 80, 255)
        paint_box(img, (28, 16), (4, 12, 4), {"default": (40, 40, 60)}, noise=8)
        paint_box(img, (44, 26), (4, 2, 6), {"default": (120, 84, 50)}, noise=6)
        fx, fy = 32, 8  # fierce brows and eyes
        for x in range(fx + 1, fx + 7):
            px[x, fy + 2] = black + (255,)
        px[fx + 2, fy + 3] = px[fx + 5, fy + 3] = (250, 220, 60, 255)

    flap = "math.sin(query.anim_time * 400) * 25"
    base = {f"animation.ponce.{name}.fly": {"loop": True, "bones": {
        "wing_l": {"rotation": [0, f"-20 + {flap}", 0]}, "wing_r": {"rotation": [0, f"20 - {flap}", 0]},
        "leg0": {"rotation": [15, 0, 0]}, "leg1": {"rotation": [10, 0, 0]}}}}
    poses = {
        "dive": {"body": {"rotation": [70, 0, 0]}, "wing_l": {"rotation": [0, -70, 0]}, "wing_r": {"rotation": [0, 70, 0]}},
        "gust": {"arm_r": {"rotation": ["-90 + math.sin(query.anim_time * 600) * 60", 0, 0]}},
        "grounded": {"body": {"rotation": [25, 0, 0]}, "wing_l": {"rotation": [0, 30, -40]}, "wing_r": {"rotation": [0, -30, 40]}},
    }
    boss_files(ident, name, comps, bones, (64, 64), paint, base, poses, ("#BE2828", "#1E1E24"),
               m.loot(("ponce:tengu_feather", 1, 1, 1), ("ponce:washi_paper", 2, 4, 1)), bounds=(5, 5))
    m.drop_item("tengu_feather", "§8Tengu Feather", lambda img: [
        (img.putpixel((4 + i, 12 - i), (30, 30, 36, 255)), img.putpixel((5 + i, 12 - i), (70, 70, 80, 255)),
         img.putpixel((4 + i, 11 - i), (70, 70, 80, 255))) for i in range(9)])


def oni():
    ident, name = "ponce:oni", "oni"
    comps = boss_components(["oni", "yokai"], 4500, 16, 0.24, (1.2, 2.6), name, 2.6, 260)
    groups = {"ponce:enraged": {"minecraft:attack": {"damage": 20}, "minecraft:movement": {"value": 0.3}}}
    events = {"ponce:enrage": {"add": {"component_groups": ["ponce:enraged"]}}}
    bones = [
        {"name": "body", "pivot": [0, 14, 0], "cubes": [cube([-7, 14, -4], [14, 14, 8], [0, 0]), cube([-7.5, 11, -4.5], [15, 4, 9], [0, 46])]},
        {"name": "head", "parent": "body", "pivot": [0, 28, 0], "cubes": [
            cube([-4, 28, -4], [8, 8, 8], [44, 0]),
            cube([-4, 35, -1], [2, 4, 2], [76, 0]), cube([2, 35, -1], [2, 4, 2], [76, 0]),  # horns
            cube([-4, 34, -4.5], [8, 3, 1], [84, 0])]},  # wild hair over the brow
        {"name": "arm_l", "parent": "body", "pivot": [9, 26, 0], "cubes": [cube([7, 12, -2.5], [5, 15, 5], [0, 22])]},
        {"name": "arm_r", "parent": "body", "pivot": [-9, 26, 0], "cubes": [cube([-12, 12, -2.5], [5, 15, 5], [20, 22])]},
        {"name": "kanabo", "parent": "arm_r", "pivot": [-9.5, 13, 0], "cubes": [
            cube([-10.5, 11.5, -6], [2, 2, 6], [104, 0]), cube([-12, 10, -22], [5, 5, 16], [48, 42])]},
        {"name": "leg0", "parent": "body", "pivot": [-3.5, 14, 0], "cubes": [cube([-6.5, 0, -3], [6, 14, 6], [40, 22])]},
        {"name": "leg1", "parent": "body", "pivot": [3.5, 14, 0], "cubes": [cube([0.5, 0, -3], [6, 14, 6], [64, 22])]},
    ]

    def paint(img):
        red, dark, tiger, iron = (190, 50, 40), (110, 26, 22), (220, 160, 50), (50, 50, 56)
        paint_box(img, (0, 0), (14, 14, 8), {"default": red, "top": red}, noise=12)
        paint_box(img, (0, 46), (15, 4, 9), {"default": tiger}, noise=10)
        px = img.load()
        for x in range(0, 48, 3):  # tiger stripes on the loincloth
            for y in range(46, 59):
                if (x + y) % 6 == 0:
                    px[x, y] = (40, 30, 20, 255)
        paint_box(img, (44, 0), (8, 8, 8), {"default": red, "top": (30, 26, 24)}, noise=10)
        paint_box(img, (76, 0), (2, 4, 2), {"default": (236, 226, 196)}, noise=6)
        paint_box(img, (84, 0), (8, 3, 1), {"default": (30, 26, 24)}, noise=8)
        fx, fy = 52, 8  # glaring eyes and tusks
        px[fx + 1, fy + 3] = px[fx + 2, fy + 3] = px[fx + 5, fy + 3] = px[fx + 6, fy + 3] = (255, 220, 60, 255)
        px[fx + 2, fy + 6] = px[fx + 5, fy + 6] = (240, 236, 220, 255)
        for uv in ((0, 22), (20, 22)):
            paint_box(img, uv, (5, 15, 5), {"default": red}, noise=10)
        for uv in ((40, 22), (64, 22)):
            paint_box(img, uv, (6, 14, 6), {"default": dark}, noise=10)
        paint_box(img, (104, 0), (2, 2, 6), {"default": (90, 60, 40)}, noise=6)
        paint_box(img, (48, 42), (5, 5, 16), {"default": iron}, noise=10)
        for x in range(48, 90, 3):  # studs
            for y in range(58, 63, 2):
                px[x, y] = (150, 150, 160, 255)

    base = {f"animation.ponce.{name}.walk": {"loop": True, "bones": {
        "leg0": {"rotation": [swing(28), 0, 0]}, "leg1": {"rotation": [f"-{swing(28)}", 0, 0]},
        "arm_l": {"rotation": [f"-{swing(18)}", 0, 0]}, "arm_r": {"rotation": [f"-25 + {swing(18)}", 0, 0]}}}}
    poses = {
        "raise": {"arm_r": {"rotation": [-170, 0, 0]}, "arm_l": {"rotation": [-140, 0, 0]}, "head": {"rotation": [-15, 0, 0]}},
        "slam": {"arm_r": {"rotation": [-20, 0, 0]}, "arm_l": {"rotation": [-20, 0, 0]}, "body": {"rotation": [25, 0, 0]}},
        "roar": {"head": {"rotation": [-35, 0, 0]}, "arm_l": {"rotation": [-30, 0, -40]}, "arm_r": {"rotation": [-30, 0, 40]}},
    }
    boss_files(ident, name, comps, bones, (128, 64), paint, base, poses, ("#BE3228", "#323238"),
               m.loot(("ponce:oni_horn", 1, 1, 1), ("ponce:tamahagane_ingot", 3, 5, 1), ("ponce:raw_tamahagane", 2, 4, 1)),
               groups=groups, events=events, bounds=(6, 10))
    m.drop_item("oni_horn", "§cOni Horn", lambda img: [
        (img.putpixel((5 + i // 2, 13 - i), (236, 226, 196, 255)), img.putpixel((6 + i // 2, 13 - i), (200, 190, 160, 255))) for i in range(11)])


# ================================================================ ARMOR: the Yokai Regalia

ARMOR = [
    # key, name, slot, wearable slot, protection, durability, enchant slot, layer, geometry, parent variable
    ("kitsune_mask", "§bKitsune Mask", "head", "slot.armor.head", 4, 560, "armor_head", 1, "helmet", "helmet_layer_visible"),
    ("kappa_cuirass", "§aKappa Shell Cuirass", "chest", "slot.armor.chest", 9, 720, "armor_torso", 1, "chestplate", "chest_layer_visible"),
    ("tengu_hakama", "§8Tengu Hakama", "legs", "slot.armor.legs", 7, 680, "armor_legs", 2, "leggings", "leg_layer_visible"),
    ("oni_greaves", "§cOni-Iron Greaves", "feet", "slot.armor.feet", 3, 600, "armor_feet", 1, "boots", "boot_layer_visible"),
]


def armor():
    # Worn textures in the standard armor layout (64x32): layer 1 = helmet, chest and boots; layer 2 = leggings
    l1 = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    # helmet: a white fox mask with red markings
    paint_box(l1, (0, 0), (8, 8, 8), {"default": (236, 232, 226), "top": (236, 232, 226)}, noise=6)
    px = l1.load()
    for x in range(9, 15):
        px[x, 9] = (200, 40, 50, 255)  # brow marking
    px[10, 11] = px[13, 11] = (20, 20, 20, 255)
    for x in range(10, 14):
        px[x, 14] = (200, 40, 50, 255)
    # chest: a green kappa-shell cuirass
    paint_box(l1, (16, 16), (8, 12, 4), {"default": (80, 104, 56)}, noise=10)
    paint_box(l1, (40, 16), (4, 12, 4), {"default": (66, 86, 46)}, noise=10)
    for x in range(16, 40, 3):
        for y in range(20, 32, 3):
            px[x, y] = (46, 62, 32, 255)
    # boots: black-red oni iron
    paint_box(l1, (0, 16), (4, 12, 4), {"default": (60, 40, 40), "bottom": (40, 30, 30)}, noise=8)
    for x in range(0, 16, 2):
        px[x, 27] = (180, 50, 40, 255)
    os.makedirs(f"{RP}/textures/models/armor", exist_ok=True)
    save(l1, f"{RP}/textures/models/armor/yokai_1.png")
    l2 = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    paint_box(l2, (0, 16), (4, 12, 4), {"default": (34, 34, 52)}, noise=8)  # tengu hakama: dark indigo pleats
    paint_box(l2, (16, 16), (8, 12, 4), {"default": (34, 34, 52)}, noise=8)
    p2 = l2.load()
    for x in range(0, 40, 3):
        for y in range(16, 32):
            if p2[x, y][3]:
                p2[x, y] = (60, 60, 84, 255)
    save(l2, f"{RP}/textures/models/armor/yokai_2.png")

    icons = {
        "kitsune_mask": lambda img: (blob(img, 7.5, 7.5, 6, 6, (236, 232, 226, 255), noise=4),
                                     [img.putpixel((x, 5), (200, 40, 50, 255)) for x in range(4, 12)],
                                     img.putpixel((5, 7), (20, 20, 20, 255)), img.putpixel((10, 7), (20, 20, 20, 255))),
        "kappa_cuirass": lambda img: (fill(img, 3, 2, 10, 12, (80, 104, 56, 255), noise=10),
                                      [img.putpixel((x, y), (46, 62, 32, 255)) for x in range(4, 13, 3) for y in range(4, 14, 3)]),
        "tengu_hakama": lambda img: (fill(img, 3, 2, 10, 7, (34, 34, 52, 255), noise=6), fill(img, 3, 9, 4, 5, (34, 34, 52, 255), noise=6),
                                     fill(img, 9, 9, 4, 5, (34, 34, 52, 255), noise=6)),
        "oni_greaves": lambda img: (fill(img, 3, 5, 4, 8, (60, 40, 40, 255), noise=8), fill(img, 9, 5, 4, 8, (60, 40, 40, 255), noise=8),
                                    [img.putpixel((x, 12), (180, 50, 40, 255)) for x in range(3, 13)]),
    }
    for key, name, short, wslot, prot, dur, ench, layer, geo, var in ARMOR:
        m.drop_item(key, name, icons[key], extra={
            "minecraft:max_stack_size": 1,
            "minecraft:wearable": {"slot": wslot, "protection": prot},
            "minecraft:durability": {"max_durability": dur},
            "minecraft:enchantable": {"slot": ench, "value": 15},
            "minecraft:repairable": {"repair_items": [{"items": ["ponce:tamahagane_ingot"], "repair_amount": dur // 3}]},
            "minecraft:tags": {"tags": ["ponce:yokai_regalia", f"ponce:armor_{short}"]},
        })
        # drop_item puts items in the "items" menu; armor belongs under equipment
        path = f"{BP}/items/{key}.json"
        if os.path.exists(path):
            data = json.load(open(path))
            data["minecraft:item"]["description"]["menu_category"] = {"category": "equipment"}
            write_json(path, data)
        write_json(f"{RP}/attachables/{key}.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {
            "identifier": f"ponce:{key}",
            "materials": {"default": "armor", "enchanted": "armor_enchanted"},
            "textures": {"default": f"textures/models/armor/yokai_{layer}", "enchanted": "textures/misc/enchanted_item_glint"},
            "geometry": {"default": f"geometry.humanoid.armor.{geo}"},
            "scripts": {"parent_setup": f"variable.{var} = 0.0;"},
            "render_controllers": ["controller.render.armor"],
        }}})


def yokai_soul():
    """Dropped (15%) by the three yokai mini-bosses. Powers the Infusion Table."""
    def soul(img):
        blob(img, 7.5, 8.5, 4.5, 5, (150, 210, 255, 200), noise=8)
        blob(img, 7.5, 9, 2.5, 3, (240, 250, 255, 255), noise=4)
        for i in range(4):  # a wisp of a tail
            img.putpixel((9 + i // 2, 3 + i), (150, 210, 255, 220))
    m.drop_item("yokai_soul", "§bYokai Soul", soul, extra={"minecraft:glint": True})


def resources():
    path = f"{RP}/textures/item_texture.json"
    data = json.load(open(path))
    data["texture_data"].update(m.ITEM_TEXTURES)
    write_json(path, data)
    sounds_path = f"{RP}/sounds.json"
    sounds = json.load(open(sounds_path))
    sounds["entity_sounds"]["entities"].update({
        "ponce:kasa_obake": {"volume": 0.8, "pitch": [1.3, 1.5], "events": {"hurt": "mob.slime.small", "death": "mob.slime.small", "step": {"sound": "mob.slime.small", "volume": 0.3}}},
        "ponce:chochin_obake": {"volume": 0.8, "pitch": [0.8, 1.0], "events": {"ambient": "mob.blaze.breathe", "hurt": "mob.blaze.hit", "death": "mob.blaze.death"}},
        "ponce:kamaitachi": {"volume": 0.8, "pitch": [1.4, 1.6], "events": {"ambient": "mob.fox.ambient", "hurt": "mob.fox.hurt", "death": "mob.fox.death"}},
        "ponce:tanuki": {"volume": 1.0, "pitch": [0.7, 0.8], "events": {"ambient": "mob.panda.idle", "hurt": "mob.panda.hurt", "death": "mob.panda.death"}},
        "ponce:kitsune": {"volume": 1.4, "pitch": [0.9, 1.0], "events": {"ambient": "mob.fox.screech", "hurt": "mob.fox.hurt", "death": "mob.fox.death"}},
        "ponce:kitsune_illusion": {"volume": 1.0, "pitch": [1.1, 1.2], "events": {"ambient": "mob.fox.screech", "death": "mob.fox.death"}},
        "ponce:kappa": {"volume": 1.4, "pitch": [0.6, 0.7], "events": {"ambient": "mob.frog.ambient", "hurt": "mob.frog.hurt", "death": "mob.frog.death"}},
        "ponce:tengu": {"volume": 1.4, "pitch": [0.8, 0.9], "events": {"ambient": "mob.parrot.idle", "hurt": "mob.phantom.hurt", "death": "mob.phantom.death"}},
        "ponce:oni": {"volume": 2.0, "pitch": [0.4, 0.5], "events": {"ambient": "mob.ravager.ambient", "hurt": "mob.ravager.hurt", "death": "mob.ravager.death",
                                                                     "step": {"sound": "mob.ravager.step", "volume": 1.0}}},
    })
    write_json(sounds_path, sounds)
    names = {"kasa_obake": "Kasa-obake", "chochin_obake": "Chochin-obake", "kamaitachi": "Kamaitachi", "tanuki": "Tanuki",
             "kitsune": "Kasumi, the Nine-Tailed Kitsune", "kitsune_illusion": "Kasumi, the Nine-Tailed Kitsune",
             "kappa": "Mizuchi, the River Kappa", "tengu": "Hayate, the Mountain Tengu", "oni": "Akagane, the Oni Warlord"}
    langp = f"{RP}/texts/en_US.lang"
    lines = [l for l in open(langp).read().splitlines() if not any(f"ponce:{k}." in l for k in names)]
    for k, n in names.items():
        lines += [f"entity.ponce:{k}.name={n}", f"item.spawn_egg.entity.ponce:{k}.name={n} Spawn Egg"]
    with open(langp, "w") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    kasa_obake()
    chochin_obake()
    kamaitachi()
    tanuki()
    kitsune()
    kappa()
    tengu()
    oni()
    armor()
    yokai_soul()
    resources()
    print("Generated Floor 5 creatures, yokai and the Yokai Regalia.")
