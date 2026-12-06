import {
  send, requireMethod, verifyFirebaseUser, firestoreGet, firestoreSet
} from "../../lib/payments.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  try {
    const user = await verifyFirebaseUser(req);
    const { solicitudId, amount } = req.body || {};
    const precio = Number(amount);

    if (typeof solicitudId !== "string") {
      return send(res, 400, { error: "Solicitud no válida." });
    }
    if (!Number.isFinite(precio) || precio < 1 || precio > 10000) {
      return send(res, 400, { error: "Registra un monto entre S/ 1 y S/ 10 000." });
    }

    const solicitud = await firestoreGet("solicitudes", solicitudId);
    if (!solicitud || solicitud.workerUid !== user.uid) {
      return send(res, 404, { error: "No encontramos un trabajo asignado a tu cuenta." });
    }
    if (solicitud.status !== "aceptada") {
      return send(res, 409, { error: "Este trabajo ya cambió de estado." });
    }

    await firestoreSet("solicitudes", solicitudId, {
      status: "pendiente_confirmacion",
      serviceAmount: precio,
      workerFinishedAt: new Date().toISOString()
    });
    return send(res, 200, { success: true, amount: precio });
  } catch (error) {
    console.error("Error finalizando trabajo FIXIA:", error);
    return send(res, 500, { error: error.message || "No se pudo finalizar el servicio." });
  }
}
