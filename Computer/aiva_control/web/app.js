"use strict";

const $ = (selector) => document.querySelector(selector);
const featureButtonSelector = ".feature-nav [data-view], #feature-bottom-nav [data-view]";
const state = {
  controller: null,
  devices: [],
  selectedDevice: null,
  openPairAfterDiscovery: false,
  pairingAttempt: null,
  installPrompt: null,
  desktopSession: null,
  screenTimer: null,
  screenExpiry: null,
  framePending: false,
  frameController: null,
  screenStartGeneration: 0,
  screenStarting: false,
  imageUrl: null,
  currentRoot: "",
  currentPath: "",
  folderRequest: null,
  toastTimer: null,
};

async function api(path, options = {}) {
  const response = await fetch(`/api/v1${path}`, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
  });
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) {
    const detail = payload?.detail;
    const message = typeof detail === "string" ? detail : detail?.[0]?.msg || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function toast(message, isError = false) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.toggle("error", isError);
  node.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => node.classList.remove("show"), 3600);
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showLoadError(container, error) {
  container.replaceChildren(make("div", "notice notice-error", error.message));
}

function formatDate(value) {
  if (!value) return "Not connected yet";
  return new Date(Number(value) * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function formatBytes(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let amount = number;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit += 1; }
  return `${amount.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function showView(viewName) {
  const aliases = { discover: "devices", connection: "settings" };
  viewName = aliases[viewName] || viewName;
  if (!state.controller && !["devices", "pair"].includes(viewName)) viewName = "devices";
  if (viewName === "pair" && !state.selectedDevice) viewName = "devices";
  const previousView = document.querySelector(".view.active")?.id;
  if (previousView === "view-screen" && viewName !== "screen" && (state.desktopSession || state.screenStarting)) {
    stopScreenSession(false);
  }
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === `view-${viewName}`));
  const pairView = viewName === "pair";
  const discoveryView = viewName === "devices";
  $("#brand-header").classList.toggle("hidden", pairView);
  $("#pair-header").classList.toggle("hidden", !pairView);
  $("#scan-status").classList.toggle("hidden", pairView);
  const hideFeatures = !state.controller || discoveryView || pairView;
  $("#feature-nav").classList.toggle("hidden", hideFeatures);
  $("#discovery-bottom-nav").classList.toggle("hidden", state.controller || pairView);
  $("#feature-bottom-nav").classList.toggle("hidden", hideFeatures);
  document.querySelectorAll(featureButtonSelector).forEach((button) => {
    const active = button.dataset.view === viewName;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  const currentRoute = viewName === "devices" ? "discover" : viewName === "settings" ? "connection" : viewName;
  document.querySelectorAll("#desktop-primary-nav [data-route], #discovery-bottom-nav [data-route]").forEach((link) => {
    if (link.dataset.route === currentRoute) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  history.replaceState(null, "", `#${viewName}`);
  if (viewName === "devices") refreshDiscovery();
  if (viewName === "settings" && state.controller) refreshSettings();
  if (viewName === "files" && state.controller) loadRoots();
  if (viewName === "system" && state.controller) loadSystem();
  if (viewName === "screen") renderScreenPermissions();
}

function openPairing(device) {
  state.selectedDevice = device;
  $("#pair-device-name").textContent = device.name;
  $("#pair-device-meta").textContent = device.is_this_device ? "This computer" : "Available on this Wi-Fi";
  $("#pair-error").classList.add("hidden");
  document.querySelectorAll(".otp-box").forEach((input) => { input.value = ""; });
  updatePairButton();
  showView("pair");
  document.querySelector(".otp-box")?.focus({ preventScroll: true });
}

async function refreshDiscovery() {
  const note = $("#discovery-note");
  const list = $("#device-list");
  const refresh = $("#refresh-devices");
  if (refresh.disabled) return;
  refresh.disabled = true;
  $("#scan-status-text").textContent = "Scanning";
  $("#scan-status").classList.add("is-scanning");
  note.className = "discovery-note";
  note.textContent = "Finding devices…";
  try {
    const result = await api("/devices/discover");
    state.devices = (result.devices || []).filter((device) => device.online !== false);
    list.replaceChildren();
    note.textContent = result.discovery_available ? "" : "LAN discovery is off; only this computer may be visible.";
    if (!state.devices.length) note.textContent = "No AIVA computers found on this Wi-Fi.";
    note.classList.toggle("hidden", !note.textContent);
    for (const device of state.devices) {
      const row = make("button", "device-card");
      row.type = "button";
      row.setAttribute("role", "option");
      const selected = state.selectedDevice?.id === device.id;
      row.setAttribute("aria-selected", String(selected));
      row.classList.toggle("selected", selected);
      row.dataset.deviceId = device.id;
      const icon = make("span", "device-icon");
      icon.setAttribute("aria-hidden", "true");
      const main = make("span", "device-main");
      const paired = device.is_this_device && state.controller;
      main.append(
        make("span", "device-name", device.name),
        make("span", "device-meta", paired ? "Connected" : device.is_this_device ? "This computer · Ready to pair" : "AIVA computer · Ready to pair"),
      );
      const action = make("span", "device-action");
      const chevron = make("span", selected ? "device-check" : "device-chevron");
      chevron.setAttribute("aria-hidden", "true");
      action.append(chevron);
      row.append(icon, main, action);
      row.addEventListener("click", () => selectDevice(device));
      list.append(row);
    }
    if (!state.devices.length) list.append(make("div", "empty-state", "Start AIVA on a computer connected to this Wi-Fi, then refresh."));
    if (!state.selectedDevice || !state.devices.some((device) => device.id === state.selectedDevice.id)) {
      state.selectedDevice = null;
    }
    updateSelectedDeviceUI();
    if (state.openPairAfterDiscovery) {
      state.openPairAfterDiscovery = false;
      const localDevice = state.devices.find((device) => device.is_this_device);
      if (localDevice && !state.controller) openPairing(localDevice);
      else if (state.controller) showView("settings");
      else showView("devices");
    }
  } catch {
    note.className = "discovery-note error";
    note.textContent = "The AIVA agent is unreachable. Check that it is running and your phone is on the same Wi-Fi, then refresh.";
    if (state.openPairAfterDiscovery) {
      state.openPairAfterDiscovery = false;
      showView("devices");
    }
  } finally {
    refresh.disabled = false;
    $("#scan-status-text").textContent = "Wi-Fi";
    $("#scan-status").classList.remove("is-scanning");
  }
}

function selectDevice(device) {
  state.selectedDevice = state.selectedDevice?.id === device.id ? null : device;
  updateSelectedDeviceUI();
}

function updateSelectedDeviceUI() {
  document.querySelectorAll(".device-card[role=option]").forEach((row) => {
    const selected = row.dataset.deviceId === state.selectedDevice?.id;
    row.setAttribute("aria-selected", String(selected));
    row.classList.toggle("selected", selected);
    const marker = row.querySelector(".device-action span");
    marker?.classList.toggle("device-check", selected);
    marker?.classList.toggle("device-chevron", !selected);
  });
  const bar = $("#connect-bar");
  bar.classList.toggle("hidden", !state.selectedDevice);
  $("#selected-device-name").textContent = state.selectedDevice?.name || "";
  const action = $("#connect-action");
  action.querySelector("strong")?.classList.toggle("paired-selection", Boolean(state.selectedDevice?.is_this_device && state.controller));
}

function continueWithSelectedDevice() {
  const device = state.selectedDevice;
  if (!device) return;
  if (device.is_this_device) {
    if (state.controller) showView("settings");
    else openPairing(device);
    return;
  }
  try {
    const target = new URL(device.url);
    if (target.protocol !== "https:") throw new Error("Secure connection required");
    target.hash = "pair";
    window.location.assign(target.href);
  } catch (_) {
    toast("This computer needs a secure HTTPS connection before pairing.", true);
  }
}

function updatePairButton() {
  const code = collectPairCode();
  $("#pair-action").disabled = Boolean(state.pairingAttempt) || code.length !== 8;
}

function collectPairCode() {
  return [...document.querySelectorAll(".otp-box")].map((input) => input.value).join("");
}

function distributePairCode(value, startIndex = 0) {
  const digits = String(value).replace(/\D/g, "").slice(0, 8);
  const inputs = [...document.querySelectorAll(".otp-box")];
  digits.split("").forEach((digit, offset) => {
    if (inputs[startIndex + offset]) inputs[startIndex + offset].value = digit;
  });
  updatePairButton();
  const next = Math.min(startIndex + digits.length, inputs.length - 1);
  if (digits && inputs[next]) inputs[next].focus();
}

function setupPairCodeInputs() {
  const inputs = [...document.querySelectorAll(".otp-box")];
  inputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      const digit = input.value.replace(/\D/g, "").slice(-1);
      input.value = digit;
      if (digit && inputs[index + 1]) inputs[index + 1].focus();
      updatePairButton();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && !input.value && inputs[index - 1]) inputs[index - 1].focus();
      if (event.key === "ArrowLeft" && inputs[index - 1]) { event.preventDefault(); inputs[index - 1].focus(); }
      if (event.key === "ArrowRight" && inputs[index + 1]) { event.preventDefault(); inputs[index + 1].focus(); }
    });
    input.addEventListener("paste", (event) => {
      const value = event.clipboardData?.getData("text") || "";
      if (/\d{4,}/.test(value)) {
        event.preventDefault();
        distributePairCode(value, index);
      }
    });
  });
}

