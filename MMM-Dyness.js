Module.register("MMM-Dyness", {
  defaults: {
    title: "Dyness Powerbrick Max",
    apiBaseUrl: "https://global-openapi.dyness.com/openapi/ems-device",
    apiId: "",
    apiSecret: "",
    deviceSn: "",
    deviceSnField: "deviceSn",
    updateInterval: 60000,
    requestTimeout: 30000
  },

  start() {
    this.devices = null;
    this.error = null;
    this.updatedAt = null;
    this.getDynessData();
  },

  stop() {
    clearTimeout(this.updateTimer);
  },

  getStyles() {
    return ["MMM-Dyness.css"];
  },

  getDynessData() {
    this.sendSocketNotification("GET_DYNESS_DATA", this.config);
  },

  scheduleUpdate() {
    clearTimeout(this.updateTimer);
    const interval = Math.max(5000, Number(this.config.updateInterval) || 60000);
    this.updateTimer = setTimeout(() => this.getDynessData(), interval);
  },

  socketNotificationReceived(notification, payload) {
    if (notification === "DYNESS_DATA") {
      this.devices = payload.devices;
      this.updatedAt = payload.updatedAt;
      this.error = null;
    } else if (notification === "DYNESS_ERROR") {
      this.error = payload.message;
    } else {
      return;
    }

    this.updateDom(200);
    this.scheduleUpdate();
  },

  getDom() {
    const wrapper = document.createElement("section");
    wrapper.className = "dyness-status";

    const heading = document.createElement("div");
    heading.className = "dyness-status-header";
    const deviceImage = document.createElement("img");
    deviceImage.className = "dyness-device-image";
    deviceImage.src = this.file("images/PowerBrickMaxWeb.png");
    deviceImage.alt = "Dyness PowerBrick Max battery";
    deviceImage.setAttribute("aria-hidden", "true");
    heading.appendChild(deviceImage);

    const title = document.createElement("div");
    title.className = "dyness-title";
    title.textContent = this.config.title;
    heading.appendChild(title);

    const status = document.createElement("p");
    const hasDeviceError = this.devices && this.devices.some((device) => device.error || !device.data || !device.data.batteryInfo);
    status.className = this.error || hasDeviceError ? "dyness-status-message dyness-error" : "dyness-status-message";
    status.textContent = this.error || (hasDeviceError ? "Connection error" : this.devices ? "Connected" : "Connecting");
    heading.appendChild(status);
    wrapper.appendChild(heading);

    if (this.devices) {
      wrapper.appendChild(this.buildCombinedView(this.devices));

      const footer = document.createElement("div");
      footer.className = "dyness-updated";
      footer.textContent = this.updatedAt
        ? `Updated ${new Date(this.updatedAt).toLocaleTimeString()}`
        : "";
      wrapper.appendChild(footer);
    }

    return wrapper;
  },

  buildCombinedView(devices) {
    const section = document.createElement("div");
    section.className = "dyness-combined";

    const title = document.createElement("h3");
    title.className = "dyness-combined-title";
    title.textContent = "Battery Info";
    section.appendChild(title);

    const grid = document.createElement("div");
    grid.className = "dyness-combined-grid";

    const batteries = devices.map((device) => device.error || !device.data ? null : device.data.batteryInfo);
    const number = (value) => {
      if (value === undefined || value === null || typeof value === "boolean" ||
          (typeof value !== "number" && typeof value !== "string") ||
          (typeof value === "string" && value.trim() === "")) {
        return null;
      }
      const result = Number(value);
      return Number.isFinite(result) ? result : null;
    };
    const first = batteries[0] || {};
    const sum = (getValue) => {
      if (!batteries.length) return null;
      const values = batteries.map((battery) => battery ? getValue(battery) : null);
      return values.some((value) => value === null) ? null : values.reduce((total, value) => total + value, 0);
    };
    const current = sum((battery) => number(battery.batteryCurrent));
    const power = sum((battery) => {
      const voltage = number(battery.batteryVoltage);
      const amps = number(battery.batteryCurrent);
      return voltage === null || amps === null ? null : voltage * amps;
    });
    const capacityIssues = [];
    const capacityValues = devices.map((device, index) => {
      const battery = batteries[index];
      if (!battery) return null;
      const apiCapacity = number(battery.batteryRatedCapacity);
      if (apiCapacity !== null && apiCapacity >= 0) return apiCapacity;
      const configured = number(device.ratedCapacityKWh);
      if (configured !== null && configured > 0) return configured;
      const label = device.name || `Battery ${index + 1}`;
      capacityIssues.push(device.ratedCapacityKWh === undefined
        ? `${label}: Rated capacity unavailable; set ratedCapacityKWh in the config.`
        : `${label}: ratedCapacityKWh must be a positive number.`);
      return null;
    });
    const capacity = capacityValues.length && capacityValues.every((value) => value !== null)
      ? capacityValues.reduce((total, value) => total + value, 0)
      : null;
    const state = current === null ? { label: "--", className: "" } : this.getChargeState({ batteryCurrent: current });
    const format = (value, digits) => value === null ? null : Number(value.toFixed(digits)).toString();
    const metrics = [
      ["Voltage", format(number(first.batteryVoltage), 2), "V", ""],
      ["Current", format(current, 2), "A", ""],
      ["Power", format(power, 2), "W", ""],
      ["Temp", format(number(first.bmsBoardTemp), 1), "\u00B0C", "", "temperature"],
      ["Rated Capacity", format(capacity, 2), "kWh", ""],
      ["Battery Bank SOH", format(number(first.soh), 2), "%", ""],
      ["State", state.label, "", state.className],
      ["State of charge", format(number(first.soc), 2), "%", ""]
    ];
    for (const metric of metrics) {
      grid.appendChild(this.buildCombinedCard(...metric));
    }

    section.appendChild(grid);
    devices.forEach((device, index) => {
      if (device.error || !device.data || !device.data.batteryInfo) {
        const message = document.createElement("p");
        message.className = "dyness-device-error";
        message.textContent = `${device.name || `Battery ${index + 1}`}: ${device.error || "No battery data"}`;
        section.appendChild(message);
      }
    });
    capacityIssues.forEach((issue) => {
      const message = document.createElement("p");
      message.className = "dyness-device-error";
      message.textContent = issue;
      section.appendChild(message);
    });
    return section;
  },

  buildCombinedCard(label, value, unit, className, icon = "battery") {
    const card = document.createElement("div");
    card.className = "dyness-combined-card";

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 36 36");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "dyness-combined-icon");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    if (icon === "temperature") {
      path.setAttribute("d", "M18 2a6 6 0 0 0-6 6v12a10 10 0 1 0 12 0V8a6 6 0 0 0-6-6z M18 10v12 M18 22a4 4 0 1 0 0 8 4 4 0 0 0 0-8z");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "currentColor");
      path.setAttribute("stroke-width", "3");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
    } else {
      path.setAttribute("d", "M2 7h12v3H5v16h9v3H2z M20 7h12v22H20v-3h9V10h-9z M34 13h2v10h-2z M20 7l-9 13h6v9l9-13h-6z");
    }
    svg.appendChild(path);
    card.appendChild(svg);

    const content = document.createElement("div");
    content.className = "dyness-combined-content";
    const labelEl = document.createElement("div");
    labelEl.className = "dyness-combined-label";
    labelEl.textContent = label;
    content.appendChild(labelEl);

    const valueEl = document.createElement("div");
    valueEl.className = className ? `dyness-combined-value ${className}` : "dyness-combined-value";
    valueEl.textContent = value === undefined || value === null || value === "" ? "--" : value;
    if (unit && value !== undefined && value !== null && value !== "") {
      const unitEl = document.createElement("span");
      unitEl.className = "dyness-combined-unit";
      unitEl.textContent = ` ${unit}`;
      valueEl.appendChild(unitEl);
    }
    content.appendChild(valueEl);
    card.appendChild(content);

    return card;
  },

  getChargeState(battery) {
    const current = Number(battery.batteryCurrent);
    const hasCurrent = battery.batteryCurrent !== undefined && battery.batteryCurrent !== "" && Number.isFinite(current);
    if (String(battery.batteryStatus) === "2" || (hasCurrent && current < 0)) {
      return { label: "Discharging", className: "dyness-discharging" };
    }
    if (hasCurrent && current > 0) {
      return { label: "Charging", className: "dyness-charging" };
    }
    return { label: "Idle", className: "dyness-idle" };
  }
});