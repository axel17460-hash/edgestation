// WoW Menu Keys: presses one key in World of Warcraft when the "WoW Menus" widget asks.
//
// - One tap on the widget is one press of one key. No sequences, no repeats, no timers.
// - Only while a WoW window is in front. It never looks into the running game or changes it.
// - It reads one file, the one the Edge Menus addon saves when you log out: EdgeMenus.lua.
// - Only letters, F1 to F12 and Esc, with Shift, Ctrl or Alt. Not the numbers of the action bar.
// - Only this PC can reach it (127.0.0.1), and web pages cannot: they cannot send its header.
//
// Written for the C# 5 compiler that comes with Windows. Install.cmd builds it from this file.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("WoW Menu Keys")]
[assembly: AssemblyProduct("WoW Menu Keys")]

public static class WowMenuKeys
{
    const int Port = 47823;
    const int Hold = 40; // ms, long enough for the game to see the key

    public static void Main()
    {
        bool first;
        using (new Mutex(true, "Local\\WowMenuKeys", out first))
        {
            if (!first) return;
            var listener = new TcpListener(IPAddress.Loopback, Port);
            listener.Start();
            while (true)
            {
                try
                {
                    using (var client = listener.AcceptTcpClient()) Serve(client);
                }
                catch (IOException) { }
                catch (SocketException) { }
            }
        }
    }

    static void Serve(TcpClient client)
    {
        client.ReceiveTimeout = client.SendTimeout = 1000;
        var stream = client.GetStream();
        var head = ReadHead(stream);
        int status;
        var body = Answer(head, out status);
        var content = Encoding.UTF8.GetBytes(body);
        var start = Encoding.ASCII.GetBytes(
            "HTTP/1.1 " + status + (status == 200 ? " OK" : " Refused") +
            "\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: " + content.Length +
            "\r\nConnection: close\r\n\r\n");
        stream.Write(start, 0, start.Length);
        stream.Write(content, 0, content.Length);
    }

    static string[] ReadHead(Stream stream)
    {
        var text = new StringBuilder();
        while (text.Length < 8192)
        {
            int next = stream.ReadByte();
            if (next < 0) break;
            text.Append((char)next);
            if (next == '\n' && text.ToString().EndsWith("\r\n\r\n")) break;
        }
        return text.ToString().Split(new[] { "\r\n" }, StringSplitOptions.None);
    }

    static string Answer(string[] head, out int status)
    {
        status = 403;
        bool ours = false, local = false;
        for (int i = 1; i < head.Length; i++)
        {
            int colon = head[i].IndexOf(':');
            if (colon < 0) continue;
            var name = head[i].Substring(0, colon).Trim().ToLowerInvariant();
            var value = head[i].Substring(colon + 1).Trim();
            if (name == "x-wow-menu") ours = value == "1";
            if (name == "host") local = value == "127.0.0.1:" + Port;
        }
        if (!ours || !local) return "no";

        status = 200;
        var request = head[0].Split(' ');
        const string press = "/press?key=";
        if (request.Length < 2) { status = 400; return "no"; }
        if (request[0] == "GET" && request[1] == "/") return "ok";
        if (request[0] == "GET" && request[1] == "/character") return Character(GameFolders());
        if (request[0] == "POST" && request[1].StartsWith(press, StringComparison.Ordinal))
            return Press(Uri.UnescapeDataString(request[1].Substring(press.Length)));
        status = 404;
        return "no";
    }

