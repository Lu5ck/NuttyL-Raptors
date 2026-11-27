-- CorComLvl4Disintegrator
-- Wave Challenge buff, not a wave: a stronger disintegrator for the level 4
-- Cortex evolving commander, to fight back against the challenge waves
-- Authors: BackBash
-- https://github.com/nuttyb-community/nuttyb

do
    local unitDefs = UnitDefs or {}

    table.mergeInPlace(unitDefs, {
        corcomlvl4 = {
            weapondefs = {
                disintegratorxl = {
                    damage = {
                        commanders = 0,
                        default = 99999,
                        scavboss = 1000,
                        raptorqueen = 5000,
                    },
                },
            },
        },
    }, true)
end
