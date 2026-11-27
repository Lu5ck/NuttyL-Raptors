# Waves

Each file adds one custom raptor wave, or one family of them (squads with
their own anger windows). Every file is self-contained, so any combination
can be enabled.

## Files

### Mini Bosses

| File                  | Units                                       |
| --------------------- | ------------------------------------------- |
| `land-assault-raptor` | T4 land assault raptors v2 and v1           |
| `matrona`             | Matrona, Pyro, Paralyzing and Acid Matronas |
| `mini-queen`          | Queenling Prima, Secunda and Tertia         |
| `consort`             | Raptor Consort                              |
| `doombringer`         | Doombringer                                 |
| `arm-com-boss`        | Arm Com Boss                                |

### Wave Challenge

| File                       | Units                                                |
| -------------------------- | ---------------------------------------------------- |
| `hive-assault-basic`       | `raptor_hive_assault_basic`                          |
| `land-swarmer-t3`          | `raptor_land_swarmer_basic_t3_v1`                    |
| `air-scout-t2`             | `raptor_air_scout_basic_t2_v1`                       |
| `evolved-motort4`          | `raptor_evolved_motort4`                             |
| `hive-assault-heavy`       | `raptor_hive_assault_heavy`                          |
| `hive-assault-superheavy`  | `raptor_hive_assault_superheavy`                     |
| `air-kamikaze-t2`          | `raptor_air_kamikaze_basic_t2_v1`                    |
| `matriarch`                | All four base matriarchs                             |
| `corcomlvl4-disintegrator` | Not a wave: stronger level 4 Cortex commander weapon |

## Replacing the old tweaks

- `mini-bosses.lua`: every Mini Bosses file except `arm-com-boss.lua`
- `mini-bosses-extended.lua`: every Mini Bosses file
- `wave-challenge.lua`: every Wave Challenge file. Its Queen Degenerative
  wave (`raptor_queen_veryeasy`) was dropped.

## Load order

Load `matrona` before `matriarch`. The `matriarch` file edits the base
matriarchs, emptying the electric matriarch's weapon 5 for every electric
matriarch in the game. The Paralyzing Matrona is copied from the electric
matriarch, so if `matriarch` loads first, the Matrona loses that weapon too.

## Mini Bosses schedule

Anger is shown at the default queen time multiplier (1.3). Waves marked
_stretched_ move later with a longer `raptor_queentimemult`.

| Anger       | File                  | Unit                              | Cap\* | Metal† |
| ----------- | --------------------- | --------------------------------- | ----- | ------ |
| 33–50       | `land-assault-raptor` | `raptor_land_assault_basic_t4_v2` | 8     | –      |
| 51–64       | `land-assault-raptor` | `raptor_land_assault_basic_t4_v1` | 12    | –      |
| 55–89       | `matrona`             | Matrona (stretched end)           | 4     | 36000  |
| 55–89       | `matrona`             | Pyro Matrona (stretched end)      | 4     | 36000  |
| 60+         | `matrona`             | Acid Matrona                      | 4     | 36000  |
| 65+         | `matrona`             | Paralyzing Matrona                | 4     | 36000  |
| 70–85       | `mini-queen`          | Queenling Prima (stretched end)   | 2     | –      |
| 70+         | `arm-com-boss`        | Arm Com Boss                      | 3‡    | 45000  |
| 85+         | `consort`             | Raptor Consort (stretched)        | 6     | 45000  |
| 90–105      | `mini-queen`          | Queenling Secunda (stretched)     | 3     | –      |
| 110–125     | `mini-queen`          | Queenling Tertia (stretched)      | 4     | –      |
| after queen | `doombringer`         | Doombringer                       | 3‡    | 90000  |

\* For 12 players at the default spawn multiplier; scales with both.
† Raised in proportion when raptor health is above 1.3x; – keeps the base
unit's cost.
‡ Grows with `raptor_queen_count`.

The Doombringer arrives at queen time (`raptor_queentimemult` x 100), plus
extra anger that grows with queen count and queen health, plus a fixed delay
of 40 (`DOOMBRINGER_SPAWN_DELAY`).

## Wave Challenge schedule

Unlike Mini Bosses, these use fixed squad sizes (no scaling with player count
or spawn multiplier), fixed anger windows (no stretching with queen time), and
always write Raptor squad settings, so they have no effect in Scavengers
games. Higher weight makes a squad more likely to be picked among those
allowed at that anger; _special_ squads come from the rarer special waves.

| Anger   | File                      | Unit                              | Squad | Weight | Behaviour | Rarity  |
| ------- | ------------------------- | --------------------------------- | ----- | ------ | --------- | ------- |
| 0–40    | `hive-assault-basic`      | `raptor_hive_assault_basic`       | 25    | 1      | raider    | basic   |
| 0–40    | `land-swarmer-t3`         | `raptor_land_swarmer_basic_t3_v1` | 25    | 2      | raider    | basic   |
| 20–26   | `air-scout-t2`            | `raptor_air_scout_basic_t2_v1`    | 25    | 10     | raider    | basic   |
| 50–300  | `evolved-motort4`         | `raptor_evolved_motort4`          | 12    | 3      | artillery | special |
| 55–70   | `hive-assault-heavy`      | `raptor_hive_assault_heavy`       | 25    | 1      | berserk   | basic   |
| 80–85   | `hive-assault-superheavy` | `raptor_hive_assault_superheavy`  | 25    | 1      | berserk   | basic   |
| 100–105 | `air-kamikaze-t2`         | `raptor_air_kamikaze_basic_t2_v1` | 55    | 2      | berserk   | basic   |
| 105–135 | `matriarch`               | each of the four matriarchs       | 30    | 3      | berserk   | special |

The artillery squad keeps 2500 away from its target.

`corcomlvl4-disintegrator` sets the level 4 Cortex evolving commander's
disintegrator to 99999 damage by default, 5000 against raptor queens, 1000
against Scavenger bosses and 0 against commanders. `evocom-cor.lua` also sets
this weapon; with both enabled, the default damage comes from whichever loads
last.