    /// What the addon saved last, as the game wrote it. Empty when there is nothing yet.
    public static string Character(IEnumerable<string> games)
    {
        FileInfo last = null;
        foreach (var game in games)
        {
            try
            {
                if (!Directory.Exists(game)) continue;
                foreach (var version in Directory.GetDirectories(game, "_*_"))
                {
                    var accounts = Path.Combine(version, "WTF", "Account");
                    if (!Directory.Exists(accounts)) continue;
                    foreach (var account in Directory.GetDirectories(accounts))
                    {
                        var file = new FileInfo(Path.Combine(account, "SavedVariables", "EdgeMenus.lua"));
                        if (file.Exists && file.Length < 65536 && (last == null || file.LastWriteTimeUtc > last.LastWriteTimeUtc))
                            last = file;
                    }
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
        if (last == null) return "";
        try { return File.ReadAllText(last.FullName, Encoding.UTF8); }
        catch (IOException) { return ""; } // the game is writing it: the widget asks again
        catch (UnauthorizedAccessException) { return ""; }
    }

    /// The folders that can hold the versions of the game (_forever_, _retail_...).
    static IEnumerable<string> GameFolders()
    {
        var folders = new List<string>();
        using (var key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\WOW6432Node\Blizzard Entertainment\World of Warcraft"))
        {
            var path = key == null ? null : key.GetValue("InstallPath") as string;
            if (!string.IsNullOrEmpty(path)) folders.Add(Path.GetDirectoryName(path.TrimEnd('\\')));
        }
        var usual = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "World of Warcraft");
        if (!folders.Contains(usual)) folders.Add(usual);
        folders.RemoveAll(string.IsNullOrEmpty);
        return folders;
    }

    static string Press(string combo)
    {
        var keys = Parse(combo);
        if (keys == null) return "key";
        var window = GetForegroundWindow();
        uint process;
        uint thread = GetWindowThreadProcessId(window, out process);
        if (!IsWow(process)) return "focus";

        // The layout of the game, so that a letter is the same letter on AZERTY and QWERTY.
        var layout = GetKeyboardLayout(thread);
        var down = new INPUT[keys.Count];
        var up = new INPUT[keys.Count];
        for (int i = 0; i < keys.Count; i++)
        {
            down[i] = Key(keys[i], layout, 0);
            up[keys.Count - 1 - i] = Key(keys[i], layout, KEYEVENTF_KEYUP);
        }
        int size = Marshal.SizeOf(typeof(INPUT));
        uint sent = SendInput((uint)down.Length, down, size);
        Thread.Sleep(Hold);
        SendInput((uint)up.Length, up, size);
        return sent == down.Length ? "ok" : "refused";
    }

    /// "B", "F5", "Esc" or "Shift+M" as virtual keys, the last one the key itself. Null if it is not allowed.
    public static List<ushort> Parse(string combo)
    {
        var parts = combo.ToUpperInvariant().Replace(" ", "").Split('+');
        var keys = new List<ushort>();
        for (int i = 0; i < parts.Length - 1; i++)
        {
            ushort modifier;
            if (parts[i] == "SHIFT") modifier = 0x10;
            else if (parts[i] == "CTRL") modifier = 0x11;
            else if (parts[i] == "ALT") modifier = 0x12;
            else return null;
            if (keys.Contains(modifier)) return null;
            keys.Add(modifier);
        }
        var key = parts[parts.Length - 1];
        int number;
        if (key.Length == 1 && key[0] >= 'A' && key[0] <= 'Z') keys.Add(key[0]);
        else if (key == "ESC" && keys.Count == 0) keys.Add(0x1B);
        else if (key.Length > 1 && key[0] == 'F' && int.TryParse(key.Substring(1), out number)
            && number >= 1 && number <= 12 && !(number == 4 && keys.Contains(0x12))) // Alt+F4 closes the game
            keys.Add((ushort)(0x70 + number - 1));
        else return null;
        return keys;
    }

    /// The programs of the game: Wow, WowClassic, and the names Blizzard gives other versions. Not the WowUp addon manager.
    public static bool IsWowName(string name)
    {
        return name.StartsWith("Wow", StringComparison.OrdinalIgnoreCase)
            && !name.StartsWith("WowUp", StringComparison.OrdinalIgnoreCase)
            && !name.StartsWith("WowMenuKeys", StringComparison.OrdinalIgnoreCase);
    }

    static bool IsWow(uint process)
    {
        if (process == 0) return false;
        try
        {
            using (var program = Process.GetProcessById((int)process)) return IsWowName(program.ProcessName);
        }
        catch (ArgumentException) { return false; } // it closed meanwhile
        catch (InvalidOperationException) { return false; }
    }

    static INPUT Key(ushort key, IntPtr layout, uint flags)
    {
        var input = new INPUT { type = 1 };
        input.data.keyboard.wVk = key;
        input.data.keyboard.wScan = (ushort)MapVirtualKeyEx(key, 0, layout);
        input.data.keyboard.dwFlags = flags;
        return input;
    }

    const uint KEYEVENTF_KEYUP = 2;

    [StructLayout(LayoutKind.Sequential)]
    public struct INPUT { public uint type; public DATA data; }

    // Windows checks the size of INPUT, and the mouse is its largest member.
    [StructLayout(LayoutKind.Explicit)]
    public struct DATA
    {
        [FieldOffset(0)] public MOUSEINPUT mouse;
        [FieldOffset(0)] public KEYBDINPUT keyboard;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }

    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }

    [DllImport("user32.dll", SetLastError = true)]
    static extern uint SendInput(uint count, INPUT[] inputs, int size);
    [DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")]
    static extern IntPtr GetKeyboardLayout(uint thread);
    [DllImport("user32.dll")]
    static extern uint MapVirtualKeyEx(uint code, uint type, IntPtr layout);
}