function handleRoute(route) {
  if (route === "discover") return showView("devices");
  if (route === "pair") {
    if (state.selectedDevice) return state.controller ? showView("settings") : openPairing(state.selectedDevice);
    const localDevice = state.devices.find((device) => device.is_this_device);
    if (localDevice && !state.controller) return openPairing(localDevice);
    toast("Select a computer first.");
    return;
  }
  if (route === "connection") {
    if (state.controller) return showView("settings");
    toast("Pair a computer to view its connection.");
  }
}

function setupPwaInstall() {
  const button = $("#install-app");
  const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  if (isInstalled()) {
    button.classList.add("hidden");
    return;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    button.classList.add("is-ready");
  });
  window.addEventListener("appinstalled", () => {
    state.installPrompt = null;
    button.classList.add("hidden");
    toast("AIVA is installed and ready to use.");
  });
  button.addEventListener("click", async () => {
    if (!state.installPrompt) {
      const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      toast(isAppleMobile
        ? "To install AIVA, tap Share, then Add to Home Screen."
        : "Choose Install AIVA or Install this site from your browser menu.");
      return;
    }

    const prompt = state.installPrompt;
    state.installPrompt = null;
    button.disabled = true;
    try {
      await prompt.prompt();
      const result = await prompt.userChoice;
      if (result?.outcome === "dismissed") toast("You can install AIVA later from the browser menu.");
    } catch (_) {
      toast("Choose Install AIVA from your browser menu to add the app.");
    } finally {
      button.disabled = false;
      button.classList.remove("is-ready");
      if (isInstalled()) button.classList.add("hidden");
    }
  });
}

