function isPlaybackStream(node) {
  if (!node || !node.isStream) return false
  if (node.isSink === true) return true

  var mediaClass = String(node.type || "")
  return mediaClass.indexOf("Stream/Output/Audio") !== -1
    || mediaClass.indexOf("AudioOutStream") !== -1
    || mediaClass.indexOf("Output") !== -1
}

function isAudioSource(node) {
  if (!node) return false
  if (node.audio) return true

  var mediaClass = String(node.type || "")
  return mediaClass.indexOf("Audio/Source") !== -1
    || mediaClass.indexOf("AudioSource") !== -1
    || mediaClass.indexOf("Source") !== -1
}

// Project a node list to the primitive rows a Repeater model can hold. A row
// holding the PwNode itself is a QObject that Qt dereferences without a null
// check while it builds the delegate, and PipeWire deletes nodes outright, so a
// graph teardown segfaults the shell. Primitives cannot dangle, which is what
// closes that race -- not the check below, since the node usually dies after the
// snapshot is taken. That is also why filtering the list here never worked.
//
// The name rides along because PipeWire reuses object ids: without it a row
// could resolve to whatever inherited its id. PwNode.name is CONSTANT, so it
// identifies the node it was taken from for as long as that node lives.
function nodeRow(node) {
  if (!node) return null
  var id = node.id
  if (id === undefined || id === null) return null
  return { id: id, name: String(node.name || "") }
}

function rowSnapshot(list) {
  var values = list && list.length ? list : []
  var rows = []
  for (var i = 0; i < values.length; i++) {
    var row = nodeRow(values[i])
    if (row) rows.push(row)
  }
  return rows
}

// tr is an optional translate(key, english) from the QML side (I18n.t);
// without it the English text stands, which is what the Node tests assert.
function outputVolumeName(volume, muted, tr) {
  var t = typeof tr === "function" ? tr : function (key, english) { return english }
  if (muted) return t("audio.level.muted", "Muted")
  var p = Math.round(volume * 100)
  if (p === 0) return t("audio.level.silenced", "Silenced")
  if (p >= 100) return t("audio.level.concertHall", "Concert hall")
  if (p >= 85) return t("audio.level.partyMode", "Party mode")
  if (p >= 70) return t("audio.level.crankedUp", "Cranked up")
  if (p >= 50) return t("audio.level.steadyGroove", "Steady groove")
  if (p >= 30) return t("audio.level.easyListening", "Easy listening")
  if (p >= 15) return t("audio.level.murmur", "Murmur")
  return t("audio.level.whisper", "Whisper")
}

function parseSinkAvailability(raw) {
  var next = {}
  var lines = String(raw || "").split("\n")
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim()
    if (!line) continue
    var parts = line.split("\t")
    if (parts.length >= 2) next[parts[0]] = parts[1] !== "0"
  }
  return next
}

function friendlyDeviceLabel(text) {
  var label = String(text || "").trim()
  label = label.replace(/^sof-soundwire\s+/i, "")
  label = label.replace(/^built-?in audio\s+/i, "")
  label = label.replace(/\s+Output$/i, "")
  label = label.replace(/\s+Input$/i, "")
  label = label.replace(/\bMicrophones\b/g, "Microphone")
  return label
}

function nodeProps(node) {
  return node && node.ready && node.properties ? node.properties : {}
}

// tr as in outputVolumeName; only the fallback for a nameless device is UI copy.
function nodeLabel(node, tr) {
  var t = typeof tr === "function" ? tr : function (key, english) { return english }
  if (!node) return t("audio.unknownDevice", "Unknown")
  var p = nodeProps(node)
  var nickname = friendlyDeviceLabel(node.nickname || node.nick || p["node.nick"] || p["device.profile.description"] || "")
  if (nickname) return nickname
  return friendlyDeviceLabel(node.description || p["node.description"] || node.name || t("audio.unknownDevice", "Unknown"))
}

