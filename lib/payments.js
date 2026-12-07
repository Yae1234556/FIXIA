import crypto from "node:crypto";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "fixia-5e65f";
let cachedAccessToken = null;
let tokenExpiresAt = 0;

export function send(res, status, body) {
  res.status(status).json(body);
}

export function requireMethod(req, res, method) {
  if (req.method !== method) {
    send(res, 405, { error: "Método no permitido." });
    return false;
  }
  return true;
}

export async function verifyFirebaseUser(req) {
  const authorization = req.headers.authorization || "";
  const idToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  const firebaseWebApiKey = process.env.FIREBASE_WEB_API_KEY || "AIzaSyB2AP9qXTG94V6US8ghdC4iqxuDy1zZNrg";
  if (!idToken || !firebaseWebApiKey) {
    throw new Error("Sesión no válida o configuración incompleta.");
  }

  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent(firebaseWebApiKey),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  const data = await response.json();
  const user = data.users && data.users[0];
  if (!response.ok || !user || user.localId == null) {
    throw new Error("La sesión de Firebase no es válida.");
  }
  return { uid: user.localId, email: user.email || "" };
}

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

async function googleAccessToken() {
  if (cachedAccessToken && Date.now() < tokenExpiresAt - 60000) {
    return cachedAccessToken;
  }

  const email = process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!email || !privateKey || !PROJECT_ID) {
    throw new Error("Faltan las credenciales privadas de Firebase en Vercel.");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(JSON.stringify({
    iss: email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claim;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + "." + signer.sign(privateKey, "base64url");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error("No se pudo autenticar el servidor con Firebase.");
  }
  cachedAccessToken = data.access_token;
  tokenExpiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  return cachedAccessToken;
}

function firestoreUrl(path) {
  return "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + path;
}

function decodeValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeValue);
  return null;
}

function decodeFields(fields) {
  return Object.fromEntries(
    Object.entries(fields || {}).map(([key, value]) => [key, decodeValue(value)])
  );
}

function encodeValue(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeValue) } };
  }
  if (typeof value === "object") {
    return { mapValue: { fields: encodeFields(value) } };
  }
  throw new Error("Tipo de dato no compatible con Firestore.");
}

function encodeFields(fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, encodeValue(value)])
  );
}

export async function firestoreGet(collection, id) {
  const token = await googleAccessToken();
  const response = await fetch(
    firestoreUrl(encodeURIComponent(collection) + "/" + encodeURIComponent(id)),
    { headers: { Authorization: "Bearer " + token } }
  );
  if (response.status === 404) return null;
  const data = await response.json();
  if (!response.ok) throw new Error("No se pudo consultar Firestore.");
  return { id, ...decodeFields(data.fields || {}) };
}

export async function firestoreSet(collection, id, fields) {
  const token = await googleAccessToken();
  const names = Object.keys(fields);
  const mask = names.map(name => "updateMask.fieldPaths=" + encodeURIComponent(name)).join("&");
  const url = firestoreUrl(
    encodeURIComponent(collection) + "/" + encodeURIComponent(id)
  ) + (mask ? "?" + mask : "");
  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ fields: encodeFields(fields) })
  });
  const data = await response.json();
  if (!response.ok) {
    console.error("Firestore REST error:", data);
    throw new Error("No se pudo guardar el registro del pago.");
  }
  return data;
}

export async function getMercadoPagoOrder(orderId) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new Error("Falta MP_ACCESS_TOKEN en las variables de Vercel.");
  const response = await fetch(
    "https://api.mercadopago.com/v1/orders/" + encodeURIComponent(orderId),
    { headers: { Authorization: "Bearer " + token } }
  );
  const data = await response.json();
  if (!response.ok) {
    console.error("Mercado Pago order lookup:", data);
    throw new Error("No se pudo verificar el pago en Mercado Pago.");
  }
  return data;
}

export function orderIsApproved(order, expectedAmount) {
  const paid = Number(order.total_paid_amount || 0);
  const total = Number(order.total_amount || 0);
  const amountMatches =
    Math.round(paid * 100) === Math.round(expectedAmount * 100) &&
    Math.round(total * 100) === Math.round(expectedAmount * 100);
  const paymentRows = order.transactions?.payments || [];
  const accredited = paymentRows.some(payment =>
    payment.status === "processed" &&
    payment.status_detail === "accredited"
  );
  return order.status === "processed" && amountMatches && accredited;
}

export function webhookSignatureIsValid(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  const signature = req.headers["x-signature"] || "";
  const requestId = req.headers["x-request-id"] || "";
  if (!secret || !signature || !requestId || !dataId) return false;

  const parts = Object.fromEntries(
    signature.split(",").map(part => {
      const index = part.indexOf("=");
      return index < 0 ? [part.trim(), ""] : [
        part.slice(0, index).trim(),
        part.slice(index + 1).trim()
      ];
    })
  );
  if (!parts.ts || !parts.v1) return false;

  const manifest = "id:" + String(dataId).toLowerCase() +
    ";request-id:" + requestId + ";ts:" + parts.ts + ";";
  const expected = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  const actualBuffer = Buffer.from(parts.v1, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return actualBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}