async function pairPhone(event) {
  event.preventDefault();
  if (state.pairingAttempt || !/^\d{8}$/.test(collectPairCode())) return;
  const attempt = new AbortController();
  state.pairingAttempt = attempt;
  const { signal } = attempt;
  const status = $("#pair-status");
  const errorNote = $("#pair-error");
  errorNote.classList.add("hidden");
  updatePairButton();
  const permissions = [];
  if ($("#grant-system").checked) permissions.push("system.read");
  if ($("#grant-files").checked) permissions.push("files.read");
  if ($("#grant-screen-view").checked) permissions.push("screen.view");
  if ($("#grant-screen-control").checked) {
    if (!permissions.includes("screen.view")) permissions.push("screen.view");
    permissions.push("screen.control");
  }
  try {
    const request = await api("/pair", {
      method: "POST",
      signal,
      body: JSON.stringify({
        code: collectPairCode(),
        controller_name: getControllerName(),
        permissions,
      }),
    });
    status.textContent = "Approve this phone in the AIVA monitor on your laptop.";
    status.classList.remove("hidden");
    let result;
    do {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      result = await api("/pair/claim", { method: "POST", signal, body: JSON.stringify({ ticket: request.ticket }) });
    } while (result.status === "pending");
    state.controller = await api("/me", { signal });
    showView("settings");
  } catch (error) {
    if (!signal.aborted) {
      errorNote.textContent = error.message;
      errorNote.classList.remove("hidden");
    }
  } finally {
    state.pairingAttempt = null;
    status.classList.add("hidden");
    updatePairButton();
  }
}

