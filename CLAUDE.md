# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`audryus.audio` is an Omarchy 4.x shell (Quickshell/QML) bar-widget plugin, forked from the built-in `omarchy.audio` (upstream: `shell/plugins/panels/audio/` in omacom/omarchy, branch `quattro`, commit `014774a`). It **replaces** the built-in rather than running alongside it, via `"omarchy": { "clonedFrom": "omarchy.audio" }` in `manifest.json`. See README.md for install/revert steps and the upstream diff recipe.

## Commands

There is no build step. The plugin is symlinked into `~/.config/omarchy/plugins/audryus.audio` (`make install`), and saving a file reloads the widget live.

- `make run`: render the widget on a bar strip with the current theme (`omarchy agent look plugin .`) and list QML errors. This is the main way to check a change.
- `make validate`: `omarchy plugin validate .`
- `make rescan`: needed after editing `manifest.json`. `make restart` restarts the whole shell.
- `make enable` / `make disable`: `omarchy plugin enable|disable audryus.audio`. Enable swaps the clone into `omarchy.audio`'s bar slot; disable restores the built-in. For users, the supported install is `omarchy plugin add <repo-url> --enable`. Never tell anyone to `sed` `shell.json`.
- `make links` / `make unlinks`: dev-only symlinks (`Commons`, `Ui`, `qs/shell`) so an editor resolves `import qs.Commons` / `qs.Ui`. They're git-ignored and rejected by the validator, so `run` and `validate` remove them first. Never commit them.

`make test` runs `node --test tests/*.test.js` against `Model.js`. Test behavior a user would notice (wrong battery, a switch that should or shouldn't happen), not styling or structure. `Model.js` exports through `module.exports`, so you can also check helpers directly, e.g. `node -e 'const M=require("./Model.js"); console.log(M.outputVolumeName(0.6,false))'`.

## Architecture

- `Panel.qml`: everything else. The root `Panel` holds the PipeWire/MPRIS state, a `BarIconButton` (click toggles, right-click mutes everything, wheel changes volume and summons the `omarchy.osd` popup), and a `KeyboardPanel` with the hero master switch, output slider plus sink list, input slider plus source list, and per-app stream mixer.
- `Model.js`: pure JS helpers (stream/source classification, labels, glyphs, MPRIS-to-stream name matching, availability parsing). Panel.qml has thin wrapper functions that forward to it. Put new logic here when it doesn't need QML. Helpers take an optional `tr` (pass `Commons.I18n.t`) and fall back to English.
- External dependencies that are not in this repo: `qs.Commons` (`AudioNodes`, `UntypedInput`, `I18n`, `Style`, `Util`), `qs.Ui` (`Panel`, `KeyboardPanel`, `BarIconButton`, …) from `/usr/share/omarchy/shell`, and the `omarchy-audio-*` scripts in `/usr/share/omarchy/bin` (`omarchy-audio-output-sink`, `omarchy-audio-sink-availability [sources]`, `omarchy-audio-{output,input}-set-default`). Read them there when behavior depends on them.

## Invariants (don't break these)

- **Keep `moduleName` and `ipcTarget` as `"omarchy.audio"`** in `Panel.qml`. Only the manifest `id` is `audryus.audio`. The shell's `PluginRegistry.resolveEnabledId` routes `omarchy.audio` calls (the `Super+Ctrl+A` binding, the microphone widget's click, OSD permission) to the clone. Renaming them breaks that routing.
- **Repeaters get primitive rows, never `PwNode`s.** `displayAudioSinks/Sources/Streams` are `{id, name}` snapshots (`Model.rowSnapshot`), refreshed by a 75 ms debounce timer only while the panel is open, and cleared when it closes. Each delegate resolves its node through `nodeFor(row)` and must handle null. Holding a PwNode in a model segfaults the shell when PipeWire removes nodes.
- **Don't read `node.properties` in the classification bindings** (`candidate*`, `isPlaybackStream`). Properties are invalid until the node is bound, and reading them while capture streams appear destabilizes Quickshell's PipeWire service. `Model.nodeProps` guards on `node.ready`.
- **Output volume goes to `volumeSink`, not `sink`.** When the default sink is a DSP/virtual sink (speaker tuning, EasyEffects), `omarchy-audio-output-sink` resolves it to the physical sink. ALSA/Bluetooth sinks skip the script. Resolution uses a generation counter so a stale script result can't overwrite a newer one, and it is re-run on sink, node, link-group and easyeffectsrc changes (500 ms debounce). It runs even with the panel closed, because the bar icon reads and scrolls volume.
- **Untyped (virtual) sources** have no `PwNode.audio`. They're detected through the source-availability listing (`Model.isUntypedSource`), controlled through `UntypedInput` (wpctl), and get no peak meter.
- Unplugged devices are hidden through availability polled every 5 s while open (`Model.availableDevices`). The current default always stays listed, first. The last non-empty device lists are cached to avoid flicker.
- **Bluetooth auto-switch**: a `bluez_output.*` sink node that appears after shell start becomes the default output immediately (`Panel.qml` `watchBluetoothConnections` + a 250 ms retry timer waiting for `node.ready && node.audio`, then `setDefaultSink`). The baseline (devices already connected) is taken only once `Pipewire.ready` is true. `Pipewire.nodes` is empty at `Component.onCompleted` on a cold start, so seeding there made every connected device look new. The seen-list lives in `Shared.js` (`.pragma library`, one copy per engine) because the bar, and so this widget, is built once per monitor; per-instance lists made every bar switch. The diff step is `Model.bluetoothSinkStep`; detection is `Model.isBluetoothSinkNode`.
- **Battery name matching is a fallback only for Bluetooth/USB sinks** (`Model.sinkMayHaveBattery`). The MAC match comes first. Built-in sinks can be nicknamed "Speaker"/"Headphones" and would otherwise pick up any BT device's charge.
- The panel header's `v<version> · <author>` tag is read from `manifest.json` at runtime (`FileView` + `Model.versionTagFromManifest`). Bump the version only in the manifest.
- In `outputIcon`, muted wins over the device glyphs (headphones/Bluetooth), so a muted output always looks muted.
- Keyboard and mouse share one cursor model (`focusSection` ∈ header/output/input/streams, `selectedIndex` -1 = the slider row). Highlights derive from the cursor, not from `containsMouse`.
