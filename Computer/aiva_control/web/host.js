"use strict";

const statusNode = document.querySelector("#host-status");
const detailsNode = document.querySelector("#host-details");
const stopButton = document.querySelector("#host-stop");
const codeButton = document.querySelector("#host-create-code");
const pairingMessage = document.querySelector("#host-pairing-message");
let renderedPairing;

async function localApi(path, method = "GET", body) {
  const headers = { "X-AIVA-Local": "1" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`/api/v1/local${path}`, { method, headers, cache: "no-store", body: JSON.stringify(body) });
  if (!response.ok) throw new Error("The local AIVA request failed. Refresh the monitor and try again.");
  if (response.status !== 204) return response.json();
}

function formatTime(value) {
  return new Date(Number(value) * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

async function refresh() {
  try {
    const session = await localApi("/desktop/status");
    detailsNode.replaceChildren();
    if (!session.active) {
      statusNode.className = "notice notice-info";
      statusNode.textContent = session.pending ? "A screen request is awaiting Windows approval." : "No screen session is active.";
      detailsNode.classList.add("hidden");
      stopButton.classList.toggle("hidden", !session.pending);
      return;
    }
    statusNode.className = "notice notice-warning";
    statusNode.textContent = "A paired controller currently has access to this Windows screen.";
    for (const [label, value] of [
      ["Controller", session.controller_name],
      ["Access", session.control_enabled ? "Screen, mouse and keyboard" : "Screen view only"],
      ["Session expiry", formatTime(session.expires_at)],
    ]) {
      const cell = document.createElement("div");
      cell.className = "detail-cell";
      const name = document.createElement("span");
      name.className = "label";
      name.textContent = label;
      const detail = document.createElement("span");
      detail.className = "value";
      detail.textContent = value;
      cell.append(name, detail);
      detailsNode.append(cell);
    }
    detailsNode.classList.remove("hidden");
    stopButton.classList.remove("hidden");
  } catch (error) {
    statusNode.className = "notice notice-error";
    statusNode.textContent = error.message;
  }
}

stopButton.addEventListener("click", async () => {
  stopButton.disabled = true;
  try {
    await localApi("/desktop/stop", "POST");
    await refresh();
  } catch (error) {
    statusNode.className = "notice notice-error";
    statusNode.textContent = error.message;
  } finally {
    stopButton.disabled = false;
  }
});

function actionButton(label, style, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button button-${style}`;
  button.textContent = label;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await action();
      await refreshPairing();
    } catch (error) {
      pairingMessage.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

async function refreshPairing() {
  try {
    const { pending, controllers } = await localApi("/pairing");
    const fingerprint = JSON.stringify([pending, controllers.map(({ id, name }) => [id, name])]);
    if (fingerprint === renderedPairing) return;
    renderedPairing = fingerprint;
    const panel = document.querySelector("#host-pending");
    const list = document.querySelector("#host-controllers");
    panel.replaceChildren();
    list.replaceChildren();
    if (pending) {
      const request = document.createElement("p");
      request.textContent = pending.approved
        ? `Approved ${pending.name}. Waiting for the phone to finish pairing.`
        : `${pending.name} requests ${pending.permissions.join(", ") || "no additional permissions"}.`;
      panel.append(request);
      const decide = (approve) => async () => {
        await localApi(`/pairing/${pending.id}/decision`, "POST", { approve });
        pairingMessage.textContent = approve ? "Pairing approved." : "Pairing declined.";
      };
      const actions = document.createElement("div");
      actions.className = "action-row";
      if (!pending.approved) actions.append(actionButton("Approve", "primary", decide(true)));
      actions.append(actionButton("Decline", "danger", decide(false)));
      panel.append(actions);
    }
    if (!controllers.length) list.textContent = "No paired phones.";
    for (const controller of controllers) {
      const row = document.createElement("div");
      row.className = "controller-row";
      const name = document.createElement("span");
      name.textContent = controller.name;
      row.append(name, actionButton("Revoke", "danger", async () => {
        if (!confirm(`Revoke access for ${controller.name}?`)) return;
        await localApi(`/controllers/${encodeURIComponent(controller.id)}`, "DELETE");
        pairingMessage.textContent = "Phone access revoked.";
      }));
      list.append(row);
    }
  } catch (error) {
    pairingMessage.textContent = error.message;
  }
}

let codeExpiry;
codeButton.addEventListener("click", async () => {
  codeButton.disabled = true;
  try {
    const { code, expires_in_seconds } = await localApi("/pairing/code", "POST");
    clearTimeout(codeExpiry);
    const message = `Pairing code: ${code} · Expires in ${Math.ceil(expires_in_seconds / 60)} minutes.`;
    pairingMessage.textContent = message;
    codeExpiry = setTimeout(() => {
      if (pairingMessage.textContent === message) pairingMessage.textContent = "The pairing code expired.";
    }, expires_in_seconds * 1000);
    await refreshPairing();
  } catch (error) {
    pairingMessage.textContent = error.message;
  } finally {
    codeButton.disabled = false;
  }
});

refresh();
refreshPairing();
setInterval(refresh, 2000);
setInterval(refreshPairing, 2000);
