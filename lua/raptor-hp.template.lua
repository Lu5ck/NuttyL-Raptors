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
        -- Raptors chase aircraft too: BAR's own setting (VTOL) stops them,
        -- and OBJECT only covers untargetable decorations. Copies later
        -- tweaks make of these raptors keep it.
        unitDef.nochasecategory = 'OBJECT'

        if unitDef.health and not unitName:match('^raptor_queen_.*') then
            unitDef.health = unitDef.health * TPL_HP_MULTIPLIER
            unitDef.sfxtypes = {}
        end
    end
end

-- This also set raptor metal costs from their health in a UnitDef_Post hook,
-- which BAR stopped calling on 2026-04-11 (#7384). BAR itself sets every
-- raptor's metal cost to half its health after all tweaks run, so a tweak
-- cannot change it any more.
