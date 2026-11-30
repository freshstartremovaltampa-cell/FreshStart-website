# The Ascent of Ponce

A Minecraft Bedrock add-on. Explorers climb a floating tower, floor by floor, searching for the Fountain of Youth said to wait at the top. It runs fully offline in single-player worlds, and all progress is saved in the world.

## Install
1. Run `./build.sh`. It creates `dist/AscentOfPonce.mcaddon`.
2. Open that file on your device. Minecraft imports both packs.
3. Create a world, then under **Add-Ons** turn on the behavior pack. The resource pack is added with it.
4. Spawn in. You get a **Wayfarer's Compass**. Use it to open the menu.

For testing, run `/tag @s add ponce_dev` (cheats on) to show **Dev Tools** in the menu. It has buttons for EXP, mastery, **+1,000 / +10,000 Col**, **Unlock all floors** (travel to every floor from Map & Travel), all weapons, all skills, a job kit, jobs to level 20, the quest givers, and a progress reset. Remove the tag with `/tag @s remove ponce_dev`.

## EXP rate
All EXP gains are **15% higher**: combat EXP from kills, quests and guardians, and job XP for Mining, Smithing and Cooking. Quest reward text shows the boosted amounts. The rate is `XP_RATE` in `behavior_pack/scripts/config.js`.

## World defaults
- **No falling off the floors**: every floor is a floating island, and an unseen wind keeps you on it. Step past an island's edge and you're set back on solid ground just inside it, before you can fall. Players flying in creative can still roam around the islands. If you somehow fall anyway, the tower catches you and returns you to the floor.
- **Keep Inventory is turned on** the first time the add-on runs in a world (new or existing), so a death on a floor doesn't scatter your forged weapons and Relics. It's only set once: if you turn it off in the world settings, it stays off.

## Phase 1 (done)
- **Levels and EXP** from kills. Level cap 100, 3 stat points per level.
- **Stats**
  - STR: +2% melee damage per point
  - DEX: +1% crit chance per point
  - AGI: dodge chance; Speed I at 15, Speed II at 30
  - VIT: +2 hearts per 5 points
- **Weapon mastery** for 8 weapon types: sword, dagger, rapier, hammer, axe, spear, katana, greatsword. It grows slowly from kills (scaled by how tough the mob is), hits and minutes spent actively fighting with that weapon. Gains shrink as mastery rises, and it adds up to +25% damage. Vanilla swords, axes, mace and trident already count.
  - Pace with nonstop fighting of ordinary mobs: first skill (25) in about 45 min, 150 in about 5 h, 375 in about 12 h, 600 (Dual Wield) in about 21 h. Floor guardians give +12 mastery each.
- **Skill catalogue**: 24 skills, unlocked by mastery plus stats. Examples: Ground Slam (hammer) and Dual Wield (sword 600 mastery, Lv 25, DEX 40, STR 20).
- **Menu**: Status and stat allocation, Skills, Mastery, Journal (lore), Settings.
- **HUD** above the hotbar showing HP bar, level and EXP. Hitting an enemy shows its name, level and HP bar.

## Tower mobs
Custom RPG mobs, no vanilla reskins. They spawn in the overworld for now, and move to their floors once floors exist.

### Floor 1
| Mob | Lv | HP | Behavior | Drops |
|---|---|---|---|---|
| Meadow Jelly | 1 | 12 | Hostile, slow, bouncy | Jelly Gel |
| Thornback Hare | 2 | 8 | Fast and skittish: flees players, kicks back hard once hit | Raw Hare, Thorn Quill |
| Field Wasp | 2 | 6 | Flying, hostile, poison sting | Wasp Stinger, Wasp Wing |
| Tusk Boar | 3 | 24 | Neutral: grazes, charges when hit, herd defends | Raw Boar Meat, Boar Hide, Boar Tusk (10%) |
| Burrow Mole | 3 | 16 | Hides under a dirt mound, untouchable; bursts out when you get within 4 blocks | Mole Claw, Raw Copper (30%) |
| Moss Golemite | 4 | 40 | Slow, heavy hitter. Hammers deal +50%, blades only 60% | Moss Clump, Cobblestone, Golemite Core (15%) |

### Floor 1 guardian: Ironhide, the Boar King
Lv 8, 1100 HP, twice the size of a Tusk Boar. A first-floor boss: tuned for a fight of about 3-4 minutes for a player around Lv 5-7 with an iron-tier weapon and their first weapon skill. His bite only reaches about as far as his snout, and he pauses 1.5 s between bites. The time is estimated, not yet measured in-game.
- **Summon** with the **Boar King's Call**, crafted from 3 Boar Tusks and 2 Boar Hides (tusk, hide-tusk-tusk, hide pattern). It only works once you've unlocked a weapon skill, and only inside the **Guardian's Arena** on Floor 1. Used anywhere else, it tells you the arena's direction and distance. He appears on the dais, and if he's dragged out of the arena he's pulled back.
- **Thick Hide**: wood, stone and gold weapons deal only 40% damage.
- **Charge**: every 12 s, a roar and a 1.25 s warning, then a straight-line charge for 7 damage and knockback. Step sideways to dodge.
- **Call the Herd**: at 70% and 40% HP he summons 2 hostile Tusk Boars (4 at most).
- **Earthshaker** (below 50%): stay right next to him and he rears up (1.5 s warning) and slams the ground for 6 damage to everyone within 4 blocks. Back off.
- **Enrage**: below 25% HP he gets a little faster, hits for 7, and charges every 8 s instead of 12.
- **Rewards**: Boar King's Crest, meat, hides, tusks, 600 EXP, +12 weapon mastery, 100 Col, and Floor 1 marked as cleared. That opens the Stair Gate for you.
- He leaves after 60 s with no player nearby, so a failed attempt doesn't leave him roaming.

Models, textures, loot and spawn rules come from `tools/gen_mobs.py`. Edit it and re-run `python3 tools/gen_mobs.py`.

## Phase 2 (done): skills and weapons
- **Using skills**: hold a Ponce weapon and press **use** (right-click, or long-press on mobile). **Sneak + use** cycles the equipped skill, or pick one under Menu > Skills. Vanilla weapons build mastery but can't use skills.
- **25 skills**: 19 active, with cooldowns, plus 6 passive. Every active skill is implemented:
  - Dash Slash, Triple Arc, Twin Tempest (sword)
  - Venom Edge, Shadow Step (dagger)
  - Flurry, Comet Lunge, Riposte (rapier)
  - Ground Slam, Concussion, Armor Break (hammer)
  - Cleave, Whirlwind (axe)
  - Piercing Line, Pole Vault, Keep-Away Sweep (spear)
  - Still Water (katana)
  - Titan Overhead, Gale Arc (greatsword)

  The passives are Backstab, Rend (bleed), Iaido Draw, Crimson Chain, Bulwark and Dual Wield.
- **Dual Wield**: with a Ponce sword in your offhand, each hit is followed by an offhand strike, and it unlocks **Twin Tempest** (six alternating strikes).
- **32 Ponce weapons** across 8 types:
  - **Starter**: one Wayfarer's weapon per type, chosen once on first login (see below).
  - **Tier I** (Lv 3), **Tier II** (Lv 5-8) and **Tier III** (Lv 18): **forged**, not crafted (see Phase 3 and Floor 3).
  - **Relic** (Lv 25; usable at half strength below that): Legendary quest rewards (see Phase 4).
  - **Hydra Relic** (Lv 30): dropped by the Mire Hydra (see Floor 2).

  The Armory page in the menu lists them with your requirements shown in green or red.
- **Starter weapon**: shortly after the welcome on first login, you choose a weapon type and get its **Wayfarer's** weapon. Players on older saves without one are offered it too, and it's also on the menu until chosen.
  - Starters deal 3-4 damage, weaker than every forged weapon (5+ damage), and are **unbreakable**.
  - They can't be forged or crafted, are only given once, and don't count as iron-tier against Ironhide.
  - They can use skills, so your first skill unlock is usable right away.
