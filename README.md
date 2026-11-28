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
- The copy is split into parts of at most 20,000 characters (`MAX_PASTE_SIZE`),
  without cutting a command. That is the most the BAR lobby chat sends in one
  go: Chobby batches bigger pastes, and Teiserver disconnects players who send
  too much at once ("Flood protection").
- Settings are remembered in the browser.

| File               | Holds                                                    |
| ------------------ | -------------------------------------------------------- |
| `js/config.js`     | Every option, wave, preset, lobby command and load order |
| `js/generator.js`  | Builds the commands and packs the Lua into slots         |
| `js/minify.js`     | Strips comments and spaces from Lua                      |
| `js/encode.js`     | Base64URL encoding                                       |
| `js/schedule.js`   | Wave anger windows for the timeline                      |
| `js/app.js`        | The page itself                                          |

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

AGPL-3.0, like the rest of NuttyL Raptors. Command generation is adapted
from the [NuttyB CE Configurator](https://github.com/nuttyb-community/nuttyb)
under the Apache License 2.0; see `NOTICE`.
