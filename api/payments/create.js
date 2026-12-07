import crypto from "node:crypto";
import {
  send, requireMethod, verifyFirebaseUser, firestoreGet, firestoreSet
} from "../../lib/payments.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  try {
    const user = await verifyFirebaseUser(req);
    const { solicitudId } = req.body || {};

    if (typeof solicitudId !== "string" || !/^[A-Za-z0-9_-]{10,150}$/.test(solicitudId)) {
      return send(res, 400, { error: "Solicitud no válida." });
    }
    const solicitud = await firestoreGet("solicitudes", solicitudId);
    if (!solicitud || solicitud.clientUid !== user.uid) {
      return send(res, 404, { error: "No encontramos una solicitud de tu cuenta." });
    }
    if (solicitud.status !== "completada") {
      return send(res, 409, { error: "El trabajador todavía no ha marcado el servicio como terminado." });
    }
    const precio = Number(solicitud.serviceAmount);
    if (!Number.isFinite(precio) || precio < 1 || precio > 10000) {
      return send(res, 409, { error: "El trabajador todavía no ha registrado un monto válido para este servicio." });
    }
    if (solicitud.payment?.status === "approved") {
      return send(res, 409, { error: "Este servicio ya tiene un pago aprobado." });
    }

    const accessToken = process.env.MP_ACCESS_TOKEN || "";
    const paymentEnvironment = (process.env.MP_ENVIRONMENT || "").toLowerCase();
    // Mercado Pago's current test credentials for Checkout Pro/Orders use APP_USR,
    // so the token prefix alone cannot distinguish test from production.
    // Require an explicit environment flag and instruct the operator to copy
    // the token while the Mercado Pago dashboard is set to "Prueba".
    if (!accessToken || paymentEnvironment !== "test") {
      return send(res, 503, {
        error: "La integración está protegida para pruebas. Configura MP_ENVIRONMENT=test y usa el Access Token de prueba de Mercado Pago."
      });
    }

    const siteUrl = (process.env.FIXIA_BASE_URL || "").replace(/\/+$/, "");
    if (!siteUrl.startsWith("https://")) {
      return send(res, 503, { error: "Configura FIXIA_BASE_URL con la URL HTTPS de la vista previa de Vercel." });
    }
    const reference = "FIXIA-" + solicitudId + "-" + crypto.randomUUID();
    const amountText = precio.toFixed(2);
    const orderPayload = {
      type: "online",
      processing_mode: "manual",
      total_amount: amountText,
      external_reference: reference,
      description: "Servicio FIXIA: " + String(solicitud.title || "Servicio").slice(0, 180),
      payer: { email: user.email },
      items: [{
        title: String(solicitud.title || "Servicio FIXIA").slice(0, 180),
        quantity: 1,
        unit_price: amountText
      }],
      config: {
        online: {
          success_url: siteUrl + "/?pago=retorno",
          failure_url: siteUrl + "/?pago=retorno",
          pending_url: siteUrl + "/?pago=retorno",
          auto_return: "approved"
        }
      }
    };

    const mpResponse = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
        "X-Idempotency-Key": crypto.randomUUID()
      },
      body: JSON.stringify(orderPayload)
    });
    const order = await mpResponse.json();
    if (!mpResponse.ok || !order.id || !order.checkout_url) {
      console.error("Mercado Pago create order:", order);
      return send(res, 502, { error: "Mercado Pago no pudo crear el pago de prueba. Revisa la configuración de la aplicación." });
    }

    const payment = {
      orderId: order.id,
      externalReference: reference,
      status: "pending",
      amount: precio,
      currency: order.currency || "PEN",
      clientUid: user.uid,
      workerUid: solicitud.workerUid || "",
      solicitudId,
      createdAt: new Date().toISOString(),
      provider: "mercadopago",
      environment: "test"
    };

    await firestoreSet("pagos", order.id, payment);
    await firestoreSet("solicitudes", solicitudId, {
      payment: {
        orderId: order.id,
        status: "pending",
        amount: precio,
        currency: payment.currency,
        provider: "mercadopago",
        updatedAt: new Date().toISOString()
      }
    });

    return send(res, 200, { checkoutUrl: order.checkout_url, orderId: order.id });
  } catch (error) {
    console.error("Error creando pago FIXIA:", error);
    return send(res, 500, { error: error.message || "No se pudo iniciar el pago." });
  }
}