function getControllerName() {
  try {
    const saved = localStorage.getItem("aiva-controller-name");
    if (saved) return saved;
    const name = navigator.userAgentData?.model || "My phone";
    localStorage.setItem("aiva-controller-name", name);
    return name;
  } catch (_) {
    return "My phone";
  }
}

async function loadAuthenticatedState() {
  try {
    state.controller = await api("/me");
  } catch (_) {
    state.controller = null;
  }
}

function detailCell(label, value) {
  const cell = make("div", "detail-cell");
  cell.append(make("span", "label", label), make("span", "value", value || "Not available"));
  return cell;
}

async function refreshSettings() {
  if (!state.controller) return;
  const container = $("#settings-content");
  container.replaceChildren(make("div", "empty-state", "Loading connectivity settings…"));
  try {
    const agent = await api("/agent");
    container.replaceChildren();

    const statusCard = make("article", "card detail-card");
    statusCard.append(make("h2", "connected-name", agent.name));
    statusCard.append(make("p", "connection-status", "Paired"));
    const addresses = (agent.addresses || []).map((item) => `${item.interface}: ${item.address}`);
    const grid = make("div", "detail-grid");
    grid.append(
      detailCell("Phone", state.controller.name),
      detailCell("Connection", `${agent.transport} · ${location.protocol === "https:" ? "HTTPS" : "Local preview"}`),
      detailCell("Address", addresses.join(" · ") || location.host),
      detailCell("Paired on", formatDate(state.controller.paired_at)),
    );
    statusCard.append(grid);
    container.append(statusCard);

    const permissionsCard = make("article", "card detail-card");
    permissionsCard.append(make("h3", "", "Access permissions"));
    const permissionNames = {
      "system.read": "System details",
      "files.read": "Approved files · read-only",
      "screen.view": "Screen viewing · local approval required",
      "screen.control": "Mouse and keyboard · local approval required",
    };
    state.controller.permissions = agent.controller.permissions;
    const granted = new Set(state.controller.permissions);
    const permissionList = make("div", "permission-list");
    for (const [scope, title] of Object.entries(permissionNames)) {
      if (granted.has(scope)) permissionList.append(make("span", "permission-chip", title));
    }
    permissionsCard.append(permissionList.childElementCount ? permissionList : make("p", "fine-print", "No access permissions granted."));
    container.append(permissionsCard);

    const disconnect = make("button", "button button-danger", "Forget device");
    disconnect.type = "button";
    disconnect.addEventListener("click", disconnectPhone);
    container.append(disconnect);
  } catch (error) {
    showLoadError(container, error);
  }
}

