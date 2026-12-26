-- One hidden key combination for each menu, for the buttons of the Edge. They sit on top of your own
-- keys and are never saved, so your key bindings stay as they are.
local _, ns = ...

-- The same combinations as in the widget (menus.js). The commands: the first one this client has.
local MENUS = {
	{ "bags", "CTRL-SHIFT-F1", { "OPENALLBAGS", "TOGGLEBACKPACK" } },
	{ "map", "CTRL-SHIFT-F2", { "TOGGLEWORLDMAP" } },
	{ "character", "CTRL-SHIFT-F3", { "TOGGLECHARACTER0" } },
	{ "quests", "CTRL-SHIFT-F4", { "TOGGLEQUESTLOG" } },
	{ "spells", "CTRL-SHIFT-F5", { "TOGGLESPELLBOOK", "TOGGLEPLAYERSPELLSFRAME" } },
	{ "talents", "CTRL-SHIFT-F6", { "TOGGLETALENTS", "TOGGLEPLAYERSPELLSFRAME" } },
	{ "professions", "CTRL-SHIFT-F7", { "TOGGLEPROFESSIONBOOK", "TOGGLECHARACTER1" } },
	{ "social", "CTRL-SHIFT-F8", { "TOGGLESOCIAL", "TOGGLEFRIENDSTAB" } },
	{ "guild", "CTRL-SHIFT-F9", { "TOGGLEGUILDTAB", "TOGGLEGUILD" } },
	{ "group", "CTRL-SHIFT-F10", { "TOGGLEGROUPFINDER", "TOGGLELFGPARENT" } },
	{ "legacy", "CTRL-SHIFT-F11", { "TOGGLELEGACYSYSTEM", "TOGGLEACHIEVEMENT" } },
	{ "reputation", "CTRL-SHIFT-F12", { "TOGGLECHARACTER2" } },
	{ "pvp", "ALT-SHIFT-F12", { "TOGGLECHARACTER4", "TOGGLEPVP" } },
}

local owner = CreateFrame("Frame")
ns.missing = {} -- the menus with no command in this client
ns.commands = {} -- its commands for windows, to find the right one when one is missing

local function Bind()
	-- The game refuses new keys during a fight.
	if InCombatLockdown() then
		owner:RegisterEvent("PLAYER_REGEN_ENABLED")
		return
	end
	owner:UnregisterEvent("PLAYER_REGEN_ENABLED")

	local known = {}
	wipe(ns.commands)
	for i = 1, GetNumBindings() do
		local command = GetBinding(i)
		if type(command) == "string" then
			known[command] = true
			if command:find("^TOGGLE") or command:find("^OPEN") then
				ns.commands[#ns.commands + 1] = command
			end
		end
	end

	wipe(ns.missing)
	ClearOverrideBindings(owner)
	for _, menu in ipairs(MENUS) do
		local id, key, commands = menu[1], menu[2], menu[3]
		local found
		for _, command in ipairs(commands) do
			if known[command] then
				found = command
				break
			end
		end
		if found then
			SetOverrideBinding(owner, true, key, found)
		else
			ns.missing[#ns.missing + 1] = id
		end
	end
end

owner:RegisterEvent("PLAYER_LOGIN")
owner:SetScript("OnEvent", Bind)

SLASH_EDGEMENUS1 = "/edge"
SlashCmdList.EDGEMENUS = function()
	if #ns.missing == 0 then
		print("|cff66aaffEdge Menus|r: all " .. #MENUS .. " menus are linked.")
	else
		print("|cff66aaffEdge Menus|r: no command in this client for " .. table.concat(ns.missing, ", ") .. ".")
	end
end