function isHeadphones(node) {
  if (!node) return false
  var p = nodeProps(node)
  var blob = String([
    node.name, node.description, node.nickname,
    p["device.icon-name"] || "",
    p["device.product.name"] || "",
    p["node.description"] || "",
    p["node.nick"] || ""
  ].join(" ")).toLowerCase()
  return blob.indexOf("headphone") !== -1
    || blob.indexOf("headset") !== -1
    || blob.indexOf("earbud") !== -1
    || blob.indexOf("earphone") !== -1
    || blob.indexOf("airpod") !== -1
}

function sinkGlyph(node) {
  if (!node) return ""
  if (isHeadphones(node)) return "󰋋"
  // The bluez_output.* prefix is the reliable Bluetooth marker; the text can
  // say neither "bluetooth" nor anything recognizable (AIWA Boombox).
  if (isBluetoothSinkNode(node)) return "󰓃"
  var p = nodeProps(node)
  var blob = String([
    node.name, node.description, node.nickname,
    p["device.icon-name"] || "",
    p["device.product.name"] || ""
  ].join(" ")).toLowerCase()
  if (blob.indexOf("hdmi") !== -1 || blob.indexOf("display") !== -1) return "󰍹"
  return ""
}

function sourceGlyph(node) {
  if (!node) return "󰍬"
  var p = nodeProps(node)
  var blob = String([
    node.name, node.description, node.nickname,
    p["device.icon-name"] || ""
  ].join(" ")).toLowerCase()
  if (blob.indexOf("headset") !== -1) return "󰋋"
  if (blob.indexOf("bluetooth") !== -1) return "󰂯"
  if (blob.indexOf("webcam") !== -1 || blob.indexOf("camera") !== -1) return "󰄀"
  return "󰍬"
}

function friendlyStreamLabel(label) {
  label = String(label || "").trim()
  if (!label) return ""

  var known = {
    "spotify": "Spotify"
  }
  var normalized = label.toLowerCase()
  return known[normalized] || label
}

function streamLabelKey(label) {
  return String(label || "").trim().toLowerCase()
}

function streamLabelIsGeneric(label) {
  return streamLabelKey(label) === "audio-src"
}

function rawStreamLabel(node) {
  if (!node) return ""
  var p = nodeProps(node)
  return p["application.name"]
    || node.description
    || p["media.name"]
    || p["node.name"]
    || node.name
}

function mprisPlayerLabel(player) {
  if (!player) return ""
  return friendlyStreamLabel(player.identity || player.desktopEntry || "")
}

function mprisPlayerIsProxy(player) {
  var dbusName = String(player && player.dbusName || "").toLowerCase()
  var desktopEntry = String(player && player.desktopEntry || "").toLowerCase()
  return dbusName.indexOf("playerctld") !== -1 || desktopEntry === "playerctld"
}

function streamRepresentsMprisPlayer(streamLabel, playerLabel) {
  var streamKey = streamLabelKey(friendlyStreamLabel(streamLabel))
  var playerKey = streamLabelKey(playerLabel)
  if (!streamKey || !playerKey) return false
  return streamKey === playerKey
    || streamKey.indexOf(playerKey) !== -1
    || playerKey.indexOf(streamKey) !== -1
}

function mprisLabelsFor(players, predicate) {
  var values = Array.isArray(players) ? players : []
  var playingCandidates = []
  var candidates = []
  var playingProxyCandidates = []
  var proxyCandidates = []

  for (var i = 0; i < values.length; i++) {
    var player = values[i]
    if (!player) continue
    if (!player.isPlaying && !player.canPlay) continue

    var playerLabel = mprisPlayerLabel(player)
    if (!playerLabel || !predicate(playerLabel)) continue

    if (mprisPlayerIsProxy(player)) {
      if (player.isPlaying) playingProxyCandidates.push(playerLabel)
      proxyCandidates.push(playerLabel)
    } else {
      if (player.isPlaying) playingCandidates.push(playerLabel)
      candidates.push(playerLabel)
    }
  }

  if (playingCandidates.length === 1) return playingCandidates[0]
  if (playingCandidates.length === 0 && playingProxyCandidates.length === 1) return playingProxyCandidates[0]
  if (candidates.length === 1) return candidates[0]
  if (candidates.length === 0 && proxyCandidates.length === 1) return proxyCandidates[0]
  return ""
}