- **Requirements**: below a weapon's level or stats it deals 25% damage and can't use skills. The tooltip shows the requirements.
- **Each type handles differently**:

  | Type | Swing time | Trait |
  |---|---|---|
  | Sword | 0.5 s | Balanced |
  | Dagger | 0.3 s | Speed I while held |
  | Rapier | 0.4 s | 25% chance of a follow-up thrust |
  | Hammer | 0.9 s | Hits stagger the target |
  | Axe | 0.7 s | 30% splash to a nearby enemy |
  | Spear | 0.6 s | +25% damage from 2.5+ blocks |
  | Katana | 0.5 s | +10% crit chance |
  | Greatsword | 1.0 s | Knockback, but Slowness I while held |

  Swinging faster than the swing time scales damage down, to a minimum of 20%.
- **Durability**: Ponce weapons wear down per hit and per skill, can be repaired with iron ingots, and respect Unbreaking.
- **Dev Tools** (tag `ponce_dev`): give all weapons, and unlock all skills with high stats.

## Phase 3 (done): jobs
**Mining**, **Smithing** and **Cooking** each have their own level (1-50), shown under Menu > Jobs.

### Mining: regenerating ore nodes
| Ore | Mining Lv | Pickaxe | Regrows | Found at |
|---|---|---|---|---|
| Ember Copper | 1 | any | 30 s | y 0 to 80 |
| Ironheart | 1 | any pickaxe | 60 s | y -32 to 48 |
| Glimmer Silver | 12 | iron+ | 120 s | y -64 to 16 |
| Stormsteel | 16 | iron+ | 150 s | Floor 3 only: outcrops and the Stormsteel Quarry |

- A mined node turns into a **Depleted Node**, which can't be mined, then regrows. Timers use world time and are saved, so they survive restarts. Creative mode breaks nodes normally, for building.
- Mining above a node's level gives up to a 30% chance of double ore.
- Raw ore smelts into ingots in a furnace or blast furnace.
- **Coal**: every node you mine has a **25% chance** to turn up a lump of coal as well, so mining fuels its own smelting.

### Smithing: forging minigame
- Craft a **Smithing Forge** from 3 Ember Copper Ingots, 5 Bricks blocks and 1 Iron Block.
- Use it (right-click / long-press) and pick a weapon. The materials go in as a bar of hot metal, and you work it like a smith:
  - **Heat**: crouch at the forge to pump the bellows. The metal glows **cherry** (too cold to shape), **orange**, **yellow**, then **white**, where it starts to burn. It cools while you work; hammering only shapes orange or hotter metal, and striking it once it's gone dull **cracks** it.
  - **Shape**: the blade shows as 9 sections, tip to tang, beside the **outline** for this weapon type (a tapering sword, a broad axe head, a spear point, and so on). **Look left or right** along the forge to pick a section. Hold your **Smith's Hammer**, **look up** to raise it, and **swing your view down onto the forge**. A quick, full swing knocks **2** off that section; a slower swing or a punch knocks off **1**. Bring every section down to the outline, but not past it: metal you hammer away is gone.
  - **Quench**: once no section is thicker than the outline, strike the forge to plunge the blade. Do it while the metal is **orange** for the hardest steel.
  - You have two minutes. Stay within 6 blocks or the job is lost.
  - **You can see the work**: the blade lies on top of the forge while you work. Each section visibly shrinks as you hammer it, the whole blade glows by heat (dull, cherry, orange, yellow, white), and the quench sends up a burst of steam.
- **Smith's Hammer**: your first forge job comes with one. Otherwise craft it (3 Ironheart Ingots over 2 sticks, like a pickaxe) or buy it from Bram for 30 Col.
- **Recipes**: Tier I is Ironheart plus 1 Ember Copper (Smithing 1). Tier II is Ironheart plus 1 Glimmer Silver plus Floor 1 drops (Smithing 8).
- **Quality** comes from your work: how close the shape is to the outline (over-worked sections count extra), plus any cracks, burning, and the quench. A clean job is a Masterwork; a few small slips make it Fine or Standard. Your **Smithing level** then sets how likely you are to get the quality you earned; below that it drops a grade, and you're told when it happens:

  | Smithing | Chance of Fine (when earned) | Chance of Masterwork (when earned) |
  |---|---|---|
  | 1 | 25% | 5% |
  | 5 | 45% | 25% |
  | 10 | 70% | 50% |
  | 16 | 100% | 80% |
  | 20 | 100% | 100% |

  | Quality | Damage | Durability |
  |---|---|---|
  | Crude | 90% | starts 25% worn, wears faster |
  | Standard | 100% | normal |
  | Fine | 110% | 20% less wear |
  | Masterwork | 120% | 33% less wear |

  An unworked blank (time runs out) comes out Crude. Higher Smithing levels also make the metal cool more slowly.
- **Forged armor**: at the forge, choose **Weapons** or **Armor**. Every metal makes a full set (helmet, chestplate, leggings, boots), forged with the same heat, shape and quench work; each piece has its own outline (a domed helmet, a broad chestplate, leggings tapering to the knee, boots with toe and heel).

  | Set | Smithing | Materials (helmet / chest / legs / boots) | Armor (helmet / chest / legs / boots) |
  |---|---|---|---|
  | Ember Copper | 1 | 3 / 5 / 4 / 2 Ember Copper Ingots | 1 / 3 / 2 / 1 |
  | Ironheart | 4 | 3 / 5 / 4 / 2 Ironheart Ingots | 2 / 5 / 4 / 1 |
  | Glimmer Silver | 10 | Glimmer Silver Ingots + 1 Ironheart Ingot | 2 / 6 / 5 / 2 |
  | Stormsteel | 16 | Stormsteel Ingots + 1 Glimmer Silver Ingot | 3 / 7 / 6 / 3 |
  | Tamahagane | 22 | Tamahagane Ingots + 1 Stormsteel Ingot | 3 / 8 / 6 / 3 |

  Quality matters for armor too: **Crude** pieces start worn, while **Fine** and **Masterwork** pieces soften every hit you take by 2% and 4% each (up to 16% for a full Masterwork set), on top of their armor points. Armor is repaired with its metal's ingots. Smithing level is the only requirement: anyone can wear what they can forge. The Armory page lists every set.
- **Armor infusions (optional)**: armor takes monster drops too (Copper and Ironheart: 1 slot; Glimmer Silver and Stormsteel: 2; Tamahagane: 3), with armor stats instead of weapon stats:
  - **Guard**: takes a share off every hit you take (adds to the quality bonus).
  - **Thorns**: reflects a share of each blow back at whoever struck you.
  - **Durability**: the piece wears slower.

  | Infusion | Cost | Effect |
  |---|---|---|
  | Hide Lining | 2 Boar Hide | 30% slower wear |
  | Moss Padding | 3 Moss Clump | +1% guard, 15% slower wear |
  | Quill Spikes | 3 Thorn Quill | 10% thorns |
  | Tusk Studs | 2 Boar Tusk | 8% thorns |
  | Stone Core | 1 Golemite Core | +3% guard |
  | King's Crest | 1 Boar King's Crest | +2% guard, 5% thorns |
  | Frogskin Seal | 3 Frog Skin | 25% slower wear |
  | Gator Plating | 2 Gator Hide | +2% guard, 30% slower wear |
  | Gator Teeth | 2 Gator Tooth | 10% thorns |
  | Hydra Scale | 2 Hydra Scale | +3% guard, 40% slower wear |
  | Hydra Fangs | 1 Hydra Fang | 15% thorns |
  | Highland Lining | 3 Highland Hide | +1% guard, 35% slower wear |
  | Lizard Scales | 2 Lizard Scale | +2% guard |
  | Horn Spikes | 2 Bull Horn | 10% thorns |
  | Thunder Horn | 1 Thunder Horn | +3% guard, 10% thorns |
  | Frost Pelt | 3 Frost Pelt | +1% guard, 30% slower wear |
  | Glacier Shell | 2 Glacier Shell | +3% guard |
  | Troll Tusks | 1 Troll Tusk | 12% thorns |
  | Frozen Heart | 1 Frozen Heart | +4% guard |
  | Tanuki Leaf | 3 Tanuki Leaf | +2% guard, 30% slower wear |
  | Sickle Edges | 2 Sickle Claw | 10% thorns |
  | Kappa Scale | 1 Kappa Scale | +4% guard, 40% slower wear |
  | Oni Horn | 1 Oni Horn | +3% guard, 15% thorns |
  | Spirit Veil | 1 Yokai Soul | +2% guard, 8% chance to slip a hit entirely (unique armor only, at the Infusion Table) |
