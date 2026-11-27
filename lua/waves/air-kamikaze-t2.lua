-- Wave.AirKamikazeT2
-- Wave Challenge wave: a short burst of 55-strong T2 kamikaze flyer squads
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

    table.mergeInPlace(unitDefs, {
        raptor_air_kamikaze_basic_t2_v1 = {
            customparams = pveSquad(100, 105, 'berserk', 'basic', 55, 2),
        },
    }, true)
end
