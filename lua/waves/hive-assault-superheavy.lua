-- Wave.HiveAssaultSuperheavy
-- Wave Challenge wave: a short burst of large superheavy hive assault squads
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

    -- Copies a unit, filling in only what the copy lacks
    local function deepCopy(orig)
        local copy = {}
        for k, v in pairs(orig) do
            copy[k] = type(v) == 'table' and deepCopy(v) or v
        end
        return copy
    end

    local function insertMissing(target, source)
        for k, v in pairs(source) do
            if type(v) == 'table' then
                target[k] = target[k] or {}
                insertMissing(target[k], v)
            elseif target[k] == nil then
                target[k] = v
            end
        end
    end

    -- Sets each field of a weapon, adding the weapon if the unit lacks it
    local function patchWeapon(unitDef, weaponName, fields)
        unitDef.weapondefs = unitDef.weapondefs or {}
        unitDef.weapondefs[weaponName] = unitDef.weapondefs[weaponName] or {}
        for field, value in pairs(fields) do
            unitDef.weapondefs[weaponName][field] = value
        end
    end

    -- Its spore anti-air flies faster, without textures or smoke trails
    local weapon_common = {
        texture1 = {},
        texture2 = {},
        tracks = false,
        weaponvelocity = 4000,
        smokePeriod = {},
        smoketime = {},
        smokesize = {},
        smokecolor = {},
        smoketrail = 0,
    }

    -- The Super Heavy Armored Assault Raptor: a much tougher, slower Apex
    -- Brawler. It was defined in main-defs.lua for every game; only this wave
    -- spawns it.
    local base = 'raptor_land_assault_basic_t4_v2'
    local name = 'raptor_hive_assault_superheavy'
    if unitDefs[base] and not unitDefs[name] then
        local copy = deepCopy(unitDefs[base])
        insertMissing(copy, {
            name = 'Super Heavy Armored Assault Raptor',
            customparams = {
                i18n_en_humanname = 'Super Heavy Armored Assault Raptor',
                i18n_en_tooltip = 'These super-heavy armored beasts may be slow, but they’re built to take a pounding and keep rolling.',
            },
        })
        unitDefs[name] = copy
    end

    local unitDef = unitDefs[name]
    if unitDef then
        unitDef.health = 35000
        unitDef.speed = 16.0
        unitDef.nochasecategory = 'OBJECT'
        unitDef.icontype = 'raptor_land_assault_basic_t4_v2'
        patchWeapon(unitDef, 'aaweapon', weapon_common)

        table.mergeInPlace(unitDefs, {
            raptor_hive_assault_superheavy = {
                customparams = pveSquad(80, 85, 'berserk', 'basic', 25, 1),
            },
        }, true)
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

    -- Its eggs keep the value NuttyB gave it, not half its health
    late.values[name] = { metalcost = 9000 }
end