async function disconnectPhone() {
  if (!confirm("Forget this computer on this phone? This phone's access will be revoked.")) return;
  try {
    await stopScreenSession(false);
    await api("/me", { method: "DELETE" });
    state.controller = null;
    state.selectedDevice = state.devices.find((device) => device.is_this_device) || null;
    toast("This phone has been disconnected.");
    showView("devices");
  } catch (error) { toast(error.message, true); }
}

async function loadRoots() {
  const container = $("#files-content");
  if (!state.controller || !state.controller.permissions.includes("files.read")) {
    container.replaceChildren(make("div", "empty-state", "This phone has not been granted file access."));
    return;
  }
  try {
    const data = await api("/files/roots");
    container.replaceChildren();
    if (!data.roots.length) {
      container.append(make("div", "empty-state", "No approved folders are available. Configure AIVA_ALLOWED_ROOTS on Windows."));
      return;
    }
    const toolbar = make("div", "file-toolbar");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Approved folder");
    for (const root of data.roots) {
      const option = document.createElement("option");
      option.value = root.id;
      option.textContent = root.name;
      select.append(option);
    }
    if (!data.roots.some((item) => item.id === state.currentRoot)) {
      state.currentRoot = data.roots[0].id;
      state.currentPath = "";
    }
    select.value = state.currentRoot;
    state.currentRoot = select.value;
    select.addEventListener("change", () => { state.currentRoot = select.value; state.currentPath = ""; loadFolder(); });
    toolbar.append(select);
    const up = make("button", "button button-quiet", "↑ Up");
    up.id = "folder-up";
    up.type = "button";
    up.disabled = !state.currentPath;
    up.addEventListener("click", () => { state.currentPath = state.currentPath.split("/").slice(0, -1).join("/"); loadFolder(); });
    toolbar.append(up);
    container.append(toolbar);
    const listing = make("div", "file-list");
    listing.id = "file-listing";
    container.append(listing);
    await loadFolder();
  } catch (error) {
    showLoadError(container, error);
  }
}

async function loadFolder(offset = 0) {
  const listing = $("#file-listing");
  if (!listing || !state.currentRoot) return;
  listing.replaceChildren(make("div", "empty-state", "Loading approved folder…"));
  $("#folder-up").disabled = !state.currentPath;
  const params = new URLSearchParams({ root_id: state.currentRoot, path: state.currentPath, offset });
  const request = new AbortController();
  state.folderRequest?.abort();
  state.folderRequest = request;
  try {
    const data = await api(`/files?${params}`, { signal: request.signal });
    if (request.signal.aborted) return;
    listing.replaceChildren();
    const breadcrumb = make("div", "breadcrumbs", `${data.root_id}${data.path ? ` / ${data.path.replaceAll("/", " / ")}` : ""}`);
    listing.append(breadcrumb);
    if (!data.entries.length) listing.append(make("div", "empty-state", "This approved folder is empty."));
    for (const entry of data.entries) {
      const row = make("div", "file-entry");
      row.append(make("span", "file-entry-icon", entry.kind === "folder" ? "▰" : "▧"));
      row.append(make("span", "file-entry-name", entry.name));
      if (entry.kind === "file") {
        row.append(make("span", "file-entry-meta", formatBytes(entry.size)));
        const download = make("a", "", "Download");
        download.href = `/api/v1/files/download?${new URLSearchParams({ root_id: data.root_id, path: entry.path })}`;
        download.setAttribute("download", "");
        row.append(download);
      } else {
        const open = make("button", "", "Open →");
        open.type = "button";
        open.addEventListener("click", () => { state.currentPath = entry.path; loadFolder(); });
        row.append(open);
      }
      listing.append(row);
    }
    for (const [label, page] of [["Previous", offset - data.limit], ["Next", offset + data.limit]]) {
      if (page < 0 || page >= data.total) continue;
      const button = make("button", "button button-quiet", label);
      button.type = "button";
      button.addEventListener("click", () => loadFolder(page));
      listing.append(button);
    }
  } catch (error) {
    if (request.signal.aborted) return;
    showLoadError(listing, error);
  }
}

