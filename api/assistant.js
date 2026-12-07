const WINDOW_MS = 60_000;
const MAX_REQUESTS = 18;
const requestsByIp = new Map();

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  return (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "unknown");
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { error: "Método no permitido." });
  }

  if (!isSameOrigin(req)) {
    return send(res, 403, { error: "Origen no permitido." });
  }

  const ip = getClientIp(req);
  const now = Date.now();
  const current = requestsByIp.get(ip);
  if (current && now - current.startedAt < WINDOW_MS && current.count >= MAX_REQUESTS) {
    return send(res, 429, { error: "Se alcanzó el límite temporal. Inténtalo más tarde." });
  }
  if (!current || now - current.startedAt >= WINDOW_MS) {
    requestsByIp.set(ip, { startedAt: now, count: 1 });
  } else {
    current.count += 1;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return send(res, 503, { error: "El asistente con IA todavía no está configurado." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }

  const messages = Array.isArray(body?.messages) ? body.messages.slice(-8) : [];
  if (!messages.length || messages.some(message =>
    !message || !["user", "assistant"].includes(message.role) ||
    typeof message.content !== "string" || message.content.length > 1200
  )) {
    return send(res, 400, { error: "El mensaje no tiene un formato válido." });
  }

  const workers = Array.isArray(body?.workers) ? body.workers.slice(0, 20) : [];
  const safeWorkers = workers.map((worker, index) => ({
    name: "Perfil " + (index + 1),
    specialty: String(worker?.specialty || "").slice(0, 60)
  }));

  const transcript = messages.map(message =>
    (message.role === "user" ? "CLIENTE" : "FIXIA AI") + ": " + message.content
  ).join("\n");

  const prompt = [
    "Eres FIXIA AI, el asistente de orientación de una plataforma peruana que conecta clientes con trabajadores independientes para servicios del hogar.",
    "Responde en español sencillo, de forma breve, amable y práctica.",
    "Tu tarea es entender el problema, orientar sobre la categoría adecuada y ayudar a comparar únicamente los perfiles que aparecen en la lista proporcionada.",
    "Categorías disponibles: Electricidad, Gasfitería, Carpintería, Computación, Limpieza y Albañilería.",
    "No inventes trabajadores, precios, calificaciones, disponibilidad, certificaciones ni verificaciones de identidad.",
    "Los perfiles pueden ser ejemplos demostrativos. Nunca afirmes que un trabajador está verificado o recomendado por una autoridad.",
    "Si no hay un perfil adecuado en la lista, dilo con claridad y sugiere buscar o registrarse cuando corresponda.",
    "No pidas DNI, contraseñas, datos bancarios, dirección exacta ni teléfonos. Recomienda compartir datos de contacto solo dentro del flujo seguro de FIXIA.",
    "En problemas eléctricos, no indiques abrir tableros, manipular cables ni hacer reparaciones. Recomienda alejarse, cortar la energía solo si es seguro y contactar a un profesional.",
    "Ante olor a gas o fuga, recomienda no encender interruptores ni llamas, salir del lugar y contactar a los servicios de emergencia o proveedor de gas.",
    "No des instrucciones para trabajos peligrosos. Si hay riesgo inmediato, prioriza la seguridad y pide ayuda profesional.",
    "Perfiles visibles en la página (solo se comparte la especialidad, sin nombres ni ubicaciones). Perfil 1 corresponde a la primera tarjeta visible, Perfil 2 a la segunda, y así sucesivamente. Pueden ser ejemplos demostrativos:",
    JSON.stringify(safeWorkers),
    "Conversación:",
    transcript,
    "Responde solo al último mensaje y conserva el contexto de la conversación."
  ].join("\n\n");

  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        input: prompt
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status === 429 ? 429 : 502;
      return send(res, status, {
        error: response.status === 429
          ? "Gemini alcanzó su límite gratuito por ahora."
          : "No se pudo conectar con Gemini en este momento."
      });
    }

    const answer = (data.steps || [])
      .filter(step => step.type === "model_output")
      .flatMap(step => step.content || [])
      .filter(part => part.type === "text" && typeof part.text === "string")
      .map(part => part.text)
      .join("\n")
      .trim();

    if (!answer) {
      return send(res, 502, { error: "Gemini no devolvió una respuesta de texto." });
    }

    return send(res, 200, { answer });
  } catch (error) {
    console.error("FIXIA AI error:", error);
    return send(res, 502, { error: "No se pudo conectar con el asistente." });
  }
};
