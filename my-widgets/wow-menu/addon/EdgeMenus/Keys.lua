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

-- Then a hidden key for each of your professions that has a window, for the second tap on the Edge.

-- By skill line, the game's number for a profession. The same combinations as in the widget
-- (professions.js). No F4: Alt+F4 closes the game. Skinning has no window.
-- Alt+Shift+F1 and Alt+Shift+F2 belong to the EdgePolestar addon.
local PROFESSIONS = {
	[171] = "ALT-CTRL-SHIFT-F1", -- Alchemy
	[164] = "ALT-CTRL-SHIFT-F2", -- Blacksmithing
	[333] = "ALT-CTRL-SHIFT-F3", -- Enchanting
	[202] = "ALT-CTRL-SHIFT-F5", -- Engineering
	[165] = "ALT-CTRL-SHIFT-F6", -- Leatherworking
	[197] = "ALT-CTRL-SHIFT-F7", -- Tailoring
	[186] = "ALT-CTRL-SHIFT-F8", -- Mining
	[182] = "ALT-CTRL-SHIFT-F9", -- Herbalism
	[185] = "ALT-CTRL-SHIFT-F10", -- Cooking
	[129] = "ALT-CTRL-SHIFT-F11", -- First Aid
	[356] = "ALT-CTRL-SHIFT-F12", -- Fishing
}

local crafts = CreateFrame("Frame")
local buttons = {}
ns.professions = {} -- the skill lines the Edge can open, in the game's order

-- The spell that opens the window of a profession. Its other spells (Find Minerals...) do not.
local function Opener(offset, count)
	for slot = offset + 1, offset + count do
		local item = C_SpellBook.GetSpellBookItemInfo(slot, Enum.SpellBookSpellBank.Player)
		local spell = item and item.spellID
		if spell and C_TradeSkillUI.CanTradeSkillShowCraftingUI(spell) then return spell end
	end
end

local function Read()
	local found = {}
	local list = { GetProfessions() }
	for i = 1, table.maxn(list) do -- an empty place is nil
		if list[i] then
			local _, _, _, _, count, offset, line = GetProfessionInfo(list[i])
			local spell = PROFESSIONS[line] and Opener(offset, count)
			if spell then found[#found + 1] = { line = line, spell = spell } end
		end
	end
	return found
end

-- Opening a profession is casting its spell, which only a secure button may do.
local function Button(line)
	local button = buttons[line]
	if not button then
		button = CreateFrame("Button", "EdgeMenusProfession" .. line, UIParent, "SecureActionButtonTemplate")
		button:RegisterForClicks("AnyDown")
		button:SetAttribute("useOnKeyDown", true)
		button:SetAttribute("type", "spell")
		buttons[line] = button
	end
	return button
end

local function BindProfessions(_, event)
	-- Between two worlds, or while logging out, the list can be empty.
	if ns.leaving and event ~= "PLAYER_ENTERING_WORLD" then return end
	-- The game refuses new keys during a fight.
	if InCombatLockdown() then
		crafts:RegisterEvent("PLAYER_REGEN_ENABLED")
		return
	end
	crafts:UnregisterEvent("PLAYER_REGEN_ENABLED")

	local ok, found = pcall(Read)
	if not ok then return end
	wipe(ns.professions)
	ClearOverrideBindings(crafts)
	for i, one in ipairs(found) do
		local button = Button(one.line)
		button:SetAttribute("spell", one.spell)
		SetOverrideBindingClick(crafts, true, PROFESSIONS[one.line], button:GetName(), "LeftButton")
		ns.professions[i] = one.line
	end
end

-- A profession learned, dropped or trained to its next rank changes the spells.
for _, event in ipairs({ "PLAYER_LOGIN", "PLAYER_ENTERING_WORLD", "SKILL_LINES_CHANGED", "SPELLS_CHANGED" }) do
	crafts:RegisterEvent(event)
end
crafts:SetScript("OnEvent", BindProfessions)

SLASH_EDGEMENUS1 = "/edge"
SlashCmdList.EDGEMENUS = function()
	if #ns.missing == 0 then
		print("|cff66aaffEdge Menus|r: all " .. #MENUS .. " menus are linked, and " .. #ns.professions .. " professions.")
	else
		print("|cff66aaffEdge Menus|r: no command in this client for " .. table.concat(ns.missing, ", ") .. ".")
	end
end