async function loadSystem() {
  const container = $("#system-content");
  if (!state.controller || !state.controller.permissions.includes("system.read")) {
    container.replaceChildren(make("div", "empty-state", "This phone has not been granted system-information access."));
    return;
  }
  container.replaceChildren(make("div", "empty-state", "Loading system information…"));
  try {
    const info = await api("/system");
    container.replaceChildren();
    const systemCard = make("article", "card detail-card");
    systemCard.append(make("h3", "", "Computer"));
    const grid = make("div", "detail-grid");
    grid.append(
      detailCell("Device name", info.device_name),
      detailCell("Operating system", `${info.operating_system} ${info.os_release}`),
      detailCell("Architecture", info.architecture),
      detailCell("Processor", info.processor),
      detailCell("Logical CPUs", info.logical_cpu_count),
      detailCell("Memory", `${formatBytes(info.memory.available_bytes)} available of ${formatBytes(info.memory.total_bytes)}`),
      detailCell("Local network", info.network.connected ? "Connected" : "Disconnected"),
      detailCell("Internet required", "No"),
    );
    systemCard.append(grid);
    container.append(systemCard);
    const storageCard = make("article", "card detail-card");
    storageCard.append(make("h3", "", "Local storage"));
    if (!info.storage.length) storageCard.append(make("div", "empty-state", "No local storage information is available."));
    for (const disk of info.storage) {
      const item = make("div", "storage-item");
      const header = make("div", "storage-header");
      header.append(make("strong", "", disk.name), make("small", "", `${formatBytes(disk.free_bytes)} free / ${formatBytes(disk.total_bytes)}`));
      const meter = make("div", "meter");
      const fill = document.createElement("progress");
      fill.max = 100;
      fill.value = disk.total_bytes ? Math.min(100, (disk.used_bytes / disk.total_bytes) * 100) : 0;
      fill.setAttribute("aria-label", `${disk.name} used`);
      meter.append(fill);
      item.append(header, meter);
      storageCard.append(item);
    }
    container.append(storageCard);
    const note = make("p", "fine-print", `Captured ${formatDate(info.captured_at)}. Disk capacity is reported for local volumes; file contents remain limited to approved roots.`);
    container.append(note);
  } catch (error) {
    showLoadError(container, error);
  }
}

function renderScreenPermissions() {
  const canView = Boolean(state.controller?.permissions.includes("screen.view"));
  const canControl = Boolean(state.controller?.permissions.includes("screen.control"));
  if (!canControl) $("#enable-control").checked = false;
  $("#start-screen").disabled = !canView;
  $("#screen-control-option").classList.toggle("hidden", !canControl);
  if (!canView) {
    $("#screen-idle").querySelector("p").textContent = state.controller
      ? "This phone has not been granted screen-view permission. Re-pair with the Windows user's approval to request it."
      : "Pair a phone and request screen permission to use remote viewing.";
    $("#start-screen").textContent = "Screen permission required";
  } else {
    $("#screen-idle").querySelector("p").textContent = "Your Windows computer will display an approval prompt before sharing its screen.";
    $("#start-screen").innerHTML = "Request screen access <span aria-hidden=\"true\">→</span>";
  }
}

