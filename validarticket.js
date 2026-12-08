const title = document.getElementById("scanner-title");
const reader = document.getElementById("reader");
const status = document.getElementById("scanner-status");
const detail = document.getElementById("scanner-detail");
const action = document.getElementById("scanner-action");
let reloadRequired = false;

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

async function finishScan(camera) {
  updateStatus("Código QR leído.", "La validez de la entrada se confirma por separado.");
  try {
    await camera.stop();
    setAction("Escanear otro código");
  } catch {
    reloadRequired = true;
    updateStatus("Código QR leído.", "Recargá la página para volver a usar la cámara.", "Recargar página");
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
    await camera.start({ facingMode: "environment" }, { fps: 10 }, () => {
      if (detected) return;
      detected = true;
      if (started) void finishScan(camera);
    }, () => {});
    started = true;
    if (detected) await finishScan(camera);
  } catch (error) {
    reader.removeEventListener("playing", cameraReady, true);
    updateStatus("No se pudo iniciar la cámara.", cameraHint(error), "Reintentar");
  }
}

action.addEventListener("click", () => {
  if (action.hidden) return;
  if (reloadRequired) window.location.reload();
  else void startCamera();
});

void startCamera();
