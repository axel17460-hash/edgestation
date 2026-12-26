-- Hands the Polestar guide you follow to the Edge: where you are, and the steps after that.
--
-- An addon cannot send anything out of the game. It leaves the guide in the saved variables of Edge Menus,
-- which the game writes to the disk at each /reload and logout and the helper of the WoW Menus widget reads.
local BEFORE = 3 -- steps already passed
local AFTER = 60
local SPOTS = 20 -- places of one goal, spread over all it has
-- The helper refuses a file from 64 KB on, which would leave the WoW Menus widget without a character too.
local MOST = 40000
local A_FRAME = 3 -- steps read in one frame: a guide is never read in one go while you play
local LOOK_EVERY = 20

local SYNC_KEY = "ALT-SHIFT-F2" -- the same combinations as in the widget (link.js)
local WINDOW_KEY = "ALT-SHIFT-F1"

local owner = CreateFrame("Frame")
local dirty = true
local reading

-- Text without the color, link and picture codes of the game. "|" separates the fields.
local function Clean(value)
	if value == nil then return "" end
	local text = tostring(value)
	text = text:gsub("||", "/"):gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|cn[^:]*:", ""):gsub("|H.-|h", "")
	text = text:gsub("|T.-|t", ""):gsub("|A.-|a", ""):gsub("|n", " "):gsub("|%a", "")
	return (text:gsub("[|%c]", " "))
end

local function Line(...)
	local parts = { ... }
	for i = 1, select("#", ...) do parts[i] = Clean(parts[i]) end
	return table.concat(parts, "|")
end

local function Percent(value)
	return type(value) == "number" and ("%.1f"):format(value) or ""
end

-- A place on the map as this client draws it. Polestar keeps some in the frame of the 2004 maps (`f`).
local function Place(map, x, y, f)
	if not (map and x and y) then return end
	if f then
		local C = Polestar.Compat
		local continent, wx, wy = C.MapToWorld(map, x, y, f)
		if not continent then return end
		x, y = C.WorldToMap(continent, wx, wy, map)
		if not x then return end
	end
	return x, y
end