function matchingMprisStreamLabel(label, players) {
  if (streamLabelIsGeneric(label)) return ""
  return mprisLabelsFor(players, function (playerLabel) {
    return streamRepresentsMprisPlayer(label, playerLabel)
  })
}

function unmatchedMprisStreamLabel(label, players, streams) {
  if (!streamLabelIsGeneric(label)) return ""

  return mprisLabelsFor(players, function (playerLabel) {
    var values = Array.isArray(streams) ? streams : []
    for (var i = 0; i < values.length; i++) {
      var stream = values[i]
      var streamLabel = rawStreamLabel(stream)
      if (!streamLabelIsGeneric(streamLabel) && streamRepresentsMprisPlayer(streamLabel, playerLabel))
        return false
    }
    return true
  })
}

// Matching passes no tr, so a nameless stream compares as English everywhere.
function streamLabel(node, players, streams, tr) {
  var t = typeof tr === "function" ? tr : function (key, english) { return english }
  if (!node) return t("audio.stream", "Stream")
  var label = rawStreamLabel(node)
  return friendlyStreamLabel(matchingMprisStreamLabel(label, players)
    || unmatchedMprisStreamLabel(label, players, streams)
    || label) || t("audio.stream", "Stream")
}

function streamRepresentsPlayer(node, player, players, streams) {
  if (!node || !player) return false
  var playerLabel = mprisPlayerLabel(player)
  if (!playerLabel) return false

  var label = rawStreamLabel(node)
  if (!streamLabelIsGeneric(label)) return streamRepresentsMprisPlayer(label, playerLabel)
  return streamRepresentsMprisPlayer(streamLabel(node, players, streams), playerLabel)
}

// Bluetooth outputs are named bluez_output.<MAC-with-underscores>.<profile>
// by the bluez5 PipeWire integration; the name prefix is the only reliable
// marker, since the description text varies with device, profile, and nickname.
function isBluetoothSinkNode(node) {
  if (!node || !node.isSink || node.isStream) return false
  return String(node.name || "").indexOf("bluez_output.") === 0
}

// One step of the Bluetooth auto-switch: given the sink names already seen
// and the Bluetooth sink names present now, drop the ones that are gone (so a
// reconnect counts as new again) and pick at most one newcomer. `seen` null
// means the baseline was never taken: nothing is new then.
function bluetoothSinkStep(seen, names) {
  var current = Array.isArray(names) ? names : []
  if (!Array.isArray(seen)) return { seen: null, added: "" }
  var kept = []
  for (var i = 0; i < current.length; i++)
    if (seen.indexOf(current[i]) >= 0 && kept.indexOf(current[i]) < 0) kept.push(current[i])
  for (var j = 0; j < current.length; j++) {
    if (kept.indexOf(current[j]) >= 0) continue
    return { seen: kept.concat([current[j]]), added: current[j] }
  }
  return { seen: kept, added: "" }
}

// The fork's tag in the panel header, from manifest.json's text, so the
// shown version can't drift from the released one. Empty on bad input.
function versionTagFromManifest(text) {
  var manifest
  try { manifest = JSON.parse(String(text || "")) } catch (e) { return "" }
  if (!manifest || !manifest.version) return ""
  var tag = "v" + String(manifest.version)
  return manifest.author ? tag + " · " + String(manifest.author) : tag
}

// ---- Output battery (headphone charge in the bar) ----
// A device can only show a charge when it reports one. Bluetooth devices
// carry BlueZ's Battery Percentage (Quickshell.Bluetooth `batteryAvailable`/
// `battery`), and UPower mirrors any battery it knows about as a headset/
// headphones device -- most Bluetooth headphones appear in both, USB
// headsets only in UPower. A sink with no match in either place (wired
// output, a speaker that reports no battery) yields null and the bar
// widget stays hidden. Matching a Bluetooth sink to its battery device is
// by MAC address, carved out of the sink name / UPower native path; the
// model-name match is only a fallback for non-Bluetooth (e.g. USB) sinks.
// Nothing here reads node.properties, so these are safe in bindings.

