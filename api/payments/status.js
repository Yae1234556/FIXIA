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
    const paymentInfo = solicitud.payment;
    if (!paymentInfo?.orderId) {
      return send(res, 404, { error: "Todavía no existe un intento de pago para este servicio." });
    }

    const payment = await firestoreGet("pagos", paymentInfo.orderId);
    if (!payment || payment.clientUid !== user.uid || payment.solicitudId !== solicitudId) {
      return send(res, 403, { error: "No se pudo validar el registro del pago." });
    }

    const order = await getMercadoPagoOrder(payment.orderId);
    if (order.external_reference !== payment.externalReference) {
      return send(res, 409, { error: "La referencia del pago no coincide con FIXIA." });
    }

    const approved = orderIsApproved(order, Number(payment.amount));
    const status = approved
      ? "approved"
      : ["canceled", "expired", "failed"].includes(order.status)
        ? "rejected"
        : "pending";

    const updatedAt = new Date().toISOString();
    const update = {
      status,
      orderStatus: order.status || "unknown",
      statusDetail: order.status_detail || "",
      updatedAt
    };
    await firestoreSet("pagos", payment.orderId, update);
    await firestoreSet("solicitudes", solicitudId, {
      payment: {
        ...paymentInfo,
        status,
        updatedAt
      }
    });

    return send(res, 200, {
      status,
      amount: Number(payment.amount),
      currency: payment.currency || "PEN",
      workerShare: Number((Number(payment.amount) * 0.91).toFixed(2)),
      fixiaShare: Number((Number(payment.amount) * 0.09).toFixed(2)),
      checkoutUrl: status === "pending" ? (order.checkout_url || "") : ""
    });
  } catch (error) {
    console.error("Error verificando pago FIXIA:", error);
    return send(res, 500, { error: error.message || "No se pudo verificar el pago." });
  }
}
