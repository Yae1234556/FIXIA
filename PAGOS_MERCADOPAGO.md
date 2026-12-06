# Integración de pagos FIXIA (solo pruebas)

Esta rama añade Checkout Pro mediante Orders API. No procesa pagos reales y no transfiere dinero al trabajador. El reparto 91 % / 9 % se muestra como cálculo informativo.

## Variables privadas en Vercel

Configura estas variables en Project → Settings → Environment Variables. No las publiques en GitHub ni las pegues en el chat.

- \`MP_ACCESS_TOKEN\`: Access Token de prueba de Mercado Pago. Debe comenzar con \`TEST-\`.
- \`MP_WEBHOOK_SECRET\`: firma secreta de Webhooks del entorno de prueba de la aplicación de Mercado Pago.
- \`FIREBASE_PROJECT_ID\`: \`fixia-5e65f\`.
- \`FIREBASE_WEB_API_KEY\`: API Key web del proyecto Firebase (la misma que usa la configuración pública de Firebase).
- \`FIREBASE_SERVICE_ACCOUNT_EMAIL\`: correo de una cuenta de servicio de Google Cloud con permiso **Cloud Datastore User** en el proyecto.
- \`FIREBASE_PRIVATE_KEY\`: clave privada PEM de esa cuenta de servicio. En Vercel, pégala conservando los saltos de línea o usando \`\\n\`.
- \`FIXIA_BASE_URL\`: \`https://fixia-eight.vercel.app\`.

La cuenta de servicio se crea desde Google Cloud / Firebase. No uses una clave de propietario del proyecto; asigna solo el rol necesario para leer y actualizar documentos de Firestore. La clave privada debe quedar únicamente como variable privada de Vercel.

## Configuración de Mercado Pago

Primero abre el Pull Request y espera a que Vercel genere la vista previa. Usa ese dominio tanto en `FIXIA_BASE_URL` como en la URL del Webhook.

1. Abre tu aplicación FIXIA en Mercado Pago Developers.
2. Copia el Access Token de prueba, no el de producción.
3. En Webhooks, selecciona el entorno **Prueba** y el evento **Order**.
4. Configura esta URL: \`https://fixia-eight.vercel.app/api/payments/webhook\`.
5. Guarda y copia la firma secreta del entorno de prueba a \`MP_WEBHOOK_SECRET\`.

## Flujo implementado

1. Antes de finalizar, el trabajador registra el monto que acordó con el cliente.
2. El trabajador marca el servicio como terminado y FIXIA guarda ese monto.
3. El cliente crea una order de prueba por el monto registrado.
3. FIXIA redirige a \`checkout_url\` de Mercado Pago.
4. Al volver, el cliente pulsa **Verificar pago**. El servidor consulta la order directamente a Mercado Pago.
5. Solo si el importe coincide y la transacción figura como procesada y acreditada, FIXIA permite confirmar el servicio.
6. El webhook firmado actualiza el registro cuando Mercado Pago notifica cambios.

## Endpoints

- \`POST /api/payments/create\`: crea una order de prueba.
- \`POST /api/payments/status\`: consulta y valida el estado de la order.
- \`POST /api/payments/confirm\`: confirma el servicio solo con pago aprobado.
- \`POST /api/payments/webhook\`: recibe notificaciones firmadas.

## Antes de habilitarlo

- Añade las variables de entorno en Vercel y vuelve a desplegar.
- Configura el webhook de prueba en Mercado Pago.
- Prueba con cuentas y medios de pago de prueba de Mercado Pago.
- No cambies el Access Token a producción ni anuncies pagos reales.
- Los porcentajes 91/9 son ilustrativos. Este código no realiza split payments ni transfiere fondos.