function macKey(value) {
  var key = String(value || "").toUpperCase().replace(/[^0-9A-F]/g, "")
  return key.length === 12 ? key : ""
}

function macFromBluezAudioName(name) {
  var text = String(name || "")
  var prefixes = ["bluez_output.", "bluez_input."]
  for (var i = 0; i < prefixes.length; i++) {
    if (text.indexOf(prefixes[i]) === 0)
      return macKey(text.slice(prefixes[i].length).split(".")[0])
  }
  return ""
}

// UPower's native path for a Bluetooth device: /org/bluez/hci0/dev_<MAC>.
function macFromNativePath(path) {
  var text = String(path || "")
  var idx = text.indexOf("dev_")
  if (idx < 0) return ""
  return macKey(text.slice(idx + 4).split("/")[0])
}

// Quickshell reports a fraction (0..1); the raw D-Bus percentage is 0..100.
// Accept either so a plain object in a test, or a future API change, still
// reads correctly. -1 means "no reading".
function batteryFractionFrom(value) {
  var p = Number(value)
  if (!isFinite(p)) return -1
  if (p > 1) p = p / 100
  return Math.max(0, Math.min(1, p))
}

function normalizedLabel(text) {
  // Drops the "(BLE)" transport suffix BlueZ appends to a BLE device's
  // name, so split-identity devices (classic audio + BLE battery)
  // normalize to their classic name, then folds case and spacing.
  return friendlyDeviceLabel(text).replace(/\(\s*BLE\s*\)/gi, " ")
    .toLowerCase().replace(/[()]/g, " ").replace(/\s+/g, " ").trim()
}

// Name matching is a fallback for devices that really carry a battery:
// Bluetooth and USB outputs. A built-in or HDMI sink can be nicknamed
// "Speaker" or "Headphones" (SOF/SoundWire laptops do this), which would
// otherwise pick up any Bluetooth speaker's or headphone's charge.
function sinkMayHaveBattery(sink) {
  var name = String(sink && sink.name || "")
  return name.indexOf("bluez_output.") === 0 || name.indexOf(".usb-") !== -1 || name.indexOf("usb-") === 0
}

function labelsMatch(a, b) {
  return a === b || a.indexOf(b) !== -1 || b.indexOf(a) !== -1
}

// UPowerDeviceType values (Quickshell.Services.UPower): Headset 17,
// Speakers 18, Headphones 19, OtherAudio 21, BluetoothGeneric 28.
function upowerTypeIsAudioBattery(type) {
  if (typeof type === "number")
    return type === 17 || type === 18 || type === 19 || type === 21 || type === 28
  var name = String(type || "").toLowerCase()
  return name === "headset" || name === "headphones" || name === "speakers"
    || name === "otheraudio" || name === "bluetoothgeneric"
}

function batterySnapshot(label, fraction, charging, fullyCharged) {
  return {
    label: label,
    fraction: fraction,
    percent: Math.round(fraction * 100),
    charging: !!charging,
    fullyCharged: !!fullyCharged
  }
}

