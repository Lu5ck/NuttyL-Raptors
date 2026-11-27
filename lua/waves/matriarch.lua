-- Wave.Matriarch
-- Wave Challenge wave: 30-strong squads of all four matriarchs
-- Authors: BackBash
-- https://github.com/nuttyb-community/nuttyb

do
    local unitDefs = UnitDefs or {}

    local function pveSquad(
        minAnger,
        maxAnger,
        behavior,
        rarity,
        amount,
        weight,
        distance
    )
        return {
            raptorcustomsquad = true,
            raptorsquadunitsamount = amount or 1,
            raptorsquadminanger = minAnger,
            raptorsquadmaxanger = maxAnger,
            raptorsquadweight = weight or 5,
            raptorsquadrarity = rarity or 'basic',
            raptorsquadbehavior = behavior,
            raptorsquadbehaviordistance = distance or 500,
            raptorsquadbehaviorchance = 0.75,
        }
    end

    -- These edit the base matriarchs, so they apply to every matriarch in the
    -- game. Load matrona.lua before this file, or the Paralyzing Matrona,
    -- which is copied from the electric matriarch, also loses weapon 5.
    table.mergeInPlace(unitDefs, {
        raptor_matriarch_basic = {
            customparams = pveSquad(105, 135, 'berserk', 'special', 30, 3),
        },
        raptor_matriarch_fire = {
            customparams = pveSquad(105, 135, 'berserk', 'special', 30, 3),
        },
        raptor_matriarch_acid = {
            customparams = pveSquad(105, 135, 'berserk', 'special', 30, 3),
        },
        raptor_matriarch_electric = {
            customparams = pveSquad(105, 135, 'berserk', 'special', 30, 3),
            weapons = {
                [5] = {
                    def = '',
                },
            },
        },
    }, true)
end
