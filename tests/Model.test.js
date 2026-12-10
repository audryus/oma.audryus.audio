// Behavior tests for Model.js: run with `make test` (node --test).
// Each case is something a user would notice if it broke: a wrong or
// missing battery reading, an output switch that should or shouldn't happen.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const M = require("../Model.js")

const headphonesMac = "AA:BB:CC:DD:EE:FF"
const btHeadphones = { address: headphonesMac, batteryAvailable: true, battery: 0.4, deviceName: "JBL Flip Speaker" }
const btSink = { name: "bluez_output.AA_BB_CC_DD_EE_FF.1", description: "JBL Flip Speaker" }

test("battery: Bluetooth sink gets its own device's charge by MAC", () => {
  assert.equal(M.findOutputBattery([btHeadphones], [], btSink).percent, 40)
})

test("battery: a device that reports no battery shows none", () => {
  const silent = { ...btHeadphones, batteryAvailable: false }
  assert.equal(M.findOutputBattery([silent], [], btSink), null)
})

test("battery: a built-in sink nicknamed like a BT device does not borrow its charge", () => {
  const builtIn = { name: "alsa_output.pci-0000_00_1f.3.analog-stereo", description: "Built-in Audio Analog Stereo", nickname: "Speaker" }
  assert.equal(M.findOutputBattery([btHeadphones], [], builtIn), null)
})

test("battery: HDMI sink does not take a UPower headset's charge", () => {
  const headset = { model: "USB Audio Device", type: 17, percentage: 0.55, nativePath: "/sys/x" }
  const hdmi = { name: "alsa_output.pci-0000_1b_00.1.hdmi-stereo", description: "USB Audio Device" }
  assert.equal(M.findOutputBattery([], [headset], hdmi), null)
})

test("battery: USB headset is matched through UPower by model name", () => {
  const headset = { model: "USB Audio Device", type: 17, percentage: 0.55, state: 1, nativePath: "/sys/x" }
  const usb = { name: "alsa_output.usb-GeneralPlus_USB_Audio_Device-00.analog-stereo", nickname: "USB Audio Device" }
  const battery = M.findOutputBattery([], [headset], usb)
  assert.equal(battery.percent, 55)
  assert.equal(battery.charging, true)
})

test("battery: split-identity speaker reads its BLE twin's charge", () => {
  const ble = { address: "11:22:33:44:55:66", batteryAvailable: true, battery: 0.8, deviceName: "Boombox (BLE)" }
  const classic = { name: "bluez_output.0B_14_9D_C7_8F_B9.1", description: "Boombox" }
  assert.equal(M.findOutputBattery([ble], [], classic).percent, 80)
})

test("auto-switch: nothing is new before the baseline is taken", () => {
  assert.deepEqual(M.bluetoothSinkStep(null, ["bluez_output.A.1"]), { seen: null, added: "" })
})

test("auto-switch: a device present at baseline never switches", () => {
  assert.equal(M.bluetoothSinkStep(["bluez_output.A.1"], ["bluez_output.A.1"]).added, "")
})

test("auto-switch: a newly connected device switches once", () => {
  const first = M.bluetoothSinkStep([], ["bluez_output.A.1"])
  assert.equal(first.added, "bluez_output.A.1")
  assert.equal(M.bluetoothSinkStep(first.seen, ["bluez_output.A.1"]).added, "")
})

test("auto-switch: disconnect then reconnect switches again", () => {
  const gone = M.bluetoothSinkStep(["bluez_output.A.1"], [])
  assert.equal(M.bluetoothSinkStep(gone.seen, ["bluez_output.A.1"]).added, "bluez_output.A.1")
})

test("auto-switch: two devices connecting together are each picked up", () => {
  const one = M.bluetoothSinkStep([], ["bluez_output.A.1", "bluez_output.B.1"])
  const two = M.bluetoothSinkStep(one.seen, ["bluez_output.A.1", "bluez_output.B.1"])
  assert.deepEqual([one.added, two.added].sort(), ["bluez_output.A.1", "bluez_output.B.1"])
})

test("version tag: the shipped manifest yields its version", () => {
  const text = fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8")
  assert.ok(M.versionTagFromManifest(text).startsWith("v" + JSON.parse(text).version))
})

test("version tag: an unreadable manifest hides the tag instead of breaking", () => {
  assert.equal(M.versionTagFromManifest(""), "")
  assert.equal(M.versionTagFromManifest("{not json"), "")
})
