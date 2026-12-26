-- One hidden key combination for each menu, for the buttons of the Edge. They sit on top of your own
-- keys and are never saved, so your key bindings stay as they are.
local _, ns = ...

-- The same combinations as in the widget (menus.js). The commands: the first one this client has. Last,
-- a button of the game's own menu bar to click, for a menu without a command (Group Finder in Forever).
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
	{ "group", "CTRL-SHIFT-F10", { "TOGGLEGROUPFINDER", "TOGGLELFGPARENT" }, { "LFDMicroButton", "LFGMicroButton" } },
	{ "legacy", "CTRL-SHIFT-F11", { "TOGGLELEGACYSYSTEM", "TOGGLEACHIEVEMENT" } },
	{ "reputation", "CTRL-SHIFT-F12", { "TOGGLECHARACTER2" } },
	{ "pvp", "ALT-SHIFT-F12", { "TOGGLECHARACTER4", "TOGGLEPVP" } },
}

local owner = CreateFrame("Frame")
ns.missing = {} -- the menus with no command in this client
ns.commands = {} -- its commands for windows, to find the right one when one is missing

-- Clicks a button of the game once for each press, when the key comes up. Bound directly, the key clicked
-- the Group Finder button on its way down and again on its way up: the window opened and closed.
local clickers = {}
local function Clicker(id, target)
	local clicker = clickers[id]
	if not clicker then
		clicker = CreateFrame("Button", "EdgeMenusClick_" .. id, UIParent, "SecureActionButtonTemplate")
		clicker:RegisterForClicks("AnyUp")
		clicker:SetAttribute("useOnKeyDown", false)
		clicker:SetAttribute("type", "click")
		clickers[id] = clicker
	end
	clicker:SetAttribute("clickbutton", target)
	return clicker:GetName()
end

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
			if command:find("^TOGGLE") or command:find("^OPEN") or command:find("LF[DG]") or command:find("GROUP") then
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
		local button
		for _, name in ipairs(not found and menu[4] or {}) do
			if type(_G[name]) == "table" and _G[name].GetName then
				button = Clicker(id, _G[name])
				break
			end
		end
		if found then
			SetOverrideBinding(owner, true, key, found)
		elseif button then
			SetOverrideBindingClick(owner, true, key, button, "LeftButton")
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
		print("|cff66aaffEdge Menus|r: all " .. #MENUS .. " menus are linked, and " .. #ns.professions .. " professions.")
	else
		print("|cff66aaffEdge Menus|r: no command in this client for " .. table.concat(ns.missing, ", ") .. ".")
	end
end
