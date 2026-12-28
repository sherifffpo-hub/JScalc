# JSDeck

An iPad page that works like a Stream Deck for a Windows laptop, in the EngCalc design. Keys open Claude, Edge, Visual Studio, VS Code, Telegram, WhatsApp and File Explorer **on the laptop**, and the rest of the screen shows the laptop's live readings.

![JSDeck with demo readings](screenshot.png)

## Start

1. Copy this `deck` folder to the laptop and open **`start.bat`**. The first time, it offers to install Node.js (free) if it is missing. Nothing else is installed.
2. If Windows Firewall asks, allow access on your network.
3. The pairing page opens on the laptop. Scan its QR code with the iPad camera (both on the same Wi-Fi).
4. In Safari: Share → **Add to Home Screen** for a full-screen app. If the new icon asks for a code, press **Pair a device** on the laptop page and type the code once.

Keep the black window open; closing it stops JSDeck. To start it with Windows, press Win+R, open `shell:startup`, and put a shortcut to `start.bat` there. To keep the iPad screen on: Settings → Display & Brightness → Auto-Lock → Never.

If the iPad cannot open the page, run **`allow-ipad.bat`** once. It asks for admin and opens port 8787 to the local network only.

If the router gives the laptop a new address, pair again. Reserving the address in the router's settings avoids that.

## Who can use it

- **One device.** The first device that opens the pairing link gets a secret key, and the link stops working. Other devices see only the code screen. Pairing another device replaces the first.
- **Same network only.** Requests from outside the laptop's own network are refused, and the page never uses the internet.
- The iPad can only press keys listed in `apps.json`. It cannot send commands or file paths.
- The page is plain HTTP, so use it on your home Wi-Fi with a password, not on public Wi-Fi.

## Keys

A key with an orange light has a window open: pressing it brings that window to the front instead of opening a second one. If only one of Visual Studio and VS Code is installed, only that key shows.

To add a key, add a line to `apps.json` and restart. `names` is the name in the Start menu (`*` and `?` work), `process` is the program's name in Task Manager without `.exe`. Use `"run": "C:\\path\\app.exe"` for a program that is not in the Start menu.

```json
{ "id": "spotify", "label": "Spotify", "icon": "app", "names": ["Spotify"], "process": ["Spotify"] }
```

## Music on the iPad

The strip at the bottom plays, pauses and changes the song in **Apple Music on the iPad**, and **Library** lists your songs with search and artists. The sound comes from the iPad.

Safari does not let a web page control another app, so each button runs a Shortcut on the iPad. The Shortcuts app shows for a moment, then the page comes back. Make these five once; names must match exactly:

| Shortcut | Actions |
|---|---|
| `JSDeck Play` | Play/Pause → Open App |
| `JSDeck Next` | Skip Forward → Open App |
| `JSDeck Back` | Skip Back (to Previous Song) → Open App |
| `JSDeck Song` | Find Music where Title is *Shortcut Input*, Limit 1 → Play Music → Open App |
| `JSDeck Library` | Find Music (no filter, no limit) → Get Contents of URL → Open App |

For `JSDeck Library`, the URL is *Shortcut Input*, Method POST, Request Body JSON, with three Text fields: `title`, `artist` and `album`. Each holds the *Music* result, set to show Title, Artist or Album.

In every Open App choose Safari (or JSDeck, if it is on the Home Screen and in the list). Then press **Library → I made the Shortcuts → Get my songs**. Press **Update songs** after adding music.

Limits: the page cannot see what is playing now, so it shows the last song picked here. A song is found by its title, so if two songs share a title, Apple Music plays the first. Playlists are not listed. The song list is saved on the laptop in `.music.json` and is deleted by **Remove this device**.

## Readings

Processor load (total and per thread), clock, temperature, uptime · memory · graphics load and memory · battery charge, time left, power, voltage, health, cycles · network speed, Wi-Fi name and signal · drives, disk speed and health · busiest apps · model, Windows version, screen, brightness.

Readings run only while the iPad is watching. A reading the laptop does not report is left out: many laptops hide battery health or cycles, and Windows has no standard fan speed reading. The temperature is Windows' ACPI zone, which can differ from the core temperature. Graphics temperature and power need an NVIDIA card and are read only while plugged in, to save battery.

## Code

`server.js` (pages, pairing, live stream), `net.js` (same-network check), `music.js` (song list), `windows/launcher.ps1` (opens apps), `windows/sampler.ps1` (sensors), `public/` (iPad page and laptop page). `npm test` runs the tests, `npm run demo` shows made-up readings on any system. QR code: qrcode-generator (MIT). Fonts: IBM Plex (OFL). App logos: simple-icons (CC0).
