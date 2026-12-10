# oma.audryus.audio: custom audio widget for Omarchy

`audryus.audio` is a fork of Omarchy's built-in audio bar widget (`omarchy.audio`) for the [Omarchy](https://omarchy.org/) shell (Quickshell). It has the same volume icon in the bar, and its panel holds the master slider, the output and input device pickers, and a per-app mixer. The point of the fork is to change both the widget and the panel freely.

Unlike [omastart](../omastart), which runs **alongside** the stock menu, this plugin **replaces** the built-in completely. Everything that asks for `omarchy.audio` reaches this plugin instead: the bar click, the `Super + Ctrl + A` shortcut, the microphone widget's click and scripts.

## How the replacement works

Omarchy has an official mechanism for this, the one `omarchy plugin clone` uses. The manifest declares which built-in it stands in for:

```json
"omarchy": { "clonedFrom": "omarchy.audio" }
```

The shell's plugin registry (`resolveEnabledId` in `/usr/share/omarchy/shell/services/PluginRegistry.qml`) then sends every call for `omarchy.audio` to the enabled clone, `audryus.audio`. That covers:

| Caller | What it does |
|---|---|
| Bar | Shows **this** widget, because `shell.json` lists `audryus.audio` instead of `omarchy.audio` |
| `Super + Ctrl + A` | The stock binding (`{ panel = "omarchy.audio" }`) runs `omarchy-shell shell toggle omarchy.audio`, which goes to this plugin |
| Microphone widget | A click toggles `omarchy.audio`, which goes to this plugin |
| Volume OSD | The shell only lets `omarchy.audio` and its clones show the on-screen volume popup (`omarchy.osd`). With `clonedFrom`, this plugin is allowed to show it when the volume changes from the widget or panel |

Because of that routing, the code keeps the built-in ids on purpose: `moduleName` and `ipcTarget` in `Panel.qml` stay `omarchy.audio`, just as an official clone does. Only the manifest `id` is `audryus.audio`. Don't rename them, or the shortcut and OSD stop reaching this plugin.

There's no need to override any keybinding. The stock Hyprland bindings stay untouched.

## Install (development)

Requirements: Omarchy 4.x with its Quickshell shell running.

### 1. Link the plugin into the shell

```bash
make install    # ln -sfn $PWD ~/.config/omarchy/plugins/audryus.audio
make rescan
```

Saving any file in the project then reloads the widget live.

### 2. Swap the bar entry

Replace the built-in in the bar layout. There is no `omarchy bar` command that swaps one widget for another, so edit `shell.json` directly:

```bash
cp ~/.config/omarchy/shell.json ~/.config/omarchy/shell.json.bak-audio
sed -i 's/"id": "omarchy.audio"/"id": "audryus.audio"/' ~/.config/omarchy/shell.json
make rescan
```

Removing the built-in from the bar also takes it out of the loaded plugins, so only one audio widget runs.

### 3. Verify

```bash
omarchy plugin list | grep audio
# audryus.audio   enabled   third-party bar-widget   Audio
# omarchy.audio   disabled  first-party bar-widget   Audio
```

Then click the volume icon, press `Super + Ctrl + A`, and scroll on the icon (the OSD should appear).

### Reverting to the stock widget

```bash
sed -i 's/"id": "audryus.audio"/"id": "omarchy.audio"/' ~/.config/omarchy/shell.json
make uninstall
make rescan     # or: make restart
```

## Makefile

| Target | What |
|---|---|
| `install` / `uninstall` | Create or remove the `~/.config/omarchy/plugins/audryus.audio` symlink |
| `links` / `unlinks` | Dev-only `Commons`, `Ui` and `qs/shell` symlinks, so the editor resolves `import qs.Commons` / `qs.Ui`. They're git-ignored, and the validator rejects them, so `validate` and `run` remove them first |
| `run` | `omarchy agent look plugin .`: renders the widget on a strip of bar with the current theme and lists QML errors |
| `validate` | `omarchy plugin validate .` |
| `rescan` | `omarchy-shell shell rescanPlugins`: picks up manifest changes |
| `restart` | `omarchy restart shell` |

## Repository layout

| Path | What |
|---|---|
| `manifest.json` | Plugin id `audryus.audio`, bar-widget entry point, `clonedFrom: omarchy.audio` |
| `Panel.qml` | Bar widget (volume icon) and its `KeyboardPanel`: master slider, outputs, inputs, per-app mixer |
| `Model.js` | Pure helpers: stream filtering, icon and volume naming |
| `Makefile` | Dev helpers (see above) |

The panel also depends on files the shell provides, which aren't part of this repo: `qs.Commons` (including `AudioNodes.qml` and `AudioNodesModel.js`), `qs.Ui`, and the `omarchy-audio-*` scripts in `/usr/share/omarchy/bin`.

## Upstream

The code comes from `shell/plugins/panels/audio/` in [omacom/omarchy](https://github.com/omacom/omarchy), branch `quattro`, commit `014774a` (the same as the packaged Omarchy 4.6.0). To compare against a newer upstream without cloning the whole repo:

```bash
git clone --depth 1 --filter=blob:none --sparse -b quattro \
  https://github.com/omacom/omarchy.git /tmp/omarchy-audio
git -C /tmp/omarchy-audio sparse-checkout set shell/plugins/panels/audio
diff -ru /tmp/omarchy-audio/shell/plugins/panels/audio .
```

Changes worth sending upstream can go to omacom/omarchy as a pull request against `quattro`.
