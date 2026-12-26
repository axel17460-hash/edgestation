-- A hidden key for each of your professions that has a window, for the second tap on the Edge. Like the
-- menus, they are never saved and your own keys stay as they are.
local _, ns = ...

-- By skill line, the game's number for a profession. The same combinations as in the widget
-- (professions.js). No F4: Alt+F4 closes the game. Skinning has no window.
local KEYS = {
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

local owner = CreateFrame("Frame")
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
			local spell = KEYS[line] and Opener(offset, count)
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

local function Bind()
	-- The game refuses new keys during a fight.
	if InCombatLockdown() then
		owner:RegisterEvent("PLAYER_REGEN_ENABLED")
		return
	end
	owner:UnregisterEvent("PLAYER_REGEN_ENABLED")

	local ok, found = pcall(Read)
	if not ok then return end
	wipe(ns.professions)
	ClearOverrideBindings(owner)
	for i, one in ipairs(found) do
		local button = Button(one.line)
		button:SetAttribute("spell", one.spell)
		SetOverrideBindingClick(owner, true, KEYS[one.line], button:GetName(), "LeftButton")
		ns.professions[i] = one.line
	end
end

-- A profession learned, dropped or trained to its next rank changes the spells.
for _, event in ipairs({ "PLAYER_LOGIN", "SKILL_LINES_CHANGED", "SPELLS_CHANGED" }) do
	owner:RegisterEvent(event)
end
owner:SetScript("OnEvent", Bind)
