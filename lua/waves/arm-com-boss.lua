-- Wave.ArmComBoss
-- Mini Bosses wave: Arm Com Boss, a raptor-side Armada boss commander
-- Authors: RCore, Altwaal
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

    -- Shares the Doombringer cap, which grows with the queen count
    local mqNumQueens = tonumber(modOptions.raptor_queen_count) or 1
    local maxBosses =
        math.max(3, scaledMax(math.floor((21 * mqNumQueens + 36) / 19)))

    newUnit('armcomboss', 'raptor_armcomboss', {
        name = 'Arm Com Boss',
        icontype = 'armcomboss',
        health = baseHealth * 6,
        customparams = {
            i18n_en_humanname = 'Arm Com Boss',
            i18n_en_tooltip = 'Swift and sharp, a noble among raptors.',
        },
    })

    table.mergeInPlace(unitDefs, {
        raptor_armcomboss = {
            explodeas = 'ScavComBossExplo',
            maxthisunit = maxBosses,
            -- Arrives with Queenling Prima, then stays for the game
            customparams = pveSquad(70, 1000, 'berserk'),
            weapondefs = {
                armcomlaserboss = {
                    name = 'Laser Boss',
                    reloadtime = 0,
                    rgbcolor = '0.3 1 0',
                    range = 1250,
                    speed = 25,
                    damage = {
                        default = 4800,
                        commanders = 2400,
                        shield = 5000,
                    },
                },
                armcomsealaserboss = {
                    name = 'Sea Laser Boss',
                    damage = { default = 5000 },
                },
            },
            weapons = {
                [1] = {
                    def = 'armcomlaserboss',
                    badtargetcategory = 'VTOL OBJECT',
                },
                [2] = {
                    def = 'armcomsealaserboss',
                    maindir = '0 0 1',
                    maxangledif = 180,
                    badtargetcategory = 'VTOL OBJECT',
                },
            },
        },
    }, true)

    -- Metal cost rises with raptor health above 1.3x
    local nbHpMult = baseHealth / 60000
    local nbHpScale = 1
    if nbHpMult > 1.3 then
        nbHpScale = nbHpMult / 1.3
    end

    -- BAR sets every raptor's metal and energy cost from its health after
    -- all tweaks run. Its later defs steps still call Spring.GetModOptions
    -- (alldefs_post when the weapons load, and ModOptions_Post last), so
    -- values set from a wrapper around it are the ones the game keeps.
    -- NuttyL tweaks share one wrapper: rules first, then each unit's values.
    local late = NuttyLLateValues
    if not late then
        late = { unitDefs = UnitDefs or {}, rules = {}, values = {} }
        NuttyLLateValues = late
        local function apply()
            for _, rule in ipairs(late.rules) do
                for unitName, unitDef in pairs(late.unitDefs) do
                    rule(unitName, unitDef)
                end
            end
            for unitName, values in pairs(late.values) do
                local unitDef = late.unitDefs[unitName]
                if unitDef then
                    for key, value in pairs(values) do
                        unitDef[key] = value
                    end
                end
            end
        end
        local spring = Spring
        local getModOptions = spring and spring.GetModOptions
        if getModOptions then
            pcall(function()
                spring.GetModOptions = function(...)
                    pcall(apply)
                    return getModOptions(...)
                end
            end)
        end
    end

    late.values.raptor_armcomboss = {
        metalcost = math.floor(45000 * nbHpScale),
    }
end
