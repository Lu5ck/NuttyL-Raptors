-- Wave.MatronaElectric
-- Mini Bosses wave: Paralyzing Matrona, a stronger electric matriarch
-- Authors: RCore
-- https://github.com/nuttyb-community/nuttyb

do
    local unitDefs, tableMerge, spring = UnitDefs or {}, table.merge, Spring
    local modOptions = spring.GetModOptions()

    -- Engine 2026.08 moved the defs-sandbox helpers from Spring.Utilities to
    -- BAR.Utilities; support both so older game versions keep working.
    local gametype = (BAR and BAR.Utilities or spring.Utilities).Gametype
    local isRaptors = gametype.IsRaptors()

    -- Unit caps scale with player count and the spawn count multiplier
    local playerCountScale = 1
    if isRaptors or gametype.IsScavengers() then
        playerCountScale = (#spring.GetTeamList() - 2) / 12
    end

    local spawnCountMult = modOptions.raptor_spawncountmult or 3
    local totalSpawnScale = playerCountScale * (spawnCountMult / 3)

    local function scaledMax(base)
        return math.max(1, math.ceil(base * totalSpawnScale))
    end

    local function pveSquad(
        minAnger,
        maxAnger,
        behavior,
        rarity,
        amount,
        weight
    )
        local modePrefix = isRaptors and 'raptor' or 'scav'
        return {
            [modePrefix .. 'customsquad'] = true,
            [modePrefix .. 'squadunitsamount'] = amount or 1,
            [modePrefix .. 'squadminanger'] = minAnger,
            [modePrefix .. 'squadmaxanger'] = maxAnger,
            [modePrefix .. 'squadweight'] = weight or 5,
            [modePrefix .. 'squadrarity'] = rarity or 'basic',
            [modePrefix .. 'squadbehavior'] = behavior,
            [modePrefix .. 'squadbehaviordistance'] = 500,
            [modePrefix .. 'squadbehaviorchance'] = 0.75,
        }
    end

    local function newUnit(sourceUnit, targetUnit, overrides)
        if unitDefs[sourceUnit] and not unitDefs[targetUnit] then
            unitDefs[targetUnit] =
                tableMerge(unitDefs[sourceUnit], overrides or {})
        end
    end

    local baseHealth = unitDefs.raptor_matriarch_basic.health
    local nbHpMult = baseHealth / 60000

    newUnit('raptor_matriarch_electric', 'raptor_mama_el', {
        name = 'Paralyzing Matrona',
        icontype = 'raptor_matriarch_electric',
        health = baseHealth * 1.5,
        customparams = {
            i18n_en_humanname = 'Paralyzing Matrona',
            i18n_en_tooltip = 'Crackling with rage, ready to strike.',
        },
    })

    table.mergeInPlace(unitDefs, {
        raptor_mama_el = {
            maxthisunit = scaledMax(4),
            customparams = pveSquad(65, 1000, 'berserk'),
        },
    }, true)

    -- Metal cost rises with raptor health above 1.3x. It is set in
    -- UnitDef_Post so the game's own post-processing cannot overwrite it.
    local nbHpScale = 1
    if nbHpMult > 1.3 then
        nbHpScale = nbHpMult / 1.3
    end
    local metalCost = math.floor(36000 * nbHpScale)

    local oldUnitDef_Post = UnitDef_Post

    function UnitDef_Post(unitName, unitDef)
        if oldUnitDef_Post then
            oldUnitDef_Post(unitName, unitDef)
        end

        if UnitDefs.raptor_mama_el then
            UnitDefs.raptor_mama_el.metalcost = metalCost
        end
    end
end
