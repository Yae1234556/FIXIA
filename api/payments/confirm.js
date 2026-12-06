import {
  send, requireMethod, verifyFirebaseUser, firestoreGet, firestoreSet,
  getMercadoPagoOrder, orderIsApproved
} from "../../lib/payments.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  try {
    const user = await verifyFirebaseUser(req);
    const { solicitudId } = req.body || {};
    if (typeof solicitudId !== "string") {
      return send(res, 400, { error: "Solicitud no válida." });
    }

    const solicitud = await firestoreGet("solicitudes", solicitudId);
    if (!solicitud || solicitud.clientUid !== user.uid) {
      return send(res, 404, { error: "No encontramos una solicitud de tu cuenta." });
    }
    if (solicitud.status !== "pendiente_confirmacion") {
      return send(res, 409, { error: "El servicio ya cambió de estado." });
    }
    if (solicitud.payment?.status !== "approved" || !solicitud.payment?.orderId) {
      return send(res, 409, { error: "Primero debes completar y verificar el pago." });
    }

    const payment = await firestoreGet("pagos", solicitud.payment.orderId);
    if (!payment || payment.clientUid !== user.uid ||
        payment.solicitudId !== solicitudId || payment.status !== "approved") {
      return send(res, 403, { error: "No se encontró un pago aprobado para este servicio." });
    }

    const order = await getMercadoPagoOrder(payment.orderId);
    if (order.external_reference !== payment.externalReference ||
        !orderIsApproved(order, Number(payment.amount))) {
      const updatedAt = new Date().toISOString();
      await firestoreSet("pagos", payment.orderId, {
        status: "pending",
        orderStatus: order.status || "unknown",
        statusDetail: order.status_detail || "",
        updatedAt
      });
      await firestoreSet("solicitudes", solicitudId, {
        payment: { ...solicitud.payment, status: "pending", updatedAt }
      });
      return send(res, 409, { error: "Mercado Pago ya no muestra este pago como aprobado. Verifica el estado antes de continuar." });
    }

    await firestoreSet("solicitudes", solicitudId, {
      status: "completada",
      clientConfirmedAt: new Date().toISOString()
    });
    return send(res, 200, { success: true });
  } catch (error) {
    console.error("Error confirmando servicio FIXIA:", error);
    return send(res, 500, { error: error.message || "No se pudo confirmar el servicio." });
  }
}