// Find the battery reading for the device behind `sink`, or null when the
// device reports none. Devices are raw QML objects in the panel and plain
// objects in tests; only the documented fields are read.
function findOutputBattery(bluetoothDevices, upowerDevices, sink) {
  if (!sink) return null
  var mac = macFromBluezAudioName(sink.name)
  var sinkLabel = friendlyDeviceLabel(sink.nickname || sink.description || sink.name || "")
  var sinkLabels = [sink.description, sink.nickname].map(normalizedLabel).filter(function (l) { return l.length >= 3 })
  var nameMatchAllowed = sinkMayHaveBattery(sink)

  var bt = bluetoothDevices || []
  for (var i = 0; i < bt.length; i++) {
    var d = bt[i]
    if (!d || !d.batteryAvailable || !mac || macKey(d.address) !== mac) continue
    var btFraction = batteryFractionFrom(d.battery)
    if (btFraction < 0) continue
    return batterySnapshot(friendlyDeviceLabel(d.deviceName || d.name || "") || sinkLabel, btFraction, false, false)
  }

  // Split-identity Bluetooth devices (classic audio + BLE battery, e.g.
  // some speakers): the BLE battery device has a different MAC than the
  // classic sink, so the MAC loop above misses it. Fall back to the
  // normalized device name, labelled with the sink's own name. Only for
  // a Bluetooth sink: that is the only case a split identity explains.
  for (var b = 0; mac && b < bt.length; b++) {
    var bd = bt[b]
    if (!bd || !bd.batteryAvailable) continue
    var bFraction = batteryFractionFrom(bd.battery)
    if (bFraction < 0) continue
    var btName = normalizedLabel(bd.deviceName || bd.name || "")
    if (btName.length < 3) continue
    for (var m = 0; m < sinkLabels.length; m++) {
      if (labelsMatch(sinkLabels[m], btName))
        return batterySnapshot(sinkLabel, bFraction, false, false)
    }
  }

  var upower = upowerDevices || []
  var nameMatch = null
  for (var j = 0; j < upower.length; j++) {
    var u = upower[j]
    if (!u || u.isPresent === false || u.ready === false) continue
    var fraction = batteryFractionFrom(u.percentage)
    if (fraction < 0) continue
    var charging = u.state === 1 || u.state === "Charging"
    var fullyCharged = u.state === 4 || u.state === "FullyCharged"
    var label = friendlyDeviceLabel(u.model || "") || sinkLabel
    if (mac && macFromNativePath(u.nativePath) === mac)
      return batterySnapshot(label, fraction, charging, fullyCharged)
    if (!nameMatch && nameMatchAllowed && upowerTypeIsAudioBattery(u.type)) {
      var model = normalizedLabel(u.model || "")
      if (model.length < 3) continue
      for (var k = 0; k < sinkLabels.length; k++) {
        if (labelsMatch(sinkLabels[k], model)) {
          nameMatch = batterySnapshot(label, fraction, charging, fullyCharged)
          break
        }
      }
    }
  }
  return nameMatch
}

// tr as in outputVolumeName; percentText arrives pre-formatted by the caller
// (I18n.formatNumber) so locale digits and separators stay the caller's job.
// The shell's battery glyphs (same Nerd Font set the power widget's
// batteryIcon() picks from, in panels/power/Model.js): ten outline levels,
// ten charging levels with a bolt, and one for fully charged. Rendered as
// the volume button's labelText, so the charge is drawn by the bar's own
// icon font inside the same slot -- no second widget, no hand-drawn bar.
var BATTERY_GLYPHS = ["\u{F007A}", "\u{F007B}", "\u{F007C}", "\u{F007D}", "\u{F007E}", "\u{F007F}", "\u{F0080}", "\u{F0081}", "\u{F0082}", "\u{F0079}"]
var BATTERY_CHARGING_GLYPHS = ["\u{F089C}", "\u{F0086}", "\u{F0087}", "\u{F0088}", "\u{F089D}", "\u{F0089}", "\u{F089E}", "\u{F008A}", "\u{F008B}", "\u{F0085}"]
var BATTERY_FULL_GLYPH = "\u{F0085}"

function batteryGlyph(battery) {
  if (!battery) return ""
  if (battery.fullyCharged) return BATTERY_FULL_GLYPH
  var index = Math.max(0, Math.min(9, Math.floor(Number(battery.fraction || 0) * 10)))
  return battery.charging ? BATTERY_CHARGING_GLYPHS[index] : BATTERY_GLYPHS[index]
}

// Panel label for a battery: the glyph plus the percentage, the way the
// Bluetooth panel lists a device's level ("<glyph> 87%"). percentText is
// the already-localized digits; empty shows the glyph alone.
function batteryLabelText(battery, percentText) {
  if (!battery) return ""
  var glyph = batteryGlyph(battery)
  if (percentText === "" || percentText === null || percentText === undefined) return glyph
  return glyph + " " + String(percentText) + "%"
}

