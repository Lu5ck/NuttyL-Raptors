-- TPL_HP_MULTIPLIERX.HP
-- NuttyB v1.52 TPL_HP_MULTIPLIERX HP
-- https://github.com/nuttyb-community/nuttyb

for unitName, unitDef in pairs(UnitDefs) do
    if string.sub(unitName, 1, 24) == 'raptor_land_swarmer_heal' then
        unitDef.reclaimspeed = 100
        unitDef.stealth = false
        unitDef.builder = false
        unitDef.workertime = unitDef.workertime * 0.5
        unitDef.canassist = false
        unitDef.maxthisunit = 0
    end

    if
        unitDef.customparams
        and unitDef.customparams.subfolder == 'other/raptors'
    then
        -- Only raptors with a weapon aimed at aircraft chase them; the rest
        -- keep BAR's VTOL. OBJECT only covers untargetable decorations, so
        -- it lets a raptor chase anything. Copies later tweaks make of these
        -- raptors keep it.
        local targetsAircraft = false
        for _, weapon in ipairs(unitDef.weapons or {}) do
            local categories = string.upper(weapon.onlytargetcategory or '')
            for category in string.gmatch(categories, '%S+') do
                if category == 'VTOL' then
                    targetsAircraft = true
                end
            end
        end
        unitDef.nochasecategory = targetsAircraft and 'OBJECT' or 'VTOL'

        if unitDef.health and not unitName:match('^raptor_queen_.*') then
            unitDef.health = unitDef.health * TPL_HP_MULTIPLIER
            unitDef.sfxtypes = {}
        end
    end
end

-- Raptor metal costs follow their health without the HP multiplier, so a
-- higher multiplier does not make their eggs worth more.
do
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

    late.rules[#late.rules + 1] = function(_, unitDef)
        if
            unitDef.customparams
            and unitDef.customparams.subfolder == 'other/raptors'
            and unitDef.metalcost
            and unitDef.health
        then
            unitDef.metalcost =
                math.floor(unitDef.health * 0.75 / TPL_HP_MULTIPLIER)
        end
    end
end
