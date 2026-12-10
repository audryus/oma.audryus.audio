.pragma library

// State shared by every instance of the widget. The bar is built once per
// monitor, so each screen runs its own copy of Panel.qml; a `.pragma library`
// script is loaded once per QML engine, so this is the one place they agree.
//
// The Bluetooth auto-switch keeps its "already seen" sink names here: the
// first instance to notice a new sink records it and switches, and the others
// then find it already seen. Null until the PipeWire graph is first synced.
var bluetoothSeen = null

function getBluetoothSeen() { return bluetoothSeen }
function setBluetoothSeen(names) { bluetoothSeen = names }