- **Infusions (optional)**: after picking a weapon, add Floor 1 monster drops to change its stats. Tier I has 1 slot and Tier II has 2. The cost is on top of the recipe. Infusions change stats only, never abilities, and they show in the weapon's name and tooltip:

  | Infusion | Cost | Effect |
  |---|---|---|
  | Tusk Edge | 1 Boar Tusk | +1 damage, -10% durability |
  | Hide Grip | 2 Boar Hide | +30% durability |
  | Quill Barbs | 3 Thorn Quill | +5% crit chance |
  | Stinger Point | 2 Wasp Stinger | +0.5 damage, +3% crit chance |
  | Claw Serration | 2 Mole Claw | +0.5 damage, 10% faster swing |
  | Gel Temper | 4 Jelly Gel | -0.5 damage, 20% faster swing |
  | Wing Balance | 2 Wasp Wing | 15% faster swing |
  | Moss Binding | 3 Moss Clump | +20% durability |
  | Core Weight | 1 Golemite Core | +2 damage, 15% slower swing |
  | King's Crest | 1 Boar King's Crest | +1.5 damage, +25% durability |

### Cooking: timing minigame and meal buffs
- Craft a **Cooking Pot** from 7 Ember Copper Ingots and 1 Campfire.
- Use it and pick a recipe. **Each dish is cooked its own way** (the recipe list shows which):
  - **Grill** (Boar Skewer): each of the three sides browns over the fire. **Turn** the skewer when the side is **golden**. Too soon is raw, too late chars it.
  - **Stew** (Hare Stew, Marsh Gumbo, Highland Stew, Warming Broth): **stir** by looking into the pot and circling your view, at the **gentle** or **brisk** pace the pot calls for (it switches with a chime). As it cooks it calls for each extra ingredient ("ADD THE CARROT!"): **add** it in time. Stop stirring and the bottom scorches.
  - **Bake** (Jelly Tart): first **whisk** the batter (stir briskly), then watch it bake and **take it out** when it's golden.
  - **Roast** (Hearty Roast): the meat dries as it roasts. **Baste** it when it starts drying (basting while it's still juicy washes the flavour off), then **take it off** the fire as soon as it's done.
  - Turning, adding, taking out and basting are all the same action: **punch the pot**, or **flick your view sideways** while looking into it.
  - Do it well throughout for a **perfect** meal (2 servings); otherwise you get 1. Letting it burn gives a Burnt Mess. Cooking level widens the windows and pace bands.
  - **You can see the food**: the skewer sits over the pot and turns to a new side when you turn it; the stew swirls as you stir, in its own colour, and each ingredient appears when you add it; the batter fills the tin as you whisk; and everything browns as it cooks (almost black if it burns). Basting splashes.

| Meal | Ingredients | Buff | Cooking Lv |
|---|---|---|---|
| Boar Skewer | Raw Boar, Stick | +3 STR, 3 min | 1 |
| Hare Stew | Raw Hare, Carrot, Bowl | +3 AGI, 3 min | 3 |
| Jelly Tart | 2 Jelly Gel, Wheat, Sugar | +3 DEX, 3 min | 5 |
| Hearty Roast | 2 Raw Boar, 2 Potato | +3 VIT, 5 min | 8 |

- One meal buff at a time; eating another replaces it. Buffs count in combat but **not** toward weapon or skill requirements.
- **Dev Tools**: a job kit (ingots, forge, pot, ingredients, pickaxe) and all jobs set to level 20.

## Phase 4 (done): quests
- **Quest givers** (player-shaped NPCs; invulnerable, stay put, always named). Use one to talk:
  - **Marla, the Guildmistress**: hunting and guardian quests, including the Legendary quest.
  - **Old Bram, the Smith**: mining and forging quests.
  - **Pip, the Cook**: cooking and ingredient quests.

  They live in Wayfarer's Rest on Floor 1 (see below). You can also place extra ones with spawn eggs or Dev Tools > "Spawn the quest givers here".
- **20 Floor 1 quests** across five difficulties, including three repeatables that pay steady Col. Objectives can be:
  - kill mobs, defeat a guardian, or bring items (handed over at turn-in)
  - mine nodes or forge weapons (optionally of a minimum quality)
  - cook dishes or perfect dishes
  - reach a combat or job level

  Quests can require a level and earlier quests. You can have 8 active at once and abandon any.
- **Rewards scale with difficulty** (average EXP and Col rise with every tier):

  | Difficulty | Typical rewards |
  |---|---|
  | Easy | 30-80 EXP, 20-50 Col, meals or ingots |
  | Normal | 150-220 EXP, 60-80 Col, ingots and drops |
  | Hard | 400-450 EXP, 150-200 Col, silver or a **Fine Tier I weapon** |
  | Elite | 800 EXP, 350-400 Col, a **Masterwork Tier II weapon with 2 infusions** |
  | Legendary | 2000 EXP, 1000 Col, a **Relic weapon** |

  Weapon rewards let you pick the weapon type at turn-in. Closing the picker keeps the quest ready.
- **Relic weapons**, one per type: **unbreakable**, **3 built-in infusions**, and they can't be forged. The relics are Boarbane, Wasp's Kiss, Thornwhisper, Golemheart Maul, Tuskreaver, Molefang Pike, Verdant Moon and Kingsfall.
  - **Semi-high requirements**: Lv 25 and 40-46 stat points in the weapon's two stats (a Lv 25 player has 72), for example Kingsfall needs 34 STR and 12 VIT. Boarbane only needs Lv 12, so players carry their Relic at half strength for a long stretch (still a little better than the best forged weapon, plus 3 infusions) before growing into it at 25.
  - **Below the requirements a Relic works at half strength**, with skills still usable. Other weapons drop to 25% and lose their skills.
  - **Even at half strength it beats a Masterwork Tier II** of its type, so at full strength it's about 2.5x a Tier II. Base damage: Boarbane 18, Wasp's Kiss 15, Thornwhisper 18, Golemheart Maul 22, Tuskreaver 21, Molefang Pike 19, Verdant Moon 21, Kingsfall 26, plus each Relic's infusions.
- **Quest log** in the menu: progress, details, abandon. Progress also shows above the hotbar as it happens.
- **Shops**: each NPC sells useful goods for Col and buys monster drops, raw ore or ingredients.
- **General store**: **Wren, the Merchant** keeps a market stall in every town (Wayfarer's Rest, Stiltwater, Cairnhold). She sells:
  - plain food for hunger: Bread x4 (12 Col), Apples x4 (10), Baked Potatoes x4 (12), Cooked Beef x2 (14), Cooked Chicken x2 (12)
  - Coal x8 (16 Col), for smelting your ore
  - healing potions at a steep price: Potion of Healing (600 Col), Potion of Healing II (1500 Col)
  - pickaxes, each unlocked by your **Mining** level (the level its ores need): Wooden (Mining 1, 20 Col), Stone (Mining 5, 60 Col), Iron (Mining 12, 250 Col). Locked ones show the level you need. Diamond is saved for the planned Tier IV ore.
  - Towns built in an older world get Wren the next time you visit.

## Floor 1: Wayfarer's Rest (Phase 5, part 1)
Floor 1 is a **floating island** about 500 blocks across at y 200, centered on x 10000, z 10000 in the overworld. Bedrock add-ons can't add dimensions, so each floor is an island in the sky.

- **It builds itself.** A script builds it chunk by chunk (up to 4 chunks around each nearby player) from a fixed design, so it's the same in every world. Built chunks are saved, so nothing is rebuilt. It works in existing worlds too.
- **The town of Wayfarer's Rest** sits in the middle:
  - a fountain plaza (a replica of the Fountain of Youth) with lantern posts and flowers
  - Marla's Guild Hall, Bram's Smithy (with a Smithing Forge, furnaces and an anvil) and Pip's Kitchen (with a Cooking Pot)
  - six houses, three market stalls, garden trees, four streets, and a log palisade with lit gates
  - the quest givers move into their buildings automatically
- **The forest** fills the rest of the island:
  - oak, birch and spruce, with more spruce to the north
  - meadow clearings with flowers, ponds and gentle hills
  - winding dirt trails leaving each gate
  - mossy boulders holding ore nodes (mostly Ember Copper, some Ironheart, rare Glimmer Silver)
- **Getting there**:
  - New players start in town.
  - Menu > **Travel** goes to Wayfarer's Rest or back to world spawn.
  - Your spawn point is set to the town.
- **Guardian's Arena**: at the end of the north trail, 185 blocks from town. It's a flat ring of stone with lantern pillars, a chiseled dais where Ironhide appears, and an entrance from the trail on the south side.
- **Stair Gate**: a glowing, unbreakable gate in the arena's north wall, with a stairway climbing away behind it. It's sealed until you've beaten Ironhide, and it opens per player. **Walk up against it** (or tap it) and it takes you to Floor 2; every floor's gate works the same way, leading to the next floor. The floors you've unlocked are also in **Map & Travel**.
- **Map & Travel** (menu):
  - shows whether you're on Floor 1
  - gives the direction and distance to the town and the arena
  - shows whether the gate is open for you
  - travels to town or world spawn, and gives you a locator map
- **Floor 1 mobs** spawn in the forest around players (8 nearby at most), never inside town or the arena. Hares and wasps come out by day; moles and golemites come out more at night.
- **No Minecraft mobs**: vanilla mobs that spawn on the floor are removed.
- **Falling off the edge** brings you back to town.
- Preview a floor with `node tools/preview_floor.mjs <floor> <dir>`, which writes a top-down map and the town's and arena's blocks.

## Floor 2: the Misty Marsh
Floor 2 is a second floating island (centered on x 10000, z -10000, water level y 200), reached through Floor 1's Stair Gate or from Map & Travel once Floor 1 is cleared.

- **The marsh**:
  - shallow water over mud, deeper channels, and mossy hummocks with reeds, moss, grass and blue orchids
  - mangroves with arching roots, dead snags, and lily pads
  - wooden boardwalks with railing posts for trails
  - **fog** that rolls in when you arrive on the floor and lifts when you leave
- **Stiltwater**: a town on a mangrove-plank deck raised on stilts above the water, with a small twin of the Fountain of Youth, huts, lanterns and railings. It has:
  - **Ysolde, the Marsh Warden** (new quest giver and shop)
  - branches of Bram's smithy (forge, furnace, anvil) and Pip's kitchen (cooking pot)
- **Hydra Pool**: the guardian arena at the end of the north boardwalk, a ring of mossy stone with a flooded center, lantern pillars, and the next Stair Gate (Floor 3 comes later).
- **Creatures** (spawned by the floor, never in town or the pool; each has a habitat: land, water, either, or air):

  | Creature | Lv | HP | Behavior | Drops |
  |---|---|---|---|---|
  | Bog Frog | 8 | 40 | Hostile, leaps at you, swims | Raw Frog Legs, Frog Skin |
  | Will-o'-Wisp | 10 | 30 | Glowing, hovers, slows you; flickers away when hit; mostly at night | Wisp Essence |
  | Mire Shambler | 11 | 60 | Slow walking mound of moss and mud; poisons; more at night | Bog Moss |
  | Marsh Gator | 12 | 80 | Lurks in the shallows, notices you late, lunges hard | Gator Hide, Gator Tooth |

- **New infusions**:

  | Infusion | Cost | Effect |
  |---|---|---|
  | Frogskin Wrap | 3 Frog Skin | +20% durability, 5% faster swing |
  | Wisp Spark | 2 Wisp Essence | +8% crit |
  | Gator Fang | 2 Gator Tooth | +2 damage, -10% durability |
  | Gator Scale | 2 Gator Hide | +40% durability, 5% slower swing |
  | Hydra Fang | 1 Hydra Fang | +2.5 damage, +5% crit |
  | Hydra Scale | 2 Hydra Scale | +0.5 damage, +50% durability |

- **New meal**: Marsh Gumbo (2 Raw Frog Legs, Bog Moss, Bowl; Cooking 12) gives +4 AGI and +2 DEX for 5 minutes.
- **Quests** (Ysolde): six of them, all needing Floor 2 reached. They include Fine **Tier II** weapons for Hard quests, a Masterwork Tier II with Gator Fang and Wisp Spark for the Elite quest "Heads Will Roll", and a repeatable Marsh Patrol.

### Floor 2 guardian: the Mire Hydra (multi-head creatures)
The hydra introduces **multi-head creatures** (`scripts/multihead.js`, data-driven `SPECIES`). Floor 2 is the gentle introduction: heads have modest health, so the challenge is the timing, not the damage. Around **Floor 15**, hydra-kind return as **regular floor mobs**: a species entry without `guardian` spawns with all its heads, roams freely, follows the same head and regrowth rules, and just drops loot and EXP.
- **Summoning**: craft a **Mire Lure** (gator teeth, wisp essence, frog skin) and use it inside the Hydra Pool. Used elsewhere, it points the way.
- **Separate heads**: the body carries **three heads as riders**. **Each head has its own health pool, a modest 250** (750 in total). The body can't be hurt, and its boss bar shows the heads' combined health. The on-screen display shows each head's health or regrowth countdown.
- **Regrowth**: a slain head is **severed** and **regrows at full health after 35 seconds**, with a warning 8 seconds before.
- **Winning**: the hydra only falls when **all three heads are dead at the same time**. Wear every head down, then finish them in quick succession.
- **Attacks**:
  - Heads rear back (warning) and **bite** for 9 damage what's in front of them.
  - The middle **acid head** spits a pool that poisons anyone standing in it.
  - The **last surviving head goes into a frenzy** and attacks twice as often.
- **Leash**: the hydra is held to its pool.
- **Victory**: Floor 2 is cleared (opening its Stair Gate) and you get +250 Col. The final blow earns 900 EXP and +15 mastery. Drops are Hydra Fangs, Hydra Scales and Gator Hide.
- **Hydra Relics**: whoever fells the last head receives a Hydra Relic matching the weapon type they're holding (random if none). It's **guaranteed on your first Hydra kill, then a 15% chance**.
  - Eight weapons, one per type: Mireblade, Fenfang, Venom Needle, Headsplitter, Neckcleaver, Hydra Lance, Severance and Threefold Ruin.
  - **Unbreakable**, with **base damage 1 above the quest Relic** of the same type.
  - **Lv 30** and about 52 stat points (a Lv 30 player has 87), for example Threefold Ruin needs 42 STR and 12 VIT. Like all Relics, they work at half strength below their requirements.
  - Built-in infusions:
    - **Hydra Fang** (+2.5 damage, +5% crit)
    - **Hydra's Eye** (+10% crit)
    - **Hydra's Thirst** (heals you for 4% of the damage you deal, on every hit)

    Hydra's Eye and Hydra's Thirst exist only on these weapons and can't be forged. Hydra's Thirst is the one deliberate exception to "weapons never grant abilities".

## Floor 3: the Rolling Highlands
Floor 3 is centered on x -10000, z 10000. Reach it through the Hydra Pool's Stair Gate or Map & Travel once Floor 2 is cleared.

- **The highlands**:
  - windswept rolling hills (25+ blocks of height range) with exposed rock on the steep slopes
  - rocky outcrops, some holding Ironheart, Glimmer Silver or Ember Copper nodes
  - four standing-stone circles as landmarks
  - spruce and birch only in sheltered groves, flower meadows, hill tarns (lakes), and winding trails
- **Cairnhold**: a walled hilltop town. It has stone-and-timber houses, a fountain cairn, a drystone wall with gates, and:
  - **Corra, the Highland Ranger** (new quest giver and shop)
  - Bram's smithy with a forge, and Pip's kitchen with a cooking pot
- **Crown of Stones**: the guardian arena at the end of the north trail. A grassy ring of twelve great standing stones around a stone dais, with the next Stair Gate between two tall stones.
- **Creatures** (four per floor as before, each with a habitat; bulls come in herds):

  | Creature | Lv | HP | Behavior | Drops |
  |---|---|---|---|---|
  | Highland Bull | 16 | 90 | Grazes in herds; hit one and the herd charges | Beef, Highland Hide, Bull Horn |
  | Rock Lizard | 17 | 60 | Fast, blends into the rocks; more at night | Lizard Scale |
  | Wind Sprite | 18 | 45 | Glowing whirl that hovers and strikes; more at night | Wind Essence |
  | Crag Hawk | 19 | 40 | Circles high, dives fast; by day | Hawk Feather |

- **New infusions**:

  | Infusion | Cost | Effect |
  |---|---|---|
  | Bull Horn | 2 Bull Horn | +1.5 damage, 5% slower swing |
  | Highland Hide | 3 Highland Hide | +35% durability |
  | Lizard Scale | 2 Lizard Scale | +20% durability, +3% crit |
  | Wind Essence | 2 Wind Essence | 15% faster swing, +2% crit |
  | Hawk Feather | 2 Hawk Feather | +6% crit, 5% faster swing |
  | Thunder Horn | 1 Thunder Horn | +3 damage, +4% crit |

- **New meal**: Highland Stew (2 Beef, Potato, Carrot, Bowl; Cooking 18) gives +4 STR and +2 VIT for 5 minutes.
- **Stormsteel and Tier III weapons**:
  - **Stormsteel** is a new ore found only on Floor 3: in highland outcrops, and in the **Stormsteel Quarry**, a stone pit south-east of Cairnhold with eight Stormsteel and three Ironheart nodes, shown on the map page. It needs Mining 16 and an iron pickaxe, regrows in 150 s, and smelts into Stormsteel Ingots.
  - **Tier III weapons** (one per type) are forged from Stormsteel Ingots, 1 Glimmer Silver and Floor 3 drops. They need **Smithing 15** and **Lv 18** (about 30 stat points), have 1000 durability and 2 infusion slots. Their damage sits between Tier II and the Relics (sword 8 / **12** / 18).

  | Weapon | Damage | Extra materials |
  |---|---|---|
  | Stormsteel Longsword | 12 | 2 Lizard Scale |
  | Stormsteel Dirk | 9 | 2 Hawk Feather |
  | Stormsteel Rapier | 11 | 2 Wind Essence |
  | Stormsteel Maul | 15 | 3 Bull Horn |
  | Stormsteel Axe | 14 | 2 Highland Hide, 1 Bull Horn |
  | Stormsteel Spear | 12 | 2 Hawk Feather, 1 Lizard Scale |
  | Stormsteel Katana | 12 | 2 Wind Essence, 1 Hawk Feather |
  | Stormsteel Greatsword | 18 | 3 Highland Hide, 2 Bull Horn |

  - Bram's new Hard quest **Storm-Forged** has you mine Stormsteel, reach Smithing 15 and forge with it. Bram also buys raw Stormsteel and sells ingots.
- **Quests** (Corra): six of them, all needing Floor 3 reached. Hard quests give a Masterwork Tier II weapon. The Elite quest "King of the Hills" gives a Masterwork Tier II with Wind Essence and Hawk Feather. There's also a repeatable Highland Patrol.

### Floor 3 guardian: Thunderhoof, the Centaur King
Lv 22, 2600 HP, a towering centaur archer. Tuned for a fight of about 5 minutes around Lv 17-20 (estimated). It's tougher than the Floor 1-2 guardians and gentler than the planned Floor 5 guardian.
- **Summon** with a **Thunder Call** (bull horns, wind essence, hawk feathers) inside the Crown of Stones. Used elsewhere, it points the way. He's leashed to the Crown.
- **Phase 1, the Archer** (above 50%):
  - **Aimed Shot**: an arrow at the nearest player every 2 s. Keep moving and use the standing stones as cover.
  - **Arrow Rain**: a circle is marked under a player (1.5 s warning), then arrows rain into it for 9 damage. **Leave the circle.**
  - **Kiting**: he gallops away from anyone within 7 blocks (but never out of the Crown). Pin him against the stones.
- **At 50%** he casts the bow aside and draws a **sword and shield**.
- **Phase 2, the Warrior**:
  - **Melee** up close (12 damage).
  - **Charge**: a 1 s warning, then a straight charge for 12 damage and heavy knockback. Sidestep.
  - **Sword Sweep**: he raises the blade (1 s warning) and sweeps a 5-block arc in front of him for 11 damage. **Get behind him.**
  - **Shield Stance**: every ~10 s he raises his shield for 3 s. Hits from the front are 80% blocked; **hits from behind land in full**.
- **Enrage** (below 25%): faster, hits for 15, shoots, sweeps and charges more often.
- **Rewards**: Floor 3 cleared (opening its Stair Gate), +400 Col, 1500 EXP and +18 mastery to the killer, plus a Thunder Horn, hawk feathers, wind essence and hides.

## Floor 4: the Frozen Peaks
Unlocked by beating Thunderhoof (the Crown of Stones' gate now leads here). Recommended level: about 22-28.
- **The land**: snow-capped ridges that rise toward the rim, spruce forests in the valleys, frozen tarns, and an **Old Watchtower** (on the map page) with a fire burning on top. The four trails follow the valley floors, so they stay walkable.
- **Frosthollow**: a walled valley town of snow-roofed lodges around a great town fire. Every lodge keeps a campfire going.
  - **Brenna, the Frostguide** (new quest giver and shop: Frost Sigils, Warming Broth, and she buys Floor 4 drops)
  - Bram (forge), Pip (cooking pot) and Wren (general store) are here too.
- **Creatures** (spawned by the floor, no Minecraft mobs):

  | Creature | Lv | Notes | Drops |
  |---|---|---|---|
  | Frost Wolf | 22 | packs of three; hurt one and the pack comes | Frost Pelt, Wolf Fang, mutton |
  | Glacier Beetle | 23 | ice shell: blades and light weapons deal 40% less, hammers +20%, axes and greatswords full | Glacier Shell, Frost Shard |
  | Rime Troll | 24 | 180 HP, hits for 13, barely flinches | Troll Tusk, Frost Shard |
  | Ice Wraith | 25 | flies, mostly at night; its touch slows you | Frost Essence |

- **New infusions** from Floor 4 drops: Frost Pelt, Wolf Fang, Glacier Shell, Frost Shard, Troll Tusk, Frost Essence, and the guardian's Frozen Heart.
- **New meal: Warming Broth** (Cooking 22: 2 mutton, a potato, a bowl): +4 VIT, +2 STR, and it halves how fast the Frost Giant's Chill builds.
- **Quests** (Brenna): six, all needing Floor 4. The Hard ones give a **Masterwork Tier III** weapon (new reward tier). The Elite quest "The Giant's Winter" gives a Masterwork Tier III with Frost Essence and Wolf Fang. There's also a repeatable Peak Patrol.

### Floor 4 guardian: Rimegrasp, the Frost Giant
Lv 28, 3400 HP, a towering giant with a frosted beard and an ice-headed club. Tuned for a fight of about 5-6 minutes around Lv 23-26 (estimated). The fight is about managing the cold as much as the giant.
- **Summon** with a **Frost Sigil** (frost shards, frost essence, frost pelts and a troll tusk) inside the **Frozen Cirque**, a bowl of ice at the end of the north trail. He's leashed to the Cirque.
- **Chill**: while he lives, the cold builds on everyone in the Cirque, one stack every 3 s (shown on screen). Stand within a few blocks of one of the **four braziers** to thaw out (one stack a second). At 5 stacks you **freeze solid**: heavy slowness and 6 damage. A Warming Broth halves how fast it builds.
- **Icicle Fall**: he raises his club and slams the ice, and icicles crack loose over every fighter, plus two at random (circles marked, 1.5 s warning): 10 damage. Move out of the circle.
- **Frost Breath**: he rears back with his arms raised (1.25 s warning) and breathes a cone of frost in front of him: 8 damage and +2 Chill. Get behind or beside him.
- **Club**: he fights up close for 14.
- **Below 50%**: he calls **two Frost Wolves**, and from then on he **stamps out a brazier every 20 s**, always the one nearest you (each relights after 30 s; he always leaves at least one).
- **Enrage** (below 25%): faster, hits for 18, icicles and breath come more often.
- **Rewards**: Floor 4 cleared (opening its Stair Gate), +550 Col, 2200 EXP and +22 mastery to the killer, plus a **Frozen Heart** (the strongest infusion yet), frost shards, essence and pelts. After the fight the braziers relight and the Chill lifts.

## Floor 5: the Palace of a Hundred Yokai
Unlocked by beating the Frost Giant (the Frozen Cirque's gate now leads here). Recommended level: about 28-34. This floor is hard on purpose.
- **No town**: you arrive in a courtyard below a ten-story **pagoda palace** on a stone terrace: tier on tier of red timber and white plaster under flared dark-tile eaves with upturned corners, a gilded finial on top, and a grand stair up to the doors. Around it: cherry trees, bamboo groves, koi ponds, torii gates over the path and stone lanterns.
- **Inside, story by story** (each story is reached by a stairway in its own shaft):

  | Story | What's there |
  |---|---|
  | 1 | **Entrance hall** (safe): Sayo the Shrine Keeper, Bram's forge, Pip's pot, Wren's stall |
  | 2, 3 | **Mazes** of paper-and-timber corridors, full of yokai |
  | 4 | **Kasumi, the Nine-Tailed Kitsune** (yokai hall: nothing else spawns) |
  | 5, 6 | Mazes |
  | 7 | **Mizuchi, the River Kappa** (yokai hall, with a shallow pool) |
  | 8 | Maze |
  | 9 | **Hayate, the Mountain Tengu** (yokai hall) |
  | 10 | **Akagane, the Oni Warlord**: the floor guardian's throne room, and the Stair Gate |

  Every maze always connects the stair you came up to the stair onward. Yokai spawn only on the maze stories; the halls hold only their yokai (anything that wanders in is driven out).
- **Calling a yokai**: step onto the seal in the middle of its hall. The **Oni only answers someone who has defeated all three** yokai.
- **Creatures** (Japanese folklore):

  | Creature | Lv | Where | Notes | Drops |
  |---|---|---|---|---|
  | Kasa-obake | 28 | palace, gardens | a one-eyed umbrella that hops at you | Washi Paper |
  | Chochin-obake | 29 | palace, gardens at night | a glowing paper-lantern ghost: its touch sets you alight | Lantern Ember |
  | Kamaitachi | 30 | palace, gardens | sickle-clawed weasels, fast, in pairs: their cuts bleed | Sickle Claw |
  | Tanuki | 30 | gardens | 160 HP; its belly-bump sends you flying | Tanuki Leaf |

### The three yokai and the Oni
- **Kasumi, the Nine-Tailed Kitsune** (Lv 30, 1600 HP): foxfire gathers under every fighter (move!) and bursts, setting you alight; she blinks around her hall; at 70% and 35% she splits into **foxfire illusions**. Only the real fox trails blue flame; striking an illusion makes it burst.
- **Mizuchi, the River Kappa** (Lv 31, 1800 HP): the water in the dish on his head makes him **shrug off 80% of every blow**. But a kappa can't refuse a bow: **crouch in front of him** and he bows back, spilling the water and leaving him open for 7 s, until he refills it. He spins in his shell, and drags the farthest fighter through the water to him.
- **Hayate, the Mountain Tengu** (Lv 32, 1700 HP): flies. His fan's **gust** throws back everyone in front of him; **feather volleys** rain on marked circles; and he **dives** at a marked spot, then lies **stunned** on the floor for 4 s, taking **double damage**.
- **Akagane, the Oni Warlord** (Lv 34, 4500 HP, the floor guardian): **kanabo slams** crush the area in front of him; he **charges**; his **roar** slows and weakens. Below half health he lights the four oil lanterns and **rings of fire** roll out across the hall: **jump** as they pass. Enraged below 25%.
- **Rewards**: each yokai's first defeat gives a piece of the **Yokai Regalia** (later defeats: 25% chance), Col, and its own infusion material. The Oni clears Floor 5 (opening the Stair Gate), gives the last piece, Oni Horns and Tamahagane.

### The Yokai Regalia (armor set)
| Piece | From | Armor |
|---|---|---|
| Kitsune Mask (helmet) | Kasumi | 4 |
| Kappa Shell Cuirass (chestplate) | Mizuchi | 9 |
| Tengu Hakama (leggings) | Hayate | 7 |
| Oni-Iron Greaves (boots) | Akagane | 3 |

The Regalia is a little stronger than forged Tamahagane in raw stats (23 armor vs 20, and more durability on every piece), on top of its set effects. Forged armor's edge is quality and infusions.

**Infusing the Regalia: the Infusion Table**: unique armor can't be forged, so it's infused afterwards at an **Infusion Table** (Smithing 18). One stands beside Sayo in the palace's entrance hall, and you can craft your own (a Yokai Soul over two Tamahagane Ingots, on dark oak planks). Use the table, put in a Regalia piece from your inventory (take it off first), and choose the monster drops to bind into its **2 infusion slots** (the armor infusions: guard, thorns, durability). Each infusing is **powered by one Yokai Soul**, which the palace's three yokai mini-bosses drop **15%** of the time. Infusions the piece already has stay for free; only new ones cost their drops (and the soul), and changing one replaces it. Infusions show in the tooltip and stack with the set effects. The **Yokai Soul is also an infusion of its own: Spirit Veil** (+2% guard and an **8% chance to slip a hit entirely**, taking no damage). It can only be bound into unique armor at the table, never at the forge, and binding it takes two souls: one to bind, one to power the table.

- **2 pieces**: Speed I.
- **All 4, "Night Parade of a Hundred Yokai"**: Resistance I, **+10% damage**, and the **Spirit Ward**: when a hit drops you below 30% health, foxfire bursts from you, hurling back and burning nearby enemies, and you heal 8 HP. Once a minute.
- Repaired with Tamahagane Ingots.

### Tamahagane and Tier IV
- **Tamahagane** ore (Mining 20, diamond pickaxe; Wren now sells one at Mining 20) is found in outcrops across the palace gardens, alongside Stormsteel and Glimmer Silver.
- **Tier IV weapons**: Tamahagane plus a Stormsteel fitting plus Floor 5 drops, Smithing 22, Lv 28, **3 infusion slots**, 1500 durability. About a third stronger than Tier III. There's a Tamahagane Katana, Nodachi, Kanabo, Yari, Ono and Tanto among them.
- **New infusions**: Washi Wrap, Lantern Ember, Sickle Claw, Tanuki Leaf, and the yokai's own Foxfire Tail, Kappa Scale, Tengu Feather and Oni Horn (the strongest yet).
- **Quests** (Sayo): eight, including one per yokai and the Elite "The Oni's Throne" (a Masterwork **Tier IV** with Oni Horn, Foxfire Tail and Tengu Feather), plus a repeatable Palace Patrol.

## Floor 6: Hearthvale, the Heartland Kingdom (intermission floor)
A place of rest between the climbs, and a home base. The island is bigger than any floor so far (radius 320), and **nothing hostile lives here**: there's no guardian, and **the Stair Gate onward opens the moment you arrive**.

- **The town**: a walled market town around a fountain plaza, with four gates and a ring street.
  - **The Steward's Hall** (north of the fountain): Aldous lets you **choose your home**.
  - **The Great Forge** (east): four Smithing Forges with anvils, a quench trough, a row of furnaces and an Infusion Table. Torvald the Forgemaster and Old Bram work here.
  - **The Hearth & Kettle** (west): a restaurant with four Cooking Pots on campfires, tables and barrels. Pip cooks here.
  - **The market** (south): Wren's stalls.
- **Twelve cottages** around the ring street, each with a bed, two chests, a crafting table, a furnace, a barrel, a lantern and a rug. Claim one from the Steward:
  - it becomes your respawn point, and a **Go home** button appears in Map & Travel on every floor
  - each cottage has one owner; picking another frees your old one
- **The fields**: a patchwork of stone-walled plots (wheat, carrots, potatoes, beetroot and wildflower meadows) with irrigation channels, across rolling hills with orchards and copses.
- **The Deep Mine** (east): an open pit stepping down four terraces, with ladders between them. Every ore is here, and the deeper you go the richer it gets: Copper and Ironheart up top, then Silver, then Stormsteel, then Tamahagane on the pit floor. About 270 nodes in all.
  - Greta, the Mine Foreman, pays the best prices in the tower for raw ore.
- **The Fishery** (south-west lake): a dock and a fisher's shack. Nell sells rods and buys your catch.
- **The Old Keep** (north, on a hill): a walled tower whose courtyard holds the Stair Gate.

**Quests**: all mining and forging.
- Greta: Breaking Ground, The Silver Seam, Storm in the Stone, The Deepest Seam, Fill the Ore Cart, Master of the Pit, and the repeatable Shift Work.
- Torvald: Warm the Anvil, A Wall of Iron, Silver Mail, Storm-Tempered, Jewel Steel (a Masterwork Tier IV weapon), Smelter's Work, and the repeatable Forge Orders.
- Forge objectives can now ask for weapons or armor, a metal, and a minimum quality.

## Floor 7: the Canyon Badlands
Reached through Hearthvale's Stair Gate. Recommended level: about 34-40.
- **The land**: red-sand flats and dunes, flat-topped **mesas** up to about 40 blocks high, striped in bands of terracotta, cactus and dead brush, and ore outcrops (Tamahagane, Stormsteel, Glimmer Silver, Ironheart). The trails wind through the canyons between the mesas, so they stay flat. Landmarks on the map page: the **Palm Oasis** (a spring-fed pool ringed with palms) and **the Great Fossil** (a giant's ribcage half-buried in the sand).
- **Dustwell**: an adobe town of flat-roofed sandstone houses around a deep well and four palms, inside a low sandstone wall.
  - **Rhea, the Dune Scout** (new quest giver and shop: Scorpion Idols, Sunfire Roast; she buys Floor 7 drops)
  - Bram (forge), Pip (cooking pot) and Wren (general store) are here too.
- **Creatures** (spawned by the floor, no Minecraft mobs):

  | Creature | Lv | Notes | Drops |
  |---|---|---|---|
  | Dust Jackal | 34 | packs of three that leap at you; hurt one and the pack comes | Dust Pelt, Jackal Fang |
  | Sand Viper | 35 | low and quick; its bite poisons | Viper Scale, Viper Venom |
  | Carrion Vulture | 36 | circles high overhead, then dives | Vulture Feather |
  | Mesa Tortoise | 37 | 260 HP, a sandstone shell: blades and light weapons deal half, hammers +30%, axes and greatswords full | Tortoise Shell, red sand |

- **New infusions** (weapons and armor): Dust Pelt, Jackal Fang, Viper Venom, Viper Scale, Vulture Feather, Tortoise Shell, Chitin Plate, and the guardian's **Tyrant's Stinger** (the strongest yet).
- **New meal: Sunfire Roast** (Cooking 26: 2 beef, 2 beetroot, roasted): +4 STR, +3 VIT, and it halves how fast Venomaw's venom builds.
- **Quests** (Rhea): seven, all needing Floor 7, from jackal and viper hunts to Shell Cracker. The Elite quest "The Sand Tyrant" gives a **Masterwork Tier IV** weapon with the Tyrant's Stinger, Jackal Fang and Vulture Feather. There's also a repeatable Badlands Patrol.

### Floor 7 guardian: Venomaw, the Sand Tyrant
Lv 40, 4800 HP, a giant red scorpion. The toughest guardian yet, built around defense and poison.
- **Summon** with a **Scorpion Idol** (vulture feathers, viper venom and scales, a jackal fang and a tortoise shell; or 1000 Col from Rhea) inside the **Scorpion's Hollow**, a sunken sand bowl at the end of the north trail. It's leashed to the Hollow.
- **Carapace**: its shell turns most blows. Only **40%** of your damage gets through (60% with hammers, axes and greatswords).
- **Tail Strike**: it cocks its tail over a fighter (1.5 s warning, a red ring marks the spot), then drives it down: 14 damage and +2 Venom, and the spot becomes a **venom pool** for 10 s. Then **its tail is stuck in the sand for 3.5 s**: its weak point is open and it takes **150%** damage. That's your window.
- **Venom** (shown on screen): builds from its stings, claws and pools. At 5 stacks it **surges**: 8 damage and strong poison. Wade into one of the Hollow's **three spring pools** to wash it out. A Sunfire Roast halves how fast it builds.
- **Claw Snap**: get close in front of it and it throws its claws open (0.6 s): 12 damage and a shove. Its sides and back are safer.
- **Burrow** (below 75%): it dives under the sand, untouchable, then the ground shakes under a fighter for 1.5 s and it erupts there: 16 damage and a toss into the air. Keep moving.
- **Below 50%** it calls **three Sand Vipers**. **Enrage** (below 25%): faster, hits for 21, strikes more often, wider venom pools.
- **Rewards**: Floor 7 cleared (opening its Stair Gate), +900 Col, 4200 EXP and +30 mastery to the killer, plus the **Tyrant's Stinger**, Chitin Plates, Viper Venom and raw Tamahagane.

## Floor 8: the Shining Lake (Lake Castle)
Reached through the Scorpion's Hollow's gate. Recommended level: about 40-46.
- **The lake**: a giant lake fills most of the floor, ringed by sandy beaches and wooded hills (with ore outcrops).
- **The White Castle** (the town), on a rocky islet in the middle of the lake:
  - curtain walls with a wall walk, four round corner towers and a gatehouse, all white with conical blue roofs and gold spires
  - a keep with a great tower rising from its heart
  - a courtyard with a fountain, market stalls, Bram's forge and Pip's pot
  - **Sir Aldric, the Lake Knight**: the new quest giver, in the keep's hall
- **The White Bridge**: a long arched bridge runs south from the castle gate to the shore.
- **The ferry**: Old Tam, the Ferryman, waits on the castle's north dock and rows you to the dungeon isle ("Take the ferry"). Mira, the Boatwright, rows you back. Both sell boats if you'd rather row yourself.
- **The dungeon isle**: a ruined white chapel, with a spiral stair going down.
  - **The Drowned Halls**: nine rooms of mossy stone and prismarine joined by corridors, some flooded, lit by sea lanterns, with ore in the walls. Drowned Knights and Nixies haunt them.
  - Another spiral stair leads down to **the Serpent's Grotto**, a domed cavern with five pools and four raised platforms. No creatures spawn there.
- **Creatures**:

  | Creature | Lv | Notes | Drops |
  |---|---|---|---|
  | Lake Eel | 40 | swims in the lake; its bite shocks (heavy slowness) | Eel Skin, Eel Spark, cod |
  | Kelpie | 41 | a water horse on the shores and in the shallows; its kick drags you toward it | Kelpie Mane, kelp |
  | Nixie | 42 | flies over the water, mostly at night; its touch weakens you | Nixie Tear |
  | Drowned Knight | 43 | 180 HP, on the shores and in the Drowned Halls; its shield halves blows from the front, so flank it | Drowned Plate, raw Stormsteel |

- **New infusions**: Eel Skin, Eel Spark, Kelpie Mane, Nixie Tear, Drowned Plate, Serpent Scale and the guardian's **Serpent's Fang** (the strongest yet). As armor infusions, Kelpie Mane and Nixie Tear add a chance to evade.
- **New meal: Lakeshore Skewer** (Cooking 30: 2 salmon and a stick, grilled): +4 AGI, +3 DEX, and it halves the Lake Serpent's water jets and tidal surge.
- **Quests** (Sir Aldric): seven, from eel and kelpie hunts to "My Drowned Brothers" in the halls. The Elite quest "The Serpent Below" gives a **Masterwork Tier IV** weapon with the Serpent's Fang, Eel Spark and Nixie Tear. Plus a repeatable Lake Patrol.

### Floor 8 guardian: Thalassa, the Lake Serpent
Lv 46, 5600 HP, a great sea serpent that never leaves the water. Summon it with a **Tidal Conch** inside the Serpent's Grotto. You can craft one from nixie tears, eel sparks and skins, a kelpie mane and a drowned plate, or buy it from Sir Aldric for 1200 Col.
- It rises out of one of the **five pools** and fights from there. Melee it from the pool's edge.
- **Bite**: get close in front of it and it rears back (0.7 s), then lunges: 15 damage.
- **Water Jet**: it draws its head back (1.25 s) while a line of bubbles marks the jet's path, then spits: 12 damage, a hard shove down the line and slowness. Step sideways.
- **Dive**: it sinks out of sight (untouchable) and resurfaces in a different pool 2 s later.
- **Tidal Surge** (below 75%): it roars ("climb onto a platform!", 2.5 s), and a wave sweeps the Grotto floor: 14 damage and a shove for anyone not up on one of the four raised platforms.
- A **Lakeshore Skewer** halves the jet's and the wave's damage.
- **Below 50%** it calls two Lake Eels into the pools. **Enrage** (below 25%): faster jets and dives, harder bites.
- **Rewards**: Floor 8 cleared (opening the Grotto's Stair Gate), +1100 Col, 5200 EXP and +34 mastery to the killer, plus the **Serpent's Fang**, Serpent Scales, an Eel Spark and Tamahagane ingots.

## Roadmap
5. Floors (part 9):
   - Floor 9 and beyond
   - hydra-kind return as regular floor mobs around Floor 15

## Layout
```
behavior_pack/
  manifest.json
  items/              custom items
  scripts/
    main.js           events and loops
    config.js         all balance numbers
    data.js           save data
    progression.js    XP, mastery, skills, stat effects
    combat.js         hit pipeline: stats, pacing, traits, passives, crits, stances, kills
    abilities.js      active skills: activation, cooldowns, effects
    weapons.js        weapon requirements, durability, tooltips
    weapon_data.js    generated weapon table (from tools/gen_weapons.py)
    effects.js        short-lived combat state (cooldowns, stances, bleeds)
    jobs.js           Mining / Smithing / Cooking levels
    mining.js         ore node gating, drops, regrowth
    forging.js        Smithing Forge menu and minigame
    cooking.js        Cooking Pot menu, minigame, meal buffs
    jobs_data.js      generated ore / food / recipe table (from tools/gen_jobs.py)
    starter.js        first-login starter weapon choice
    quests.js         quest engine, NPC dialogue, rewards, shops
    quests_data.js    quest givers, quests, shops (hand-edited)
    floor1_gen.js     Floor 1 layout: island, town, forest, arena (pure code, no game API)
    floor2_gen.js     Floor 2 layout: marsh, Stiltwater, Hydra Pool (pure code)
    floors.js         builds every floor in the game; travel, gates, fog, spawners
    multihead.js      multi-head creatures (the Mire Hydra): heads, regrowth, attacks
    floor3_gen.js     Floor 3 layout: highlands, Cairnhold, Crown of Stones (pure code)
    gamerules.js      world defaults applied once per world (Keep Inventory on)
    floor4_gen.js     Floor 4 layout: frozen peaks, Frosthollow, the Frozen Cirque (pure code)
    frostgiant.js     Floor 4 guardian fight (Chill, braziers, icicles, breath)
    floor7_gen.js     Floor 7 layout: the badlands, mesas, Dustwell, the oasis, the fossil, the Scorpion's Hollow (pure code)
    floor8_gen.js     Floor 8 layout: the lake, the White Castle, the bridge, the dungeon isle, the Drowned Halls and the Serpent's Grotto (pure code)
    thalassa.js       Floor 8 guardian fight (pools, bite, water jet, dive, tidal surge)
    scorpion.js       Floor 7 guardian fight (carapace, tail strike, venom and springs, claws, burrow)
    floor5_gen.js     Floor 5 layout: the ten-story palace, its mazes and halls, the gardens (pure code)
    floor6_gen.js     Floor 6 layout: Hearthvale's town, cottages, fields, Deep Mine, fishery, keep (pure code)
    yokai.js          Floor 5: the yokai seals, the Kitsune, Kappa, Tengu and Oni fights, the lesser yokai's bites
    armor.js          the Yokai Regalia set effects
    thunderhoof.js    Floor 3 guardian fight
    inventory.js, ui.js  shared helpers
    mobs.js           mole ambush, golemite weaknesses
    bosses.js         floor guardian fights
    skills.js         skill catalogue
    menu.js           menu screens
    lore.js           journal text
resource_pack/        models, textures, animations, sounds, text
tools/gen_mobs.py     generates mob files and placeholder art
tools/gen_weapons.py  generates weapon items, icons and weapon_data.js (incl. forge recipes)
tools/gen_jobs.py     generates ore nodes, forge, pot, ingots, meals, world gen and jobs_data.js
tools/gen_npcs.py     generates the quest-giver NPC entities and skins
tools/gen_floor2_mobs.py  generates the Floor 2 creatures, the hydra, drops, lure and marsh fog
tools/gen_floor3_mobs.py  generates the Floor 3 creatures, Thunderhoof, drops and the Thunder Call
tools/gen_floor4_mobs.py  generates the Floor 4 creatures, the Frost Giant, drops and the Frost Sigil
tools/gen_displays.py     generates the work displays shown on the forge and pot while you work
tools/gen_floor5_mobs.py  generates the Floor 5 yokai, the four bosses and the Yokai Regalia armor
tools/gen_floor7_mobs.py  generates the Floor 7 creatures, Venomaw and the Scorpion Idol
tools/gen_floor8_mobs.py  generates the Floor 8 creatures, Thalassa and the Tidal Conch
tools/gen_armor.py        generates the forged armor sets (items, worn textures, icons, armor_data.js)
tools/preview_floor.mjs   renders a floor's data from the real generator for previews
tests/                run ./tests/run.sh (needs Node) to simulate gameplay against mock APIs
```

Requires Minecraft Bedrock 1.21.90 or newer (Script API `@minecraft/server` 2.0.0).
