# MMM-Dyness

A [MagicMirror²](https://magicmirror.builders) module that displays live Dyness battery and inverter telemetry using the Dyness OpenAPI `GetRealTimeDataBySN` endpoint. It performs read-only requests and has no third-party npm dependencies.

[![Platform](https://img.shields.io/badge/platform-MagicMirror-informational)](https://MagicMirror.builders)
[![license](https://img.shields.io/github/license/mashape/apistatus.svg)](LICENSE)

## Install

In your terminal, go to your MagicMirror's Module folder:
```bash
cd ~/MagicMirror/modules
````

Clone this repository:

```bash
git clone https://github.com/mumblebaj/MMM-Dyness.git
```

Place this folder in your [MagicMirror²](https://magicmirror.builders) `modules` directory. No `npm install` is required. Add the module to `config/config.js`.

### Single battery

Set `deviceSn` to the serial number as a string:

```js
{
  module: "MMM-Dyness",
  position: "top_right",
  config: {
    apiBaseUrl: "https://global-openapi.dyness.com/openapi/ems-device",
    apiId: "YOUR_DYNESS_API_ID",
    apiSecret: "YOUR_DYNESS_API_SECRET",
    deviceSn: "YOUR_DEVICE_SERIAL_NUMBER",
    updateInterval: 60000
  }
}
```

### Multiple batteries

Set `deviceSn` to a list. Each entry is either a serial-number string or an object with `sn`, an optional display `name`, and an optional `ratedCapacityKWh`. The readings are combined into one battery bank view; names identify batteries if a request fails:

```js
{
  module: "MMM-Dyness",
  position: "top_right",
  config: {
    apiBaseUrl: "https://global-openapi.dyness.com/openapi/ems-device",
    apiId: "YOUR_DYNESS_API_ID",
    apiSecret: "YOUR_DYNESS_API_SECRET",
    deviceSn: [
      { sn: "FIRST_DEVICE_SERIAL_NUMBER", name: "Master", ratedCapacityKWh: 16.08 },
      { sn: "SECOND_DEVICE_SERIAL_NUMBER", name: "Slave", ratedCapacityKWh: 16.08 }
    ],
    updateInterval: 60000
  }
}
```

The capacities above are examples. Set `ratedCapacityKWh` to each battery's rated capacity in kWh if its API response does not provide it. For a single battery, `deviceSn` can also be an object, for example `{ sn: "YOUR_DEVICE_SERIAL_NUMBER", ratedCapacityKWh: 16.08 }`.

## Update

To update the module run the below in the module folder:

```bash
cd ~/Magicmirror/modules/MMM-Dyness

git pull
```

The module requests each device separately on every update. If one device fails, the error is displayed and bank totals are shown as unavailable rather than incomplete. Keep `updateInterval` generous when listing many devices, because the API allows two requests per second.
Obtain API credentials through Dyness partner registration and authorization. Select the API base URL for the region where the device is registered; cross-region requests are not supported. The protocol lists these regional hosts:

| Region | Host |
| --- | --- |
| Europe | `https://eu-openapi.dyness.com/openapi/ems-device` |
| North America | `https://na-openapi.dyness.com/openapi/ems-device` |
| Latin America | `https://latam-openapi.dyness.com/openapi/ems-device` |
| Middle East | `https://me-openapi.dyness.com/openapi/ems-device` |
| Africa | `https://af-openapi.dyness.com/openapi/ems-device` |
| South America | `https://sa-openapi.dyness.com/openapi/ems-device` |
| Global site | `https://global-openapi.dyness.com/openapi/ems-device` |
| China | `https://openapi.dyness.com.cn/openapi/ems-device` |
| Asia-Pacific | `https://apacopen-api.dyness.com/openapi/ems-device` |

The protocol's endpoint schema names the serial-number field `deviceSn`, while its Python signing sample uses `sn`. This module defaults to `deviceSn`; set `deviceSnField: "sn"` in the config if your API account expects the sample's field name.

## Display and polling

The module shows one Battery Info view for one or more batteries:

- Voltage, BMS temperature, state of charge and state of health come from the first configured battery.
- Current is the sum of all battery currents. Power is the sum of each battery's voltage multiplied by its current. State is Charging, Discharging or Idle according to the sign of the combined current.
- Rated capacity is the sum of each battery's `batteryInfo.batteryRatedCapacity` in kWh. When the API omits this optional field, the module uses that battery's configured `ratedCapacityKWh`. If neither is available, the total is shown as `--` with a message.
- Each total is shown as `--` if a required reading is missing or a battery request fails. Readings from the first battery are also shown as `--` if unavailable.

The API response for these batteries contains only `batteryInfo`, so PV, grid, and load values are not displayed. `updateInterval` is in milliseconds and defaults to 60 seconds; the module enforces a minimum of five seconds to remain below Dyness's two-requests-per-second limit.
## Authentication notes

Each POST includes the Dyness `Authorization`, `Content-MD5`, `Content-Type`, and `Date` headers. The signature is Base64 HMAC-SHA1 over:

```text
POST\n{Content-MD5}\napplication/json\n{Date}\n/v2/GetRealTimeDataBySN
```

The body MD5 and HMAC inputs use UTF-8 bytes, matching the protocol's Python authentication example. The protocol overview separately labels the character encoding UTF-7; if Dyness issues an account-specific requirement that differs from its example, the signing/body encoding will need to match it exactly. API IDs and secrets are kept in the MagicMirror config and are never logged by this module.

## Tests

Run the API and display tests with Node.js 18 or later:

```sh
npm test
```