async function startScreenSession() {
  const button = $("#start-screen");
  const generation = ++state.screenStartGeneration;
  state.screenStarting = true;
  button.disabled = true;
  button.textContent = "Waiting for Windows approval…";
  try {
    const result = await api("/desktop/session", {
      method: "POST",
      body: JSON.stringify({ enable_control: $("#enable-control").checked }),
    });
    if (generation !== state.screenStartGeneration || !$("#view-screen").classList.contains("active")) {
      await api(`/desktop/session?${new URLSearchParams({ session_id: result.session_id })}`, { method: "DELETE" });
      return;
    }
    state.desktopSession = result;
    $("#screen-idle").classList.add("hidden");
    $("#screen-active").classList.remove("hidden");
    $("#keyboard-controls").classList.add("hidden");
    $("#screen-session-status").textContent = "Waiting for screen";
    state.screenExpiry = setTimeout(() => {
      if (state.desktopSession !== result) return;
      toast("Screen session expired.");
      stopScreenSession(false);
    }, Math.max(0, result.expires_at * 1000 - Date.now()));
    beginScreenPolling();
    toast("Windows approved the screen session.");
  } catch (error) {
    if (generation !== state.screenStartGeneration) return;
    toast(error.message, true);
    button.disabled = false;
    button.textContent = "Request screen access →";
  } finally {
    if (generation === state.screenStartGeneration) state.screenStarting = false;
  }
}

function beginScreenPolling() {
  clearInterval(state.screenTimer);
  refreshScreenFrame();
  state.screenTimer = setInterval(() => {
    if (!document.hidden && state.desktopSession) refreshScreenFrame();
  }, 800);
}

function clearScreenFrame() {
  if (state.imageUrl) URL.revokeObjectURL(state.imageUrl);
  state.imageUrl = null;
  $("#desktop-image").removeAttribute("src");
  $("#screen-loading").classList.remove("hidden");
  $("#keyboard-controls").classList.add("hidden");
}

function interruptScreenFrame() {
  clearScreenFrame();
  $("#screen-loading").textContent = "Waiting for a new frame…";
  $("#screen-session-status").textContent = "Connection interrupted";
}

