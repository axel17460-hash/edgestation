-- What the Edge shows of your character. The game writes it to the disk only when you log out or type
-- /reload: an addon cannot send anything out before that.
local _, ns = ...

local KEEP = 20 -- characters
local now -- the character being played

local function Number(value)
	return type(value) == "number" and value or 0
end

-- One line of text for each character, name=value;name=value, easy to read outside the game.
local function Line(fields)
	local parts = {}
	for _, field in ipairs(fields) do
		local value = tostring(field[2] or ""):gsub("[;=\r\n\"\\]", " ")
		parts[#parts + 1] = field[1] .. "=" .. value
	end
	return table.concat(parts, ";")
end

local function FreeSlots()
	local free = 0
	for bag = 0, 4 do
		local slots, family = C_Container.GetContainerNumFreeSlots(bag)
		if family == 0 then -- not a quiver, a soul bag...
			free = free + Number(slots)
		end
	end
	return free
end

-- The most worn piece of gear, in percent.
local function Durability()
	local lowest = 100
	for slot = 1, 18 do
		local current, most = GetInventoryItemDurability(slot)
		if Number(most) > 0 then
			lowest = math.min(lowest, math.floor(100 * Number(current) / most))
		end
	end
	return lowest
end

local function Read()
	local _, class = UnitClass("player")
	local maxed = Number(UnitXPMax("player")) == 0
		or (GetMaxPlayerLevel and UnitLevel("player") >= GetMaxPlayerLevel())
	now = {
		{ "name", (UnitName("player")) },
		{ "realm", GetRealmName() },
		{ "class", class },
		{ "level", Number(UnitLevel("player")) },
		{ "xp", maxed and 0 or Number(UnitXP("player")) },
		{ "xpmax", maxed and 0 or Number(UnitXPMax("player")) },
		{ "rested", maxed and 0 or Number(GetXPExhaustion()) },
		{ "money", Number(GetMoney()) },
		{ "zone", GetRealZoneText() },
		{ "bags", FreeSlots() },
		{ "durability", Durability() },
	}
end

local function Save()
	if not now then return end
	local db = EdgeMenusDB
	if type(db) ~= "table" then
		db = {}
		EdgeMenusDB = db
	end
	-- Other addons may keep something here for the Edge (EdgePolestar does): leave what is not ours.
	if type(db.characters) ~= "table" then db.characters = {} end
	local line = Line(now) .. ";professions=" .. table.concat(ns.professions, " ") .. ";time=" .. time()
	local me = "name=" .. now[1][2] .. ";realm=" .. now[2][2] .. ";"
	local list = { line }
	for _, old in ipairs(db.characters) do
		if type(old) == "string" and old:sub(1, #me) ~= me and #list < KEEP then
			list[#list + 1] = old
		end
	end
	db.characters = list -- the last played first
	db.missing = table.concat(ns.missing, " ")
	db.commands = table.concat(ns.commands, " ")
end

local frame = CreateFrame("Frame")
for _, event in ipairs({
	"PLAYER_ENTERING_WORLD", "PLAYER_XP_UPDATE", "UPDATE_EXHAUSTION", "PLAYER_LEVEL_UP", "PLAYER_MONEY",
	"ZONE_CHANGED_NEW_AREA", "UPDATE_INVENTORY_DURABILITY", "BAG_UPDATE_DELAYED", "PLAYER_LEAVING_WORLD",
	"PLAYER_LOGOUT",
}) do
	frame:RegisterEvent(event)
end
frame:SetScript("OnEvent", function(_, event)
	if event == "PLAYER_LOGOUT" then
		Save()
	elseif event == "PLAYER_LEAVING_WORLD" then
		-- From here a logout empties the character (0 gold, no bags): keep what was read before.
		ns.leaving = true
	else
		if event == "PLAYER_ENTERING_WORLD" then ns.leaving = false end
		if not ns.leaving then pcall(Read) end
	end
end)