local function Spots(goal)
	local list = goal and goal.spots
	if type(list) ~= "table" or #list < 2 then return "" end
	local out = {}
	local step = math.max(1, #list / SPOTS)
	for n = 0, math.min(#list, SPOTS) - 1 do
		local spot = list[1 + math.floor(n * step)]
		local x, y = Place(goal.map, spot.x, spot.y, goal.f)
		if x and not spot.alt then out[#out + 1] = Percent(x) .. "," .. Percent(y) end
	end
	return table.concat(out, ";")
end

local function Goal(view, raw)
	if view.status == "na" or view.folded or view.header then return end
	local x, y = Place(view.map, view.x, view.y, view.f)
	local progress = view.progress or {}
	return Line("G", view.t, view.status, view.text, progress.cur, progress.max, view.note, x and view.map, Percent(x),
		Percent(y), view.item, view.optional and 1 or "", Spots(raw))
end

-- Fills `out` with the guide. Runs in a coroutine, and stops when `gone()` says that the guide changed.
local function Read(out, gone)
	local E = Polestar.Engine
	local guide = E.GetGuide()
	if not guide then
		out[1] = Line("H", 1, UnitName("player"), time(), "", 0, 0)
		return true
	end
	local live = E.GetLiveStep() or 0
	local from = live > 0 and live or #guide.steps + 1
	out[1] = Line("H", 1, UnitName("player"), time(), guide.title, live > 0 and E.StepNumber(live) or 0, E.StepTotal())
	local size, maps, taken = 0, {}, 0

	local function Add(lines)
		local more = 0
		for _, line in ipairs(lines) do
			local _, escaped = line:gsub('["\\]', "")
			more = more + #line + escaped + 6
		end
		if size + more > MOST then return false end
		size = size + more
		for _, line in ipairs(lines) do out[#out + 1] = line end
		return true
	end

	local function Step(i)
		local number, hidden = E.StepNumber(i)
		if hidden then return end
		local view = E.GetStepView(i)
		if not view or view.status == "na" then return end
		local lines = { Line("S", number, i == live and "live" or view.status, view.title, view.note, view.travel or view.why) }
		for _, goal in ipairs(view.goals) do
			local line = Goal(goal, guide.steps[i].goals[goal.index])
			if line then lines[#lines + 1] = line end
			if line and goal.map then maps[goal.map] = true end
		end
		return lines
	end

	-- First what is to be done along the way, whatever the step.
	for _, along in ipairs(E.GetAlong()) do
		local lines = { Line("A", along.title) }
		for _, goal in ipairs(along.goals) do
			local line = Goal(goal)
			if line then lines[#lines + 1] = line end
			if line and goal.map then maps[goal.map] = true end
		end
		Add(lines)
	end

	local passed, i = {}, from - 1
	while i >= 1 and #passed < BEFORE do
		local lines = Step(i)
		if lines then table.insert(passed, 1, lines) end
		i = i - 1
		if from - i > 25 then break end
	end
	for _, lines in ipairs(passed) do Add(lines) end

	for s = from, #guide.steps do
		if (s - from) % A_FRAME == A_FRAME - 1 then
			coroutine.yield()
			if gone() then return false end
		end
		local lines = Step(s)
		if lines then
			taken = taken + 1
			if taken > AFTER or not Add(lines) then break end
		end
	end
	for map in pairs(maps) do
		out[#out + 1] = Line("Z", map, Polestar.Compat.GetMapName(map))
	end
	return true
end

local function Keep(out)
	if type(EdgeMenusDB) ~= "table" then EdgeMenusDB = { characters = {} } end
	EdgeMenusDB.polestar = out
end

local function Start()
	dirty = false
	local out = {}
	local thread = coroutine.create(Read)
	return function()
		local ok, done = coroutine.resume(thread, out, function() return dirty end)
		if not ok then return true, tostring(done) end
		if coroutine.status(thread) ~= "dead" then return false end
		if done then Keep(out) end
		return true
	end
end

local function Now()
	local go = Start()
	local over, problem
	repeat over, problem = go() until over
	reading = nil
	return problem
end

-- While you play: only when something changed, outside a fight, a few steps in each frame.
local function Look()
	if not dirty or reading or InCombatLockdown() then return end
	reading = Start()
	local function Go()
		if not reading then return end
		if reading() then reading = nil else C_Timer.After(0, Go) end
	end
	Go()
end

local function Changed() dirty = true end

-- The Sync button of the Edge: a /reload, the only moment the game writes to the disk. Not during a fight.
local sync = CreateFrame("Button", "EdgePolestarSync", UIParent)
sync:RegisterForClicks("AnyUp")
sync:SetScript("OnClick", function()
	if InCombatLockdown() then
		print("|cff66aaffEdge Polestar|r: not during a fight.")
		return
	end
	Now()
	if C_UI and C_UI.Reload then C_UI.Reload() else ReloadUI() end
end)

local function Bind()
	if InCombatLockdown() then -- the game refuses new keys during a fight
		owner:RegisterEvent("PLAYER_REGEN_ENABLED")
		return
	end
	owner:UnregisterEvent("PLAYER_REGEN_ENABLED")
	ClearOverrideBindings(owner)
	SetOverrideBindingClick(owner, true, SYNC_KEY, "EdgePolestarSync", "LeftButton")
	SetOverrideBinding(owner, true, WINDOW_KEY, "POLESTAR_TOGGLE")
end

owner:RegisterEvent("PLAYER_LOGIN")
owner:SetScript("OnEvent", function(_, event)
	Bind()
	if event ~= "PLAYER_LOGIN" then return end
	for _, message in ipairs({ "STEP_CHANGED", "STEP_UPDATED", "GUIDE_CHANGED", "TABS_CHANGED", "NAMES_LOADED" }) do
		Polestar.On(message, Changed)
	end
	C_Timer.NewTicker(LOOK_EVERY, Look)
end)

SLASH_EDGEPOLESTAR1 = "/edgepolestar"
SlashCmdList.EDGEPOLESTAR = function()
	local problem = Now()
	local list = type(EdgeMenusDB) == "table" and EdgeMenusDB.polestar or {}
	print("|cff66aaffEdge Polestar|r: " .. (problem or (#list .. " lines ready. They reach the Edge at the next /reload.")))
end
