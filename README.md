# NuttyL Raptors Configurator

A web page that turns your NuttyL Raptors settings and waves into lobby
commands: pick options, copy the commands, paste them into the chat of a
Beyond All Reason lobby you host.

Live at <https://lu5ck.github.io/NuttyL-Raptors/> once GitHub Pages serves
this branch.

## Publishing

In the repository's **Settings → Pages**, under **Build and deployment**,
set **Source** to **Deploy from a branch**, then pick the `page` branch and
the `/ (root)` folder. There is no build step: the files here are the site.

## How it works

- The page fetches the Lua tweaks from the `main` branch at run time, so Lua
  changes on `main` show up within about five minutes (GitHub's cache).
  Add `?ref=<branch>` to the address to try another branch.
- Selected options become `!bset tweakdefsN` / `!bset tweakunitsN` commands:
  files are filled in (`TPL_` placeholders), sorted by load order, minified
  and packed into as few slots as fit, each under 16,000 characters.
- Copying stays within the lobby's flood limit. Teiserver disconnects players
  who send more than 200 messages in a burst (one more every 0.3 s), counting
  each line separately and long lines once per network packet. The page
  simulates, worst case, how the lobby client sends the paste (Chobby spreads
  pastes over 20,000 bytes into batches every 4 s) and how Teiserver counts it.
  When one paste is safe, which it is for every current setup, there is one
  copy button; otherwise the commands come in parts, each unlocking only when
  it is safe to send. The limits are the `FLOOD_*`, `PACKET_BYTES` and
  `CHOBBY_*` values in `js/config.js`.
- Settings are remembered in the browser.

| File              | Holds                                                    |
| ----------------- | -------------------------------------------------------- |
| `js/config.js`    | Every option, wave, preset, lobby command and load order |
| `js/generator.js` | Builds the commands and packs the Lua into slots         |
| `js/minify.js`    | Strips comments and spaces from Lua                      |
| `js/encode.js`    | Base64URL encoding                                       |
| `js/schedule.js`  | Wave anger windows for the timeline                      |
| `js/presets.js`   | Preset matching, checks, and the export file format      |
| `js/share.js`     | The share link format                                    |
| `js/app.js`       | The configurator page itself                             |
| `js/widgets.js`   | The widgets page: its list and the patch tool            |
| `js/patch.js`     | Applies a unified diff (`.patch` file) to a text file    |
| `js/theme.js`     | The Auto / Light / Dark switch                           |
| `js/dom.js`       | The small element helper both pages use                  |

## Widgets page

`widgets.html` lists useful widgets and links each one to its author's
repository; the page never hosts or downloads a widget. To add one, add an
entry to `WIDGETS` in `js/widgets.js` with its repository, folder and file.

Widgets whose authors don't allow redistribution go in `PATCHED_WIDGETS`
instead. The player downloads the original from its author and chooses it on
the page, which checks it is the right widget, fetches the patch from
`patchRepo` (a `git diff` style `.patch` file) and applies it in the browser.
The player then saves the result. If a patch no longer fits the author's
current file, the page says so; update the patch in its repository.

## Presets

- A preset covers every setting except the map and the lobby name tag. The
  built-in presets in `js/config.js` list only what differs from the defaults.
- **Custom** is highlighted whenever the settings match no preset. Clicking it
  brings back your own settings from before you picked a preset.
- **Save as preset** stores the current settings in the browser's local
  storage (`js/presets.js`), on that browser only. Each preset can be exported,
  or all at once with **Export all**, as a JSON file; **Import** adds presets
  from such a file, checking every value.

## Share links

**Copy link** (on each of your presets, and for the current settings) copies
an address like `…/NuttyL-Raptors/#p=AR4AggCCAGQAZACWAQAAAKUUAUJpZyBOdWtl`.
Opening it shows the shared preset with **Use it**, **Save and use** and
**Dismiss**; nothing changes until you choose. The preset is packed into
about 20 bytes (`js/share.js`), so links are around 80 characters, and the
part after `#` never reaches the server.

Saved presets, imported files and share links all go through the same checks
(`checkConfiguration` in `js/presets.js`): numbers outside a limit move to
the nearest limit, old names are carried over through the rename tables, and
anything that had to change is listed for the user.

When changing settings:

- **Renaming a setting, wave or choice:** add the old name to
  `RENAMED_SETTINGS`, `RENAMED_WAVES` or `RENAMED_CHOICES` in
  `js/presets.js`. Never remove entries.
- **Adding a setting or a wave:** old links keep working (the new setting
  gets its default), but links can't carry it until there is a new link
  version in `js/share.js` with its own frozen tables. Keep reading every
  older version as it is. The share-link tests pin links of each version and
  fail when a new setting has no link version. Version 2 added Cortex and
  Legion commander XP sharing, version 3 the Apex v2 tentacles wave.
- **A wave for raptors the game spawned anyway** (like the Apex v2
  tentacles): add it to `WAVES_ON_BEFORE` in `js/presets.js`, so share
  links, export files and browser storage from before it get it switched on.

## Common changes

All of these are edits to `js/config.js`:

- **A new wave**: after adding `lua/waves/<id>.lua` to `main`, add an entry
  to `WAVES` with the same `id`, a name, a description and its anger windows.
  Waves not in the list don't appear on the page.
- **A preset**: add an entry to `PRESETS`. A preset sets only the values it
  lists.
- **Default selection**: `DEFAULT_CONFIGURATION`. The Mini Bosses quick pick
  in Extra Waves is `MINI_BOSSES_WAVES`.

## Previewing locally

The page uses JavaScript modules, which browsers won't load from a `file://`
address. Serve the folder instead:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## License

Apache-2.0, like the
[NuttyB CE Configurator](https://github.com/nuttyb-community/nuttyb) it is
adapted from; see `LICENSE` and `NOTICE`. The Lua it loads from the main branch
is MIT.
