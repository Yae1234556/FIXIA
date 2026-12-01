const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineString } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

initializeApp();

// Configura este parámetro durante el despliegue con el UID del propietario.
// Nunca pongas el UID ni credenciales administrativas en el frontend.
const ADMIN_UID = defineString("FIXIA_ADMIN_UID");

exports.claimFixiaAdmin = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  const configuredAdminUid = ADMIN_UID.value();
  if (!configuredAdminUid || request.auth.uid !== configuredAdminUid) {
    throw new HttpsError("permission-denied", "Esta cuenta no está autorizada para ser administradora.");
  }

  const auth = getAuth();
  const user = await auth.getUser(request.auth.uid);
  const existingClaims = user.customClaims || {};

  await auth.setCustomUserClaims(request.auth.uid, {
    ...existingClaims,
    admin: true
  });

  return {
    success: true,
    message: "Permiso de administrador asignado. Vuelve a iniciar sesión para actualizar tu token."
  };
});
