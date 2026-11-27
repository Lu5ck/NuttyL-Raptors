# Waves

Each file adds one custom raptor wave (a squad with its own anger window).
Every file is self-contained, so any combination can be enabled.

They replace the old Mini Bosses tweaks:

- `mini-bosses.lua`: every file here except `arm-com-boss.lua`
- `mini-bosses-extended.lua`: every file here

## Schedule

Anger is shown at the default queen time multiplier (1.3). Waves marked
_stretched_ move later with a longer `raptor_queentimemult`.

| Anger       | File                    | Unit                              | Cap\* | Metal† |
| ----------- | ----------------------- | --------------------------------- | ----- | ------ |
| 33–50       | `land-assault-t4-v2`    | `raptor_land_assault_basic_t4_v2` | 8     | –      |
| 51–64       | `land-assault-t4-v1`    | `raptor_land_assault_basic_t4_v1` | 12    | –      |
| 55–89       | `matrona-basic`         | Matrona (stretched end)           | 4     | 36000  |
| 55–89       | `matrona-fire`          | Pyro Matrona (stretched end)      | 4     | 36000  |
| 60+         | `matrona-acid`          | Acid Matrona                      | 4     | 36000  |
| 65+         | `matrona-electric`      | Paralyzing Matrona                | 4     | 36000  |
| 70–85       | `queenling-prima`       | Queenling Prima (stretched end)   | 2     | –      |
| 70+         | `arm-com-boss`          | Arm Com Boss                      | 3‡    | 45000  |
| 85+         | `consort`               | Raptor Consort (stretched)        | 6     | 45000  |
| 90–105      | `queenling-secunda`     | Queenling Secunda (stretched)     | 3     | –      |
| 110–125     | `queenling-tertia`      | Queenling Tertia (stretched)      | 4     | –      |
| after queen | `doombringer`           | Doombringer                       | 3‡    | 90000  |

\* For 12 players at the default spawn multiplier; scales with both.
† Raised in proportion when raptor health is above 1.3x; – keeps the base
unit's cost.
‡ Grows with `raptor_queen_count`.

The Doombringer arrives at queen time (`raptor_queentimemult` x 100), plus
extra anger that grows with queen count and queen health, plus a fixed delay
of 40 (`DOOMBRINGER_SPAWN_DELAY`).