async function refreshScreenFrame() {
  if (!state.desktopSession || state.framePending) return;
  state.framePending = true;
  const sessionId = state.desktopSession.session_id;
  const controller = new AbortController();
  state.frameController = controller;
  const deadline = setTimeout(() => {
    if (state.frameController !== controller) return;
    controller.abort();
    state.frameController = null;
    state.framePending = false;
    interruptScreenFrame();
  }, 3000);
  const params = new URLSearchParams({ session_id: sessionId, nonce: String(Date.now()) });
  try {
    const response = await fetch(`/api/v1/desktop/snapshot?${params}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      if (controller.signal.aborted || state.desktopSession?.session_id !== sessionId) return;
      if ([401, 403, 409].includes(response.status)) {
        toast(result.detail || "Screen session ended.", true);
        await stopScreenSession(false);
        return;
      }
      throw new Error("Frame unavailable");
    }
    const blob = await response.blob();
    const nextUrl = URL.createObjectURL(blob);
    if (controller.signal.aborted || state.desktopSession?.session_id !== sessionId) {
      URL.revokeObjectURL(nextUrl);
      return;
    }
    const oldUrl = state.imageUrl;
    state.imageUrl = nextUrl;
    $("#desktop-image").src = nextUrl;
    $("#screen-loading").classList.add("hidden");
    const control = state.desktopSession.control_enabled;
    $("#keyboard-controls").classList.toggle("hidden", !control);
    $("#screen-session-status").textContent = control ? "Screen and control active" : "View-only session active";
    if (oldUrl) URL.revokeObjectURL(oldUrl);
  } catch (_) {
    if (!controller.signal.aborted && state.desktopSession?.session_id === sessionId) {
      interruptScreenFrame();
    }
  } finally {
    clearTimeout(deadline);
    if (state.frameController === controller) {
      state.frameController = null;
      state.framePending = false;
    }
  }
}

async function stopScreenSession(showMessage = true) {
  const session = state.desktopSession;
  const starting = state.screenStarting;
  state.screenStartGeneration += 1;
  state.screenStarting = false;
  clearInterval(state.screenTimer);
  state.screenTimer = null;
  clearTimeout(state.screenExpiry);
  state.screenExpiry = null;
  state.desktopSession = null;
  state.frameController?.abort();
  state.frameController = null;
  state.framePending = false;
  clearScreenFrame();
  $("#screen-active").classList.add("hidden");
  $("#screen-idle").classList.remove("hidden");
  $("#screen-loading").textContent = "Waiting for the first frame…";
  $("#start-screen").disabled = !state.controller?.permissions.includes("screen.view");
  $("#start-screen").textContent = "Request screen access →";
  if (session || starting) {
    const query = session ? `?${new URLSearchParams({ session_id: session.session_id })}` : "";
    try { await api(`/desktop/session${query}`, { method: "DELETE" }); } catch (_) {
      if (showMessage) toast("Could not confirm stop. Check the laptop monitor.", true);
      return;
    }
  }
  if (showMessage) toast("Screen session stopped.");
}

async function sendInput(command) {
  if (!state.imageUrl || !state.desktopSession?.control_enabled) return;
  const query = new URLSearchParams({ session_id: state.desktopSession.session_id });
  try {
    await api(`/desktop/input?${query}`, { method: "POST", body: JSON.stringify(command) });
  } catch (error) { toast(error.message, true); }
}

function setupScreenControls() {
  $("#start-screen").addEventListener("click", startScreenSession);
  $("#stop-screen").addEventListener("click", () => stopScreenSession(true));
  $("#desktop-image").addEventListener("click", (event) => {
    if (!state.desktopSession?.control_enabled) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    sendInput({ action: "click", x, y, button: "left" });
  });
  $("#type-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#type-text");
    if (input.value) sendInput({ action: "type", text: input.value });
    input.value = "";
  });
  document.querySelectorAll("[data-key]").forEach((button) => button.addEventListener("click", () => sendInput({ action: "key", key: button.dataset.key })));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (state.desktopSession || state.screenStarting)) stopScreenSession(false);
  });
}

function setupNavigation() {
  document.querySelectorAll(featureButtonSelector).forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      if (button.disabled) return;
      showView(button.dataset.view);
    });
  });
  document.querySelectorAll("[data-route]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      handleRoute(link.dataset.route);
    });
  });
  $("#connect-action").addEventListener("click", continueWithSelectedDevice);
  const leavePairing = () => {
    state.pairingAttempt?.abort();
    showView("devices");
  };
  $("#pair-back").addEventListener("click", leavePairing);
  $("#cancel-pair").addEventListener("click", leavePairing);
  window.addEventListener("hashchange", () => {
    const route = location.hash.slice(1);
    if (route === "pair" && !state.devices.length) {
      state.openPairAfterDiscovery = true;
      refreshDiscovery();
      return;
    }
    if (["discover", "pair", "connection"].includes(route)) handleRoute(route);
    else if (["files", "system", "screen"].includes(route)) showView(route);
    else showView("devices");
  });
  $("#refresh-devices").addEventListener("click", refreshDiscovery);
  $("#refresh-system").addEventListener("click", loadSystem);
}

async function init() {
  $("#pair-form").addEventListener("submit", pairPhone);
  setupPairCodeInputs();
  $("#grant-screen-control").addEventListener("change", (event) => {
    if (event.target.checked) $("#grant-screen-view").checked = true;
  });
  $("#grant-screen-view").addEventListener("change", (event) => {
    if (!event.target.checked) $("#grant-screen-control").checked = false;
  });
  setupNavigation();
  setupPwaInstall();
  setupScreenControls();
  await loadAuthenticatedState();
  const initial = location.hash.slice(1);
  if (initial === "pair") state.openPairAfterDiscovery = true;
  await refreshDiscovery();
  if (state.openPairAfterDiscovery) {
    state.openPairAfterDiscovery = false;
    showView("devices");
  } else if (initial !== "pair" || state.controller || !state.selectedDevice) {
    if (["connection", "settings", "files", "system", "screen"].includes(initial) && state.controller) {
      showView(initial);
    } else if (initial === "pair" && state.controller) {
      showView("settings");
    } else {
      showView("devices");
    }
  }
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("/static/sw.js", { scope: "/" }).catch(() => {});
  }
}

init();
