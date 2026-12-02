<p align="center">
  <img src="docs/icon.png" width="96" alt="The Arky button: a golden star in a golden ring" />
</p>

<h1 align="center">Arky</h1>

<p align="center">
  <b>A companion for World of Warcraft.</b><br />
</p>

<p align="center">
  <a href="https://github.com/Leoocast/arky-wow/releases/latest"><b>Download for Windows</b></a>
  &emsp;
  <a href="https://leoocast.github.io/arky-wow/">Website and live demo</a>
  &emsp;
  <a href="README.es.md">Español</a>
</p>

<p align="center">
  <img src="docs/og-image.png" width="860" alt="Arky over World of Warcraft: a chat with a video guide to Wailing Caverns, the character's header and the quest log" />
</p>

> [!NOTE]
> **Beta 14.1** Arky is brand new, so expect some rough edges. If something breaks, please [open an issue](https://github.com/Leoocast/arky-wow/issues).

## A quick look

<p align="center">
  <img src="docs/img/replay-en.gif" width="840" alt="The Journal's big map replaying a day in Tirisfal Glades: the path draws itself while mobs and deaths appear, with the clock, the place and the counters in the bar below" /><br />
  <sub><b>Replay your day.</b> A real first day of a new character: from level 1 to 9 in Tirisfal Glades, 223 mobs and 4 deaths, at ×300.</sub>
</p>

<p align="center">
  <img src="docs/img/shot-market-en.webp" width="860" alt="The Market: the auction house by category, the biggest price changes, and Linen Cloth's price over the last days with the character who carries it" /><br />
  <sub><b>Market.</b> Your realm's whole auction house, from Auctionator, inside the app.</sub>
</p>

<p align="center">
  <img src="docs/img/shot-journal-en.webp" width="320" alt="The Journal panel: 23.6 km in a day, the rest of the day, and the path on the world map with the mobs killed and the deaths" /><br />
  <sub><b>Journal.</b> Every day you play, with your path on the world map.</sub>
</p>

You can try the real app with a sample character, its Market and its replay on the [website](https://leoocast.github.io/arky-wow/).

## What it does

- **Chat on top of the game.** <kbd>Alt</kbd>+<kbd>Q</kbd> opens and closes it, <kbd>Esc</kbd> hides it, <kbd>Ctrl</kbd>+<kbd>N</kbd> starts a new chat. Keep as many chats as you like and rename them. Over WoW in fullscreen, maximizing covers the taskbar too. <kbd>Ctrl</kbd>+<kbd>+</kbd> and <kbd>Ctrl</kbd>+<kbd>−</kbd> make it all bigger or smaller (never smaller than normal).
- **Knows your character.** Level, zone and coordinates, quests and their progress, professions, gear, bags, talents and reputations, through a small read-only addon. Items, quests, NPCs and places from your game are colored in answers like in WoW's chat. In WoW Forever, characters who share a first name each keep their own data (by surname).
- **WoW Forever and Retail.** Arky works with both, and the welcome asks which one you play right after the language. Picking the other one in Settings → Game and addon moves Arky to that game's folder. If you play both, the addon goes into both and your characters from each one show up together in the portrait menu, each with its own chats and Journal.
- **All your characters.** Click the portrait in the header to switch to another character: each one has its own chats. Arky follows the one you're playing, and when you look at another it tells you how old its data is. Portraits use the new race models, taken from your game's files. The header also shows the character's total time played at the top right (the game's /played), in days and hours.
- **Journal.** What you did each day: distance on foot, mounted, flying, swimming and as a ghost; the places you visited in order (marking the ones you'd never set foot in); flights, dungeons, where you slept, quests, mobs, deaths, gold, items and fish. Pick any day on the calendar, and ask Arky things like "what did I do on Tuesday?". With the [OpenMap](https://github.com/openmap-world/openmap) addon installed, "Where you went" also shows on the world map, with the path you took, the mobs you killed and where you died (and your PvP fights, if you use Spy). A mark shows where your character is now, and a button next to zoom centers the map on it, on the small map and the big one. Deaths say who or what killed you.
- **Replay your day.** On the Journal's big map, play the day back like a video: pause, jump from place to place (and to each death or return to the game), change the speed and let the camera follow you. Pick any stretch of the replay, from one new place or death to another, and save it as a GIF to share: *Make a GIF* is at the top of the big map, next to the X, and you can give the GIF a title that shows next to the date (the file is named after it). As it plays, each quest you turned in pops up on the map with its experience, along with what you mined, gathered, skinned or fished and every profession skill-up.
- **Quest log with answers.** See what's left on each quest and where to turn it in. Click a quest to attach it to the chat; right-click to ask in a new chat or copy the turn-in `/way`. Turn-in locations come from the QuestieDB addon, if you have it installed.
- **Bags and gear.** Your character sheet with average item level and stats, and your bags grouped by type with filters (equippable, worth selling at the auction house, or one type). Hover an item for its Wowhead tooltip.
- **Market.** With the Auctionator addon, your realm's whole auction house opens full size from the button at the bottom of the right bar. Browse by category, slot and level, star your favorites, and open any item to see its price now and over the last 7 or 21 days, what a vendor pays, what you keep after the cut and which of your characters can wear it. *What you carry* goes through the bags of all your characters and tells you what to auction and what to sell to a vendor.
- **Auction house prices everywhere.** Tooltips show what each item sells for at the auction house and at a vendor, a gold coin marks what's worth much more at the auction house, and the AI knows the prices when you ask what to sell.
- **Screenshots and images.** Capture the WoW window in one click, paste with <kbd>Ctrl</kbd>+<kbd>V</kbd> or drag an image in. Images from WoW sites (Wowhead, Warcraft Wiki, Blizzard…) in answers show right in the chat and open bigger with a click.
- **YouTube guides.** Videos from answers play right in the chat, or in a small floating player over the game while you keep playing. The player has its own controls (pause, seek and volume) and you move it by dragging the video.
- **Web search** for patches, new quests and items the AI doesn't know yet.
- **Memory across chats.** Say "remember that…" or "forget that…", or manage it in Settings → Memory. Each memory notes which character you were playing, so what's about one character only applies to that one.
- **Themes.** Modern (the default) and Classic, made after WoW's own menus, Game, with the real textures and fonts from your game, or the original dark blue. Pick one in Settings → Appearance, along with how Arky looks: the original, dressed in a theme, just a button, or hidden.
- **Floating button.** Arky floats over the game: one click opens the chat, and it lets you know when an answer arrived while the chat was hidden. Show it only over the game, always, or not at all (Settings → General). With Arky hidden (Settings → Appearance) there's no floating button either.
- **With or without AI.** Without an account, Arky still shows the Journal and the quests in tabs under your character, with the Market one click away. Connect ChatGPT or Groq whenever you want the chat (Settings → Your AI).
- **Updates from the app.** When a new version is out, *Install Beta …* shows at the top, next to *Connected*. One click and Arky downloads it, closes, updates and opens again, with your chats and settings where they were. In the portable version it takes you to the new zip. Your version is always shown next to *Connected*: click it to check for a new one right away. (From Beta 13.0 on: to get there from an older version, install Beta 13.0 by hand once.)
- **English and Spanish.** The interface follows your WoW client's language. The AI answers in whatever language you write in, and gives the game's names (zones, NPCs, items) in your WoW client's language.

## Requirements

- Windows 10 or 11.
- World of Warcraft: WoW Forever (the `_forever_` folder) or Retail (the `_retail_` folder).
- Optional, for the chat with AI (without it you still get the Journal, the quests and the Market):
  - a **ChatGPT** subscription (Go, Plus, Pro or Business), or
  - a free **Groq** account, or
  - an **OpenAI API key**.
- WoW set to **Windowed (Fullscreen)** so the chat can show on top of the game (Options → Graphics → Display Mode).
- Optional addons. Arky works without them, but each one adds something:
  - **QuestieDB** (comes with Questie): who each quest is turned in to and where.
  - **Auctionator**: auction house prices and the Market.
  - **Shortest Path Forever** or **TomTom**: the arrow when you paste a `/way`.
  - **[OpenMap](https://github.com/openmap-world/openmap)**: the world map in the Journal.
  - **Spy**: your PvP fights in the Journal.

  Settings → Game and addon shows which ones you have, with their version, and links to the ones you're missing.

## Install

1. Download `Arky-Setup-1.0.0-beta.14.1.exe` from [the latest release](https://github.com/Leoocast/arky-wow/releases/latest) and run it. It installs for your Windows user only (no admin rights needed) and opens Arky when it's done.

   **Or without installing:** download `Arky-1.0.0-beta.14.1-portable.zip`, unzip it wherever you like and open `Arky.exe`. It keeps everything in the `datos` folder next to it, so you can take it to another PC. To update, unzip the new zip over it: your data stays.

   > The installer isn't code-signed yet, so Windows SmartScreen may show "Windows protected your PC". Click **More info → Run anyway**.

2. The welcome screen walks you through five steps:
   1. **Welcome.** Meet Arky.
   2. **AI.** Click *Sign in with ChatGPT*: your browser opens, you sign in and allow Arky to use your plan. If you don't have ChatGPT, click *Use Groq* and paste a key from [console.groq.com](https://console.groq.com/keys). You can also use an OpenAI API key, or click *Continue without AI*: you get the Journal, the quests and the Market without an account, and you can turn the AI on later in Settings.
   3. **Game.** Arky finds your WoW folder (or you pick it) and installs the addon. If WoW is open, close it and open it again: a brand-new addon doesn't load with `/reload`.
   4. **Shortcut.** Press <kbd>Alt</kbd>+<kbd>Q</kbd> to see Arky hide and come back.
   5. **Ready.** Log in with your character and type `/arky sync` in the game chat. Once Arky sees your character, you're all set.

### Is the download safe?

Arky's releases aren't built on anyone's PC. [GitHub Actions](.github/workflows/build.yml) builds them from the tagged code in this repo: it runs the tests, builds the installer and the portable zip, and attaches them to the release with their SHA-256. Each release links to its build log, so you can see exactly which code and which steps produced it.

Each file also carries a signed build provenance attestation. To check that the file you downloaded is the one GitHub built, install the [GitHub CLI](https://cli.github.com/) and run this in the folder where you downloaded it:

```bash
gh attestation verify Arky-Setup-<version>.exe --repo Leoocast/arky-wow
```

If you'd rather not trust any binary, build it yourself: see [Development](#development).

## Using it

- <kbd>Alt</kbd>+<kbd>Q</kbd> opens and closes Arky from anywhere, even with the game in front. You can change the shortcut in Settings → General.
- Arky lives in the system tray, next to the clock. To quit completely, right-click the tray icon → **Quit**.
- It starts with Windows by default, quietly in the tray. Turn that off in Settings → General.
- Settings opens on a menu: Your AI, Memory, Game and addon, Appearance and General, each with a summary of how it's set up. <kbd>Esc</kbd> goes back to the menu.
- You can run the welcome again from Settings → General.

### In-game commands

| Command | What it does |
|---|---|
| `/arky sync` or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd> | Sends your data to Arky right away (reloads the UI). Doesn't work in combat. |
| `/arky status` | Shows what's being saved. |

The <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd> key binding is only set if it's free (it never replaces one of yours; if you had the old <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>, it moves to the new one). Change it in WoW's Key Bindings, Arky section.

When a new version of the app ships a newer addon, the addon updates itself: just `/reload`.

## Choosing the AI

| Option | Cost | Good to know |
|---|---|---|
| **ChatGPT** (default) | Included in your ChatGPT Go, Plus, Pro or Business plan | Uses OpenAI's official [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) for local apps, which is still in preview. Arky shares your ChatGPT usage limits; you can see its usage and set a cap at chatgpt.com → Settings → Usage. It can't see your ChatGPT conversations or memory. |
| **Groq** | Free plan with per-minute and daily limits, or a paid plan with the same key | Very fast. Create a key at [console.groq.com](https://console.groq.com/keys). |
| **OpenAI API key** | Billed separately at platform.openai.com | Settings → Your AI → Advanced. |

## Privacy and account safety

- **Safe for your WoW account.** Arky never touches the game client: it doesn't read its memory, send keystrokes or move your character. It's just a window on top of the game, like Discord's overlay.
- **The addon only reads.** It writes your character's data to WoW's own SavedVariables file (`WTF\Account\<account>\SavedVariables\ArkyAI.lua`) when you `/reload`, log out or quit, including the Journal of your last 120 days. It doesn't automate anything or connect to the internet.
- **The Journal map is read from your PC.** Arky reads OpenMap's map from your `Interface\AddOns\OpenMap` folder, and the minimap and city maps from the game's own data files, without changing anything. The coins in prices and the Game theme's textures and fonts come from those files too. None of that art ships with the installer: it's Blizzard's.
- **The Market reads Auctionator's own file.** Prices and their history come from `SavedVariables\Auctionator.lua`, read without changing it. Arky doesn't download prices from anywhere.
- **The AI only gets what each question needs.** Character, location, quests and professions always; bags, gear, talents or reputations only when you ask about them. You can turn game data off in Settings.
- **Your data stays on your PC.** Chats, memory, settings and images live in `%APPDATA%\Arky` (the portable version keeps them in its `datos` folder). Your ChatGPT session and API keys are stored encrypted with Windows DPAPI. *Sign out* in Settings revokes the ChatGPT session.
- **No telemetry.** Arky only talks to the AI provider you chose (OpenAI or Groq), to Wowhead and Blizzard's icon CDN for item icons and tooltips, to YouTube for videos, to the WoW sites whose images appear in an answer, and to GitHub to see if there's a new version of Arky (when it opens and every 6 hours).

## Troubleshooting

- **The chat doesn't show over the game.** Set WoW to *Windowed (Fullscreen)*. In exclusive fullscreen, Windows doesn't let other windows draw on top.
- **Arky doesn't see my character.** Check that *Arky* is enabled in the AddOns list at character select, then type `/arky sync`. Right after installing the addon for the first time, restart WoW.
- **Some quests are missing.** Expand the collapsed categories in your quest log so the addon can read them.
- **The Journal has no map.** Install the [OpenMap](https://github.com/openmap-world/openmap) addon.
- **The Journal map has no path on Zephras Isle.** The addon can only save it in zones that are on the world map, and the Skyborne isle is a separate continent.
- **<kbd>Alt</kbd>+<kbd>Q</kbd> does nothing.** Another app may be using it. Pick a different shortcut in Settings → General.

## Development

Arky is an [Electron](https://www.electronjs.org/) app with a React interface, plus a Lua addon for WoW.

```bash
cd app
npm install
npm run dev
```

You need Node.js 22 or newer. If npm asks you to approve install scripts, approve `koffi` and `electron-winstaller`.

| Command (in `app/`) | What it does |
|---|---|
| `npm run dev` | Interface with hot reload, plus Electron |
| `npm start` | Builds the interface and opens the app |
| `npm test` | Tests sign-in, the AI clients, the addon (on a simulated WoW API with [fengari](https://github.com/fengari-lua/fengari)), your characters, the Market, the Journal map and its replay, memory, links and translations |
| `npm run typecheck` | Checks TypeScript types |
| `npm run dist` | Builds the installer in `app/release/` |
| `npm run dist:zip` | Builds the portable zip in `app/release/` |

Every push to `master` and every pull request runs the tests and both builds on [GitHub Actions](.github/workflows/build.yml). A `v<version>` tag also builds the release: it attests each file and uploads them to a draft release.

### Project layout

```
addon/ArkyAI/        The WoW addon (Lua). Saves your character's data to SavedVariables.
app/electron/        Main process: overlay window, global shortcut, tray, settings, AI calls.
  main.cjs           Window, shortcut, tray and app lifecycle.
  chatgpt-auth.cjs   Sign in with ChatGPT (OAuth + PKCE), refresh and sign-out.
  openai.cjs         AI requests: ChatGPT plan, Groq or an OpenAI API key.
  prompt.cjs         System prompt and character context.
  wow-context.cjs    Finds and watches the addon's data file and turns it into text for the AI.
  lua-sv.cjs         SavedVariables reader (data only, never runs code).
  item-icons.cjs     Item icons and tooltips from Wowhead, cached on disk.
  auction.cjs        Auction house prices from Auctionator.
  market.cjs         The Market: the whole auction house, read from Auctionator's file.
  characters.cjs     Your characters, to switch between them.
  openmap.cjs        The Journal's world map: OpenMap's tiles, served with arkymap://.
  casc.cjs           Reads the minimap and city maps from the game's local data files.
app/src/             React interface. Welcome.tsx is the first-run welcome, Huellas.tsx the Journal, Market.tsx the Market.
app/src/skins/       The Modern and Classic themes.
app/i18n/            Interface text in English and Spanish.
app/scripts/         Tests.
docs/                The website, published with GitHub Pages.
```

**Adding a language:** copy `app/i18n/en.json`, translate it and register it in `app/src/i18n.tsx` and `app/electron/i18n.cjs`. `npm test` checks that it has the same keys and `{…}` placeholders as English.

## Website

The website lives in [`docs/`](docs): `index.html` in English and `es/index.html` in Spanish. It's published with GitHub Pages from the `docs` folder of the `master` branch.

## License

[MIT](LICENSE) © Leoocast

Arky is a fan project. It isn't affiliated with or endorsed by Blizzard Entertainment or OpenAI. World of Warcraft is a trademark of Blizzard Entertainment, Inc.
