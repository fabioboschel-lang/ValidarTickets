const title = document.getElementById("scanner-title");
const reader = document.getElementById("reader");
const status = document.getElementById("scanner-status");
const detail = document.getElementById("scanner-detail");
const action = document.getElementById("scanner-action");
let reloadRequired = false;
const eventid = new URLSearchParams(location.search).get("evento");
const key = new URLSearchParams(location.hash.slice(1)).get("clave");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const endpoint = "https://qexgbswdbwlpydolpcll.supabase.co/functions/v1/validate-ticket";
async function request(action, qr_token) {
  const response = await fetch(endpoint, {
    method: "POST", headers: {"Content-Type":"application/json","apikey":"sb_publishable_3Vo6VOuDzVbN5355c9HeDA_1YwQPR6l"},
    body: JSON.stringify({action,eventid,key,qr_token}), cache:"no-store", referrerPolicy:"no-referrer"
  });
  const result = await response.json();
  if (!response.ok && result.status !== "unauthorized") throw new Error("No se pudo verificar");
  return result;
}
async function initialize() {
  status.removeAttribute("data-result");
  if (!eventid || !/^[1-9][0-9]{0,18}$/.test(eventid) || !key || !uuid.test(key)) {
    updateStatus("Enlace de escaneo inválido.", "Solicitá un enlace autorizado al organizador.");
    return;
  }
  try {
    const result = await request("check");
    if (result.status !== "ready") {
      updateStatus("Acceso no autorizado.", "Solicitá un enlace vigente al organizador.");
      return;
    }
    await startCamera();
  } catch {
    updateStatus("No se pudo verificar el acceso.", "Revisá la conexión.", "Reintentar");
  }
}

function setAction(label = "") {
  if (!label && document.activeElement === action) title.focus();
  action.textContent = label;
  action.hidden = !label;
}

function updateStatus(message, explanation = "", buttonLabel = "") {
  status.textContent = message;
  detail.textContent = explanation;
  detail.hidden = !explanation;
  setAction(buttonLabel);
}

function loadReader() {
  if (globalThis.Html5Qrcode) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://unpkg.com/html5-qrcode@2.3.9/html5-qrcode.min.js";
    script.integrity = "sha384-8GEJdirt7OvFgxhruTRoBm/DjHR65UAExCYejP7ePTa5Pk+iF2/UNJdpS4sZvmLj";
    script.crossOrigin = "anonymous";
    const onFailure = () => {
      script.remove();
      reject(new Error("El lector de códigos QR no se cargó"));
    };
    script.addEventListener("load", () => {
      if (globalThis.Html5Qrcode) resolve();
      else onFailure();
    }, { once: true });
    script.addEventListener("error", onFailure, { once: true });
    document.head.append(script);
  });
}

function cameraHint(error) {
  const reason = String(error);
  if (/NotAllowedError|PermissionDeniedError|SecurityError/.test(reason)) {
    return "Habilitá el acceso a la cámara en el navegador y reintentá.";
  }
  if (/NotFoundError|DevicesNotFoundError/.test(reason)) {
    return "Conectá una cámara y reintentá.";
  }
  if (/NotReadableError|TrackStartError|AbortError/.test(reason)) {
    return "Cerrá otras aplicaciones que estén usando la cámara y reintentá.";
  }
  return "Revisá los permisos de cámara del navegador y reintentá.";
}

async function finishScan(camera, decodedText) {
  updateStatus("Verificando entrada…");
  try { await camera.stop(); } catch { reloadRequired = true; }
  try {
    const qr = decodedText.trim();
    const result = uuid.test(qr) ? await request("validate", qr) : {status:"invalid_qr"};
    const messages = {
      valid: ["Entrada válida", result.tipo || "Ingreso registrado.", "valid"],
      used: ["Entrada ya utilizada", "No permitas un segundo ingreso.", "invalid"],
      wrong_event: ["Pertenece a otro evento", "", "invalid"],
      unpaid: ["Entrada no habilitada", "Pago no confirmado.", "invalid"],
      not_found: ["Entrada inexistente", "", "invalid"],
      invalid_qr: ["Código QR inválido", "", "invalid"],
      unauthorized: ["Acceso no autorizado", "Solicitá un enlace vigente.", "invalid"]
    };
    const message = messages[result.status] || ["No se pudo verificar", "No autorices el ingreso sin confirmación.", "error"];
    status.dataset.result = message[2];
    updateStatus(message[0], message[1], result.status === "unauthorized" ? "" : reloadRequired ? "Recargar página" : "Escanear otro código");
  } catch {
    status.dataset.result = "error";
    updateStatus("No se pudo verificar", "No autorices el ingreso sin confirmación.", reloadRequired ? "Recargar página" : "Escanear otro código");
  }
}

async function startCamera() {
  if (!window.isSecureContext) {
    updateStatus("La cámara necesita una conexión segura.", "Abrí esta página desde una dirección HTTPS.");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    updateStatus("La cámara no está disponible.", "Abrí esta página en un navegador compatible con el acceso a la cámara.");
    return;
  }

  updateStatus("Cargando el lector de códigos QR…");
  try {
    await loadReader();
  } catch {
    updateStatus("No se pudo cargar el lector de códigos QR.", "Revisá tu conexión a internet y reintentá.", "Reintentar");
    return;
  }

  updateStatus("Solicitando acceso a la cámara…");
  const cameraReady = () => updateStatus("Apuntá la cámara al código QR de la entrada.");
  reader.addEventListener("playing", cameraReady, { capture: true, once: true });
  try {
    const camera = new globalThis.Html5Qrcode(reader.id, {
      formatsToSupport: [globalThis.Html5QrcodeSupportedFormats.QR_CODE]
    });
    let detected = false;
    let started = false;
    let scannedText = "";
    await camera.start({ facingMode: "environment" }, { fps: 10 }, (decodedText) => {
      if (detected) return;
      detected = true;
      scannedText = decodedText;
      if (started) void finishScan(camera, scannedText);
    }, () => {});
    started = true;
    if (detected) await finishScan(camera, scannedText);
  } catch (error) {
    reader.removeEventListener("playing", cameraReady, true);
    updateStatus("No se pudo iniciar la cámara.", cameraHint(error), "Reintentar");
  }
}

action.addEventListener("click", () => {
  if (action.hidden) return;
  if (reloadRequired) window.location.reload();
  else void initialize();
});

void initialize();