// Bar icon alert level for a battery reading: "urgent" at 20% or below,
// "warning" at 50% or below, otherwise "ok" (including no reading).
// The panel maps these to the theme's urgent/warning colors.
function batteryAlertLevel(battery) {
  if (!battery) return "ok"
  var percent = Number(battery.percent)
  if (!isFinite(percent)) return "ok"
  if (percent <= 20) return "urgent"
  if (percent <= 50) return "warning"
  return "ok"
}

function batteryTooltipText(battery, percentText, tr) {
  var t = typeof tr === "function" ? tr : function (key, english) { return english }
  if (!battery) return ""
  var text = t("audio.batteryLevel", "%1: %2%")
    .split("%1").join(String(battery.label || ""))
    .split("%2").join(String(percentText))
  if (battery.charging) text += " (" + t("audio.batteryCharging", "Charging") + ")"
  else if (battery.fullyCharged) text += " (" + t("audio.batteryFullyCharged", "Fully charged") + ")"
  return text
}

// Quickshell types only exact media classes, so a virtual source (an
// Audio/Source/Virtual, such as EasyEffects' or a platform's microphone
// mapping) is a node with no PwNode.audio. PulseAudio lists it as a source, so
// the source availability listing names it; a non-stream node it names is one.
function isUntypedSource(node, sourceAvailability) {
  if (!node || node.audio || node.isStream || node.isSink) return false
  var name = String(node.name || "")
  return name !== "" && !!sourceAvailability && Object.prototype.hasOwnProperty.call(sourceAvailability, name)
}

// A device whose ports are all unplugged, like a headset microphone with nothing
// in the jack, stays out of the list. The current device always stays, first.
function availableDevices(candidates, availability, current) {
  var list = []
  for (var i = 0; i < candidates.length; i++) {
    var name = candidates[i] && candidates[i].name
    if (!name || availability[String(name)] !== false) list.push(candidates[i])
  }
  if (current && list.indexOf(current) < 0) list.unshift(current)
  return list
}

if (typeof module !== "undefined") {
  module.exports = {
    isPlaybackStream: isPlaybackStream,
    isAudioSource: isAudioSource,
    nodeRow: nodeRow,
    rowSnapshot: rowSnapshot,
    outputVolumeName: outputVolumeName,
    parseSinkAvailability: parseSinkAvailability,
    friendlyDeviceLabel: friendlyDeviceLabel,
    nodeProps: nodeProps,
    nodeLabel: nodeLabel,
    isHeadphones: isHeadphones,
    sinkGlyph: sinkGlyph,
    sourceGlyph: sourceGlyph,
    friendlyStreamLabel: friendlyStreamLabel,
    streamLabelKey: streamLabelKey,
    streamLabelIsGeneric: streamLabelIsGeneric,
    rawStreamLabel: rawStreamLabel,
    mprisPlayerLabel: mprisPlayerLabel,
    mprisPlayerIsProxy: mprisPlayerIsProxy,
    streamRepresentsMprisPlayer: streamRepresentsMprisPlayer,
    mprisLabelsFor: mprisLabelsFor,
    matchingMprisStreamLabel: matchingMprisStreamLabel,
    unmatchedMprisStreamLabel: unmatchedMprisStreamLabel,
    streamLabel: streamLabel,
    streamRepresentsPlayer: streamRepresentsPlayer,
    isUntypedSource: isUntypedSource,
    availableDevices: availableDevices,
    isBluetoothSinkNode: isBluetoothSinkNode,
    bluetoothSinkStep: bluetoothSinkStep,
    versionTagFromManifest: versionTagFromManifest,
    macKey: macKey,
    macFromBluezAudioName: macFromBluezAudioName,
    macFromNativePath: macFromNativePath,
    batteryFractionFrom: batteryFractionFrom,
    normalizedLabel: normalizedLabel,
    sinkMayHaveBattery: sinkMayHaveBattery,
    findOutputBattery: findOutputBattery,
    batteryAlertLevel: batteryAlertLevel,
    batteryGlyph: batteryGlyph,
    batteryLabelText: batteryLabelText,
    batteryTooltipText: batteryTooltipText
  }
}
