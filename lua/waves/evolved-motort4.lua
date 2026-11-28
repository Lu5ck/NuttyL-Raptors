-- Wave.EvolvedMotorT4
-- Wave Challenge wave: T4 evolved artillery raptors that shell from range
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

    local weapon_poopoo = {
        accuracy = 2048,
        areaofeffect = 256,
        burst = 4,
        burstrate = 0.4,
        flighttime = 12,
        dance = 25,
        craterareaofeffect = 256,
        edgeeffectiveness = 0.7,
        cegtag = 'blob_trail_blue',
        explosiongenerator = 'custom:genericshellexplosion-huge-bomb',
        impulsefactor = 0.4,
        intensity = 0.3,
        interceptedbyshieldtype = 1,
        range = 2300,
        reloadtime = 10,
        rgbcolor = '0.2 0.5 0.9',
        size = 8,
        sizedecay = 0.09,
        soundhit = 'bombsmed2',
        soundstart = 'bugarty',
        sprayangle = 2048,
        tolerance = 60000,
        turnrate = 6000,
        trajectoryheight = 2,
        turret = true,
        weapontype = 'Cannon',
        weaponvelocity = 520,
        startvelocity = 140,
        weaponacceleration = 125,
        weapontimer = 0.2,
        wobble = 14500,
        highTrajectory = 1,
        damage = { default = 900, shields = 600 },
    }

    -- The Evolved Lobber: a copy of BAR's unused raptorartillery that fires
    -- four long-range shells per volley. It was defined in main-defs.lua for
    -- every game; only this wave spawns it.
    local base = 'raptorartillery'
    local name = 'raptor_evolved_motort4'
    if unitDefs[base] and not unitDefs[name] then
        local copy = deepCopy(unitDefs[base])
        insertMissing(copy, {
            name = 'Evolved Lobber',
            customparams = {
                i18n_en_humanname = 'Evolved Lobber',
                i18n_en_tooltip = 'These lobbers did not just evolve—they became deadlier than anything before them.',
            },
        })
        unitDefs[name] = copy
    end

    local unitDef = unitDefs[name]
    if unitDef then
        unitDef.icontype = 'raptor_allterrain_arty_basic_t4_v1'
        patchWeapon(unitDef, 'poopoo', weapon_poopoo)
        unitDef.weapons = {
            [1] = {
                badtargetcategory = 'MOBILE',
                def = 'poopoo',
                maindir = '0 0 1',
                maxangledif = 50,
                onlytargetcategory = 'NOTAIR',
            },
        }

        table.mergeInPlace(unitDefs, {
            raptor_evolved_motort4 = {
                -- Keeps 2500 away from its target
                customparams = pveSquad(
                    50,
                    300,
                    'artillery',
                    'special',
                    12,
                    3,
                    2500
                ),
            },
        }, true)
    end
end
