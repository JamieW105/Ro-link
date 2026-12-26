// Only Luau values enter the project environment. No host callbacks or live credentials.
const harness = `
local event, username, command, entry = ...
local log, count, checks = {}, 0, 0
local function emit(kind, ...)
    if #log >= 100 then return end
    local row = {}
    for i = 1, select("#", ...) do
        table.insert(row, string.sub(tostring(select(i, ...)),1,500))
    end
    table.insert(log, kind .. "  " .. table.concat(row, " "))
end
local function signal()
    local listeners = {}
    return {
        Connect = function(_, fn)
            table.insert(listeners, fn)
            local index = #listeners
            return { Disconnect = function() listeners[index] = nil end }
        end,
        fire = function(...)
            for _, fn in pairs(listeners) do
                count += 1
                fn(...)
            end
        end,
    }
end
local player = {Name=username, DisplayName=username, UserId=101}
local players = { PlayerAdded=signal(), PlayerRemoving=signal(), GetPlayers=function() return {player} end }
local closing = signal()
local game = {Players=players, BindToClose=function(_, fn) closing:Connect(fn) end}
function game:GetService(name)
    if name == "Players" then return players end
    error("Unsupported mock service: "..name)
end
local commands = {}
local function registerCommand(name, handler)
    if type(name) == "table" then
        handler = handler or name.Handler
        name = name.Name
    end
    assert(type(name) == "string" and type(handler) == "function", "Expected command name and handler")
    commands[name] = handler
end
local context = {
    RegisterCommand=registerCommand, RegisterPanelCommand=registerCommand,
    Config={}, Settings={},
    Log=function(...) emit("Log", ...) end,
    Warn=function(...) emit("Warning", ...) end,
    GetPlayers=players.GetPlayers,
    SendBotMessage=function(target, user, channel, content)
        emit("Mock Discord", target, channel, content and content.PlainText)
        return true, {}
    end,
}
local base = getfenv()
local modules, cache = {}, {}
local function loadModule(path)
    if cache[path] ~= nil then return cache[path] end
    local chunk = modules[path]
    assert(chunk, "Missing script: "..tostring(path))
    local parent = {}
    local dir = string.match(path, "^(.*)/") or ""
    for name in pairs(modules) do
        if (string.match(name, "^(.*)/") or "") == dir then
            parent[string.match(name, "([^/%.]+)[^/]*$")] = name
        end
    end
    local env = setmetatable({
        game=game, script={ Parent=parent }, require=loadModule,
        print=context.Log, warn=function(...) emit("Warning", ...) end,
        assert=function(...)
            checks += 1
            return assert(...)
        end,
    }, {__index=base})
    setfenv(chunk, env)
    local result = chunk()
    if path == entry then
        local config = rawget(env, "CONFIG")
        if type(config) == "table" then
            context.Config = config
            for key, field in pairs(config) do
                if type(field) == "table" then
                    context.Settings[key] = field.Default
                end
            end
        end
    end
    cache[path] = result
    return result
end
for i=5,select("#",...),2 do
    local path, chunk = select(i,...)
    modules[path] = chunk
end
local ok, err = pcall(function()
    emit("Start", entry)
    local mod = loadModule(entry)
    if type(mod) == "function" then mod(context,context.Settings)
    elseif type(mod) == "table" then
        if mod.Init then mod.Init(context,context.Settings) end
        if mod.Start then mod.Start(context,context.Settings) end
    end
    emit("Event",event,username)
    if event == "Player joined" then players.PlayerAdded.fire(player)
    elseif event == "Player left" then players.PlayerRemoving.fire(player)
    elseif event == "Server shutdown" then
        closing.fire()
        if type(mod)=="table" and mod.Destroy then mod.Destroy() count+=1 end
    elseif event == "Command" then
        local args = {username=username}
        local function normalize(s) return (string.upper(s):gsub("[ %-]", "_")) end
        if type(mod) == "table" then
            for name,fn in pairs(mod.Commands or {}) do commands[name] = fn end
            for key,panel in pairs(mod.PanelCommands or {}) do
                if type(panel) == "table" and panel.Handler then
                    registerCommand(panel.Name or key, panel.Handler)
                end
            end
        end
        for name,fn in pairs(commands) do
            if normalize(name)==normalize(command) then
                fn({name=name,args=args},context,args)
                count+=1
            end
        end
    end
end)
if not ok then emit("Error",err)
elseif count==0 and event~="Startup" then emit("Skipped","No matching handler")
else emit("Complete", count, count==1 and "handler ·" or "handlers ·", checks, checks==1 and "assertion" or "assertions") end
return not ok and "Failed" or (count==0 and event~="Startup") and "Skipped" or "Passed",table.concat(log,"\\n")
`;

self.onmessage = async ({ data }) => {
  try {
    const { LuauState } = await import('./luau/index.js');
    const state = await LuauState.createAsync();
    const run = state.loadstring(harness, 'Simulator', true);
    const chunks = data.files.flatMap(({ path, source }) => [path, state.loadstring(source, path, true)]);
    const [status, output] = await run(data.event, data.username, data.command, data.entry, ...chunks);
    self.postMessage({ status, output });
  } catch (error) {
    self.postMessage({ status: 'Failed', output: String(error).slice(0, 2000) });
  }
};
