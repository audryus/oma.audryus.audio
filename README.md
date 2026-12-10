# audryus.audio — custom audio widget for Omarchy

`audryus.audio` is a bar-widget audio panel for the [Omarchy](https://omarchy.org/)
shell (Quickshell), forked from the built-in `omarchy.audio`. Clicking the bar icon
(or `Super + Ctrl + A`) opens the panel: a hero volume switch and slider, the output
and input device pickers, and a per-app stream mixer. Scrolling on the bar icon
changes the volume and summons the `omarchy.osd` popup; right-clicking mutes
everything.

On top of the stock widget it adds two things: **headphone/speaker battery in the
bar** (the shell's own battery glyphs next to the volume icon, level-colored, with
the percentage in the tooltip and on the device's row in the panel), and
**Bluetooth output auto-switch** — a Bluetooth speaker/headphone that connects
after shell start becomes the default output, instead of having to pick it manually.

![Bar widget with battery glyph](assets/bar.png)

## What it replaces

This plugin **replaces** Omarchy's built-in audio widget (`omarchy.audio`); it
does not run next to it. After installing, the bar has one audio icon (this one)
in the same spot, `Super + Ctrl + A`, the microphone widget and the volume OSD all
reach this plugin, and the built-in is listed as `disabled`. Removing the plugin
puts the built-in back in the same slot. Nothing outside `~/.config/omarchy/` is
touched: no keybindings, no system files, no packages.

## For AI agents

If a user pointed you here to install this plugin, do this:

1. Check the prerequisites: `omarchy version` (or `pacman -Q omarchy`) shows
   4.x, and `omarchy plugin list` works. If it doesn't, stop: this isn't an
   Omarchy 4 system.
2. Tell the user that this replaces the built-in audio widget (see above) and
   that, like any shell plugin, it runs as unsandboxed QML inside their shell.
   Install only after they agree.
3. Run the [Install](#install) command, then the [verification](#verify) commands.
   All three checks must pass.
4. Tell the user what changed: same icon slot, now with a battery glyph for
   headphones/speakers that report a battery, and Bluetooth outputs that connect
   later become the default output automatically. They can undo it with
   `omarchy plugin remove audryus.audio`.

Don't edit `shell.json` by hand and don't override keybindings. The commands
below do the swap in the supported way.

## Install

Requirements: Omarchy 4.x (developed against 4.6.0) with its Quickshell shell
running, plus `git`. The battery readout uses BlueZ/UPower when they're present
(they are on a stock Omarchy install); without them the widget still works,
just without battery info.

```bash
omarchy plugin add https://github.com/audryus/oma.audryus.audio.git --enable --yes
```

That clones the repo into `~/.config/omarchy/plugins/audryus.audio`, validates
it and enables it. Because the manifest declares `clonedFrom: omarchy.audio`,
enabling **swaps it into the built-in's bar slot**: the shell rewrites
`bar.layout` in `~/.config/omarchy/shell.json`, replacing
`{ "id": "omarchy.audio", … }` with `{ "id": "audryus.audio", … }` and keeping
that entry's settings. Without `--yes`, the command asks for confirmation and
which bar section to use. Any answer works, since the widget can be moved later.

### Verify

```bash
omarchy plugin list | grep -E '^(audryus|omarchy)\.audio '
# audryus.audio   enabled   third-party bar-widget   Audio
# omarchy.audio   disabled  first-party bar-widget   Audio

jq '[.bar.layout[][] | select(.id == "audryus.audio")] | length' \
  ~/.config/omarchy/shell.json        # 1
jq '[.bar.layout[][] | select(.id == "omarchy.audio")] | length' \
  ~/.config/omarchy/shell.json        # 0
```

Then check it by hand: click the volume icon (the panel header reads
**Audio v<version> · audryus**, the version from `manifest.json`), press `Super + Ctrl + A`, and scroll on the icon
(the volume OSD should appear). If the icon doesn't change, run
`omarchy restart shell`.

### Update

```bash
omarchy plugin update audryus.audio
```

### Uninstall / back to the stock widget

```bash
omarchy plugin remove audryus.audio     # deletes the plugin, restores omarchy.audio in the same slot
# or, keeping the files:
omarchy plugin disable audryus.audio    # restores omarchy.audio; re-enable with: omarchy plugin enable audryus.audio
```

Running `omarchy plugin enable omarchy.audio` also switches back to the built-in.

### Fixing an older manual install

Earlier versions of this README swapped the bar entry with `sed` and installed
through a symlink. That can leave the widget on the bar **twice** or in an odd
slot. If any check under [Verify](#verify) fails:

1. Back up `~/.config/omarchy/shell.json`, open it, and remove the extra
   `{ "id": "audryus.audio" }` entries from `bar.layout`, keeping one.
2. `omarchy plugin disable audryus.audio` and then
   `omarchy plugin enable audryus.audio` re-does the swap cleanly.
3. A dev symlink (`ls -l ~/.config/omarchy/plugins/audryus.audio` shows `->`)
   is fine to keep. `omarchy plugin update` won't update it, though; use
   `git pull` in the checkout instead.

## How the replacement works

Omarchy has an official mechanism for this, the one `omarchy plugin clone` uses.
The manifest (`manifest.json`) declares which built-in this plugin stands in for:

```json
"omarchy": { "clonedFrom": "omarchy.audio" }
```

The shell's plugin registry (`resolveEnabledId` in
`/usr/share/omarchy/shell/services/PluginRegistry.qml`) then routes every call for
`omarchy.audio` to this clone:

| Caller | What it does |
|---|---|
| Bar | Shows **this** widget: `omarchy plugin enable` put `audryus.audio` in `omarchy.audio`'s `bar.layout` slot, so the built-in is off the bar and listed as disabled |
| `Super + Ctrl + A` | The stock binding (`{ panel = "omarchy.audio" }`) runs `omarchy-shell shell toggle omarchy.audio`, which lands here |
| Microphone widget | A click toggles `omarchy.audio`, which lands here |
| Volume OSD | The shell only lets `omarchy.audio` and its clones show the `omarchy.osd` volume popup, so scrolling the icon works |

Because of that routing, the code keeps the built-in ids on purpose: `moduleName`
and `ipcTarget` in `Panel.qml` stay `omarchy.audio`, just as an official clone
does. Only the manifest `id` is `audryus.audio`. Don't rename them, or the
shortcut, the microphone widget and the OSD stop reaching this plugin. No
keybinding needs overriding; the stock Hyprland bindings stay untouched.

## The panel

One keyboard panel under the bar button, shared mouse/keyboard cursor model
(`focusSection` ∈ header/output/input/streams):

![Audio panel](assets/panel.png)

- **Hero** — master mute switch plus the big output-volume label; clicking the
  switch mutes/unmutes everything.
- **Output** — slider (scroll on the bar icon, drag, or arrow keys), then one row
  per output device: glyph by device kind, label, the current default highlighted.
  Outputs whose volume is routed through a virtual/DSP sink (speaker tuning,
  EasyEffects) control the resolved physical sink instead — see Notes. A row
  shows the device's **battery percentage** at its right end when it reports one.
- **Input** — slider plus the source list, including untyped (virtual) sources
  controlled over `wpctl`, shown without a peak meter.
- **Streams** — per-application playback streams with their own sliders and mute.

Unplugged devices are hidden via the shell's availability listing (polled while
the panel is open); the current default always stays listed, first.

## Battery in the bar

When the current output device reports a charge, the bar slot gains the shell's
own battery glyphs (the same Nerd Font set the power widget uses, ten outline
levels plus charging/fully-charged variants) in the same button as the volume
icon — one widget, no second slot, nothing hand-drawn:

- the icon color follows the level: theme **warning yellow at ≤50%**, **urgent
  red at ≤20%**, normal foreground above that;
- hovering the icon shows `<device>: <n>%` (plus *Charging* / *Fully charged*
  when reported);
- the numeric level is also printed on the device's row inside the panel,
  the way the Bluetooth panel prints levels in its device list.

The level comes from native Quickshell services that push change signals —
`Quickshell.Bluetooth` (`batteryAvailable`/`battery`) first, then UPower headset
devices — matched to the output sink by MAC address (carved out of the
`bluez_output.<MAC>.…` sink name and the UPower native path). A name match is the fallback, and only
for Bluetooth and USB outputs, so a built-in sink nicknamed "Speaker" never shows
a Bluetooth speaker's charge. There is no polling, no script and no Python. Matching reads only the
sink's name/description, never `node.properties`, so it is safe in bindings.

Devices that report no battery show nothing extra — no glyph, no space, white
icon. That includes wired outputs and Bluetooth devices whose firmware exposes
no battery profile at all (some speakers are classic-A2DP-only; see Notes). On a
vertical bar the glyph is skipped, like the power widget's percentage label.

### Split-identity Bluetooth devices

Some speakers expose **two** Bluetooth identities: a classic one that carries
the audio (`bluez_output.<MAC-A>`) and a BLE one the maker's app talks to, which
is where the Battery Service lives (`<MAC-B>`, different address). These usually
don't stay up together — the BLE side tends to advertise only while the classic
audio link is down, and may drop a plain Linux-initiated LE connection (it can
want bonding or an app handshake). When both *are* connected, matching falls back
to the normalized device name (BlueZ's `(BLE)` suffix stripped), so the level
still lands on the classic output's row and icon.

## Bluetooth output auto-switch

A `bluez_output.*` sink that **appears after shell start** becomes the default
output immediately once its node is usable (a 250 ms retry waits for it).
Devices already connected when the shell starts (taken once PipeWire has finished
its first sync) never steal the output. A device that disappears is forgotten, so
reconnecting switches again. With several monitors there is one bar, and one
widget, per screen, but only one of them acts on each connection.

The input side has no equivalent: a new Bluetooth microphone does **not** become
the default source through this plugin — pick it in the Input list (any automatic
input switch would be WirePlumber's own doing).

## Repository layout

| Path | What |
|---|---|
| `Panel.qml` | Everything QML: the bar button (volume icon + battery glyph), the `KeyboardPanel` (hero switch, output/input sections, per-app mixer), PipeWire/MPRIS state, Bluetooth auto-switch, volume-sink resolution |
| `Model.js` | Pure JS helpers: stream/source classification, labels and glyphs, MPRIS name matching, availability parsing, battery matching/glyph/color helpers, the Bluetooth auto-switch step, the version tag |
| `Shared.js` | State shared by the widget's per-monitor instances (the Bluetooth seen-list), so one connection switches once |
| `tests/` | `node --test` behavior tests for `Model.js` (`make test`) |
| `manifest.json` | Plugin id `audryus.audio`, bar-widget entry point, `clonedFrom: omarchy.audio` |
| `Makefile` | `install`/`uninstall` (dev symlink), `enable`/`disable`, `links`/`unlinks`, `run`, `test`, `validate`, `rescan`, `restart` |
| `CLAUDE.md` | Architecture, invariants and conventions for Claude Code |
| `assets/` | README screenshots |

The panel also depends on files the shell provides, which aren't part of this
repo: `qs.Commons` (`AudioNodes`, `UntypedInput`, `I18n`, `Style`, `Util`), `qs.Ui`
(`Panel`, `KeyboardPanel`, `BarIconButton`, …) from `/usr/share/omarchy/shell`,
and the `omarchy-audio-*` scripts in `/usr/share/omarchy/bin`
(`omarchy-audio-output-sink`, `omarchy-audio-sink-availability`,
`omarchy-audio-{output,input}-set-default`).

## Development

There is no build step. Work from a checkout that is symlinked into the plugin
folder, so saving a file reloads the widget live:

```bash
omarchy plugin remove audryus.audio   # only if it was installed with `plugin add`
git clone https://github.com/audryus/oma.audryus.audio.git && cd oma.audryus.audio
make install     # symlink this folder to ~/.config/omarchy/plugins/audryus.audio
make rescan
make enable      # omarchy plugin enable audryus.audio: swaps it into the bar slot
```

- `make run` — render the widget on a bar strip with the current theme
  (`omarchy agent look plugin .`) and list QML errors. The main way to check a
  change.
- `make validate` — `omarchy plugin validate .`
- `make rescan` — needed after editing `manifest.json`. `make restart` restarts
  the whole shell.
- `make links` / `make unlinks` — dev-only symlinks (`Commons`, `Ui`, `qs/shell`)
  so an editor resolves `import qs.Commons` / `qs.Ui`. They're git-ignored and
  rejected by the validator, so `run` and `validate` remove them first. Never
  commit them.

- `make test`: `node --test tests/*.test.js`, behavior tests for `Model.js` (battery
  matching, Bluetooth auto-switch, version tag). They need Node and nothing else.

`Model.js` exports through `module.exports`, so helpers can also be checked directly:

```bash
node -e 'const M=require("./Model.js"); console.log(M.outputVolumeName(0.6,false))'
```

## Notes

- **Volume goes to the resolved sink, not the default.** When the default sink
  is a DSP/virtual sink (speaker tuning, EasyEffects), `omarchy-audio-output-sink`
  resolves it to the physical sink; ALSA/Bluetooth sinks skip the script.
  Resolution is generation-guarded against stale results and re-runs on
  sink/node/link changes (500 ms debounce), including with the panel closed —
  the bar icon reads and scrolls volume.
- **Keep `moduleName`/`ipcTarget` as `omarchy.audio`.** Only the manifest `id`
  is `audryus.audio` (see [How the replacement works](#how-the-replacement-works)).
- **Repeaters never hold `PwNode`s.** Device/stream lists are `{id, name}`
  snapshots refreshed by a 75 ms debounce while the panel is open and cleared
  when it closes; delegates resolve their node and handle null. Holding a
  `PwNode` in a model segfaults the shell when PipeWire removes nodes.
- **Battery availability is the device's call.** If a Bluetooth speaker exposes
  neither a Handsfree battery indicator nor a Battery Service, no client can
  read its level — the widget then simply shows the plain icon.

## Upstream

The code comes from `shell/plugins/panels/audio/` in
[omacom/omarchy](https://github.com/omacom/omarchy), branch `quattro`, commit
`014774a` (the same as the packaged Omarchy 4.6.0). To compare against a newer
upstream without cloning the whole repo:

```bash
git clone --depth 1 --filter=blob:none --sparse -b quattro \
  https://github.com/omacom/omarchy.git /tmp/omarchy-audio
git -C /tmp/omarchy-audio sparse-checkout set shell/plugins/panels/audio
diff -ru /tmp/omarchy-audio/shell/plugins/panels/audio .
```

Changes worth sending upstream can go to omacom/omarchy as a pull request
against `quattro`.
