import {
  send, requireMethod, firestoreGet, firestoreSet,
  getMercadoPagoOrder, orderIsApproved, webhookSignatureIsValid
} from "../../lib/payments.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  try {
    const dataId = String(req.query?.["data.id"] || req.body?.data?.id || "");
    if (!dataId || !webhookSignatureIsValid(req, dataId)) {
      return send(res, 401, { error: "Firma de notificación no válida." });
    }

    const payment = await firestoreGet("pagos", dataId);
    if (!payment) return send(res, 200, { received: true });

    const order = await getMercadoPagoOrder(dataId);
    if (order.external_reference !== payment.externalReference) {
      return send(res, 409, { error: "La referencia de la order no coincide." });
    }

    const approved = orderIsApproved(order, Number(payment.amount));
    const status = approved
      ? "approved"
      : ["canceled", "expired", "failed"].includes(order.status)
        ? "rejected"
        : "pending";
    const updatedAt = new Date().toISOString();

    await firestoreSet("pagos", dataId, {
      status,
      orderStatus: order.status || "unknown",
      statusDetail: order.status_detail || "",
      updatedAt
    });
    const solicitud = await firestoreGet("solicitudes", payment.solicitudId);
    if (solicitud && solicitud.payment?.orderId === dataId) {
      await firestoreSet("solicitudes", payment.solicitudId, {
        payment: { ...solicitud.payment, status, updatedAt }
      });
    }
    return send(res, 200, { received: true });
  } catch (error) {
    console.error("Webhook FIXIA:", error);
    return send(res, 500, { error: "No se pudo procesar la notificación." });
  }
}
