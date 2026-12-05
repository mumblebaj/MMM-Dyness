const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this._text = "";
    this.className = "";
  }

  set textContent(value) {
    this._text = value;
    this.children = [];
  }

  get textContent() {
    return this._text + this.children.map((child) => child.textContent).join("");
  }

  appendChild(child) {
    this.children.push(child);
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }
}

let definition;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "MMM-Dyness.js"), "utf8"), {
  Module: { register(name, module) { definition = module; } },
  document: {
    createElement() { return new Element(); },
    createElementNS() { return new Element(); }
  }
});

function render(devices) {
  const module = Object.assign({}, definition, {
    config: { title: "Dyness Powerbrick Max" },
    devices,
    error: null,
    updatedAt: null,
    file: (name) => name
  });
  const dom = module.getDom();
  const section = dom.children[1];
  const grid = section.children[1];
  const readings = Object.fromEntries(grid.children.map((card) => {
    const content = card.children[1];
    return [content.children[0].textContent, content.children[1].textContent];
  }));
  return { dom, section, readings };
}

function device(batteryInfo) {
  return { data: { batteryInfo } };
}

test("combines bank totals while taking the specified readings from the first battery", () => {
  const result = render([
    device({ batteryVoltage: "53.17", batteryCurrent: "-4.8", batteryRatedCapacity: "16.08", bmsBoardTemp: "34.8", soc: "95", soh: "100" }),
    device({ batteryVoltage: "53.15", batteryCurrent: "-4.7", batteryRatedCapacity: "16.08", bmsBoardTemp: "33.8", soc: "90", soh: "98" })
  ]);
  assert.deepEqual(result.readings, {
    Voltage: "53.17 V",
    Current: "-9.5 A",
    Power: "-505.02 W",
    Temp: "34.8 \u00B0C",
    "Rated Capacity": "32.16 kWh",
    "Battery Bank SOH": "100 %",
    State: "Discharging",
    "State of charge": "95 %"
  });
  assert.equal(result.dom.children[0].children[2].textContent, "Connected");
});

test("renders a single battery with zero readings and charging state correctly", () => {
  const result = render([device({
    batteryVoltage: 50, batteryCurrent: 2, batteryRatedCapacity: 0, bmsBoardTemp: 0, soc: 0, soh: 100
  })]);
  assert.equal(result.readings.Current, "2 A");
  assert.equal(result.readings.Power, "100 W");
  assert.equal(result.readings["Rated Capacity"], "0 kWh");
  assert.equal(result.readings.Temp, "0 \u00B0C");
  assert.equal(result.readings["State of charge"], "0 %");
  assert.equal(result.readings.State, "Charging");
});

test("does not present partial totals when a battery fails", () => {
  const result = render([
    device({ batteryVoltage: "53", batteryCurrent: "-4", batteryRatedCapacity: "16", soc: "95" }),
    { name: "Slave", error: "Request timed out" }
  ]);
  assert.equal(result.readings.Voltage, "53 V");
  for (const key of ["Current", "Power", "Rated Capacity", "State"]) {
    assert.equal(result.readings[key], "--");
  }
  assert.equal(result.dom.children[0].children[2].textContent, "Connection error");
  assert.match(result.section.textContent, /Slave: Request timed out/);
});

test("treats missing or invalid readings as unavailable, without hiding valid totals", () => {
  const result = render([
    device({ batteryVoltage: "50", batteryCurrent: "0", batteryRatedCapacity: "16", bmsBoardTemp: null }),
    device({ batteryVoltage: " ", batteryCurrent: "0", batteryRatedCapacity: null })
  ]);
  assert.equal(result.readings.Current, "0 A");
  assert.equal(result.readings.State, "Idle");
  assert.equal(result.readings.Power, "--");
  assert.equal(result.readings["Rated Capacity"], "--");
  assert.equal(result.readings.Temp, "--");
});
