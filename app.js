import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  deleteDoc,
  getDoc,
  writeBatch,
  collection,
  getDocs,
  addDoc,
  onSnapshot,
  orderBy,
  limit,
  serverTimestamp,
  setDoc,
  query,
  where,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

/* CUENTA ADMINISTRADORA ÚNICA */
const FIXIA_ADMIN_UID = "6UQ8oMA8DJcyllZeSUAR2Qhvxqd2";
const esCuentaAdmin = (user = auth.currentUser) => Boolean(user && user.uid === FIXIA_ADMIN_UID);

/* CONFIGURACIÓN DE FIREBASE */
const firebaseConfig = {
  apiKey: "AIzaSyB2AP9qXTG94V6US8ghdC4iqxuDy1zZNrg",
  authDomain: "fixia-5e65f.firebaseapp.com",
  projectId: "fixia-5e65f",
  storageBucket: "fixia-5e65f.firebasestorage.app",
  messagingSenderId: "822896360390",
  appId: "1:822896360390:web:c03171019fa81dc60f10c7"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const CLOUDINARY_CLOUD_NAME = "TU_CLOUD_NAME";
const CLOUDINARY_UPLOAD_PRESET = "TU_UPLOAD_PRESET";

const proveedorGoogle = new GoogleAuthProvider();
proveedorGoogle.setCustomParameters({ prompt: "select_account" });

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

/* MENÚ */
const menu = $("#menu");
const navegacion = $("#navegacion");

menu.addEventListener("click", () => {
  navegacion.classList.toggle("abierto");
  menu.textContent = navegacion.classList.contains("abierto") ? "×" : "☰";
});

navegacion.querySelectorAll("a").forEach(enlace => {
  enlace.addEventListener("click", () => {
    navegacion.classList.remove("abierto");
    menu.textContent = "☰";
  });
});

/* MODAL GENERAL */
const modalGeneral = $("#modalGeneral");
const contenidoGeneral = $("#contenidoGeneral");

contenidoGeneral.addEventListener("submit", async evento => {
  if (evento.target?.id === "formSolicitud") await publicarSolicitud(evento);
  if (evento.target?.id === "formChat") await enviarMensajeChat(evento);
  if (evento.target?.id === "formEditarPerfil") await guardarEdicionPerfil(evento);
});

contenidoGeneral.addEventListener("click", async evento => {
  const botonCalificar = evento.target.closest("[data-calificar-servicio]");
  if (botonCalificar) {
    await calificarServicio(botonCalificar.dataset.calificarServicio, botonCalificar);
    return;
  }
  if (evento.target.closest("#abrirMapaSolicitud")) {
    const consulta = $("#solUbicacion")?.value.trim() || "Chimbote, Perú";
    window.open("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(consulta), "_blank", "noopener");
    return;
  }
  const retirarTrabajador = evento.target.closest("[data-borrar-registro-trabajador]");
  if (retirarTrabajador) {
    if (!esCuentaAdmin()) {
      alert("No tienes permisos para retirar perfiles.");
      return;
    }
    const uid = retirarTrabajador.dataset.borrarRegistroTrabajador;
    if (!confirm("Confirma que esta cuenta ya fue eliminada de Firebase Authentication. Se borrarán sus documentos usuarios y trabajadores_publicos; las solicitudes y el historial se conservarán.")) return;
    retirarTrabajador.disabled = true;
    try {
      const lote = writeBatch(db);
      lote.delete(doc(db, "trabajadores_publicos", uid));
      lote.delete(doc(db, "usuarios", uid));
      await lote.commit();
      await cargarPanelAdministrador();
    } catch (error) {
      console.error("No se pudo retirar el perfil:", error);
      alert("No se pudieron borrar los datos. Revisa las reglas de Firestore.");
      retirarTrabajador.disabled = false;
    }
    return;
  }

  const eliminar = evento.target.closest("[data-eliminar-solicitud]");
  if (eliminar) { await eliminarSolicitudCliente(eliminar.dataset.eliminarSolicitud, eliminar); return; }

  const pagar = evento.target.closest("[data-pagar-solicitud]");
  if (pagar) {
    await iniciarPagoServicio(pagar.dataset.pagarSolicitud, pagar);
    return;
  }

  const continuarPago = evento.target.closest("[data-continuar-pago]");
  if (continuarPago) {
    await continuarPagoServicio(continuarPago.dataset.continuarPago, continuarPago);
    return;
  }

  const verificarPago = evento.target.closest("[data-verificar-pago]");
  if (verificarPago) {
    await verificarPagoServicio(verificarPago.dataset.verificarPago, verificarPago);
    return;
  }

  const botonPlan = evento.target.closest("[data-activar-plan]");
  if (botonPlan) {
    await activarPlanTrabajador(botonPlan.dataset.activarPlan);
    return;
  }

  const botonDisponibilidad = evento.target.closest("[data-cambiar-disponibilidad]");
  if (botonDisponibilidad) {
    await cambiarDisponibilidadTrabajador();
    return;
  }

  const botonChat = evento.target.closest("[data-chat-solicitud]");
  if (botonChat) {
    await abrirChatSolicitud(botonChat.dataset.chatSolicitud);
    return;
  }

  const aceptar = evento.target.closest("[data-aceptar-solicitud]");
  if (aceptar) {
    aceptar.disabled = true;
    await aceptarSolicitud(aceptar.dataset.aceptarSolicitud);
    return;
  }

  const finalizar = evento.target.closest("[data-finalizar-solicitud]");
  if (finalizar) {
    finalizar.disabled = true;
    await finalizarServicioConPrecio(finalizar.dataset.finalizarSolicitud, finalizar, true);
    return;
  }

  const confirmar = evento.target.closest("[data-confirmar-solicitud]");
  if (confirmar) {
    confirmar.disabled = true;
    await confirmarServicioConPago(confirmar.dataset.confirmarSolicitud);
    return;
  }

  if (evento.target && evento.target.id === "cerrarSesion") {
    try {
      await signOut(auth);
      modalGeneral.classList.remove("visible");
    } catch (error) {
      alert(traducirErrorFirebase(error));
    }
  }
});

function extraerCoordenadasMaps(valor = "") {
  const texto = String(valor);
  const patrones = [
    /@(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /[?&]q=(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/
  ];
  for (const patron of patrones) {
    const m = texto.match(patron);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return {lat, lng};
    }
  }
  return null;
}

function mostrarGeneral(html) {
  contenidoGeneral.innerHTML = html;
  modalGeneral.classList.add("visible");
}

const CENTRO_FIXIA = [-9.0745, -78.5936];

function iniciarMapaFixia(config) {
  const contenedor = document.getElementById(config.mapId);
  if (!contenedor) return;
  if (!window.L) {
    setTimeout(() => iniciarMapaFixia(config), 120);
    return;
  }
  if (contenedor._fixiaMap) {
    setTimeout(() => contenedor._fixiaMap.invalidateSize(), 120);
    return;
  }
  const latInput = document.getElementById(config.latId);
  const lngInput = document.getElementById(config.lngId);
  const lat = Number(latInput?.value), lng = Number(lngInput?.value);
  const tienePunto = latInput?.value && lngInput?.value && Number.isFinite(lat) && Number.isFinite(lng);
  const centro = tienePunto ? [lat, lng] : CENTRO_FIXIA;
  const mapa = L.map(contenedor).setView(centro, tienePunto ? 16 : 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(mapa);
  let marcador = null;
  const guardar = punto => {
    if (!marcador) marcador = L.marker(punto, {draggable:true}).addTo(mapa);
    else marcador.setLatLng(punto);
    marcador.off("dragend").on("dragend", e => guardar(e.target.getLatLng()));
    latInput.value = punto.lat.toFixed(7);
    lngInput.value = punto.lng.toFixed(7);
    const campoUbicacion = config.locationId ? document.getElementById(config.locationId) : null;
    if (campoUbicacion && (!campoUbicacion.value.trim() || campoUbicacion.dataset.fixiaAuto === "true")) {
      campoUbicacion.value = `Punto del mapa (${punto.lat.toFixed(5)}, ${punto.lng.toFixed(5)})`;
      campoUbicacion.dataset.fixiaAuto = "true";
    }
  };
  if (tienePunto) {
    marcador = L.marker(centro, {draggable:true}).addTo(mapa);
    marcador.on("dragend", e => guardar(e.target.getLatLng()));
  }
  mapa.on("click", e => guardar(e.latlng));
  contenedor._fixiaMap = mapa;
  setTimeout(() => mapa.invalidateSize(), 150);
  document.getElementById(config.botonId)?.addEventListener("click", () => {
    if (!navigator.geolocation) return alert("Tu navegador no permite obtener la ubicación actual.");
    const boton = document.getElementById(config.botonId);
    boton.disabled = true;
    navigator.geolocation.getCurrentPosition(pos => {
      const punto = {lat:pos.coords.latitude,lng:pos.coords.longitude};
      mapa.setView([punto.lat,punto.lng],17);
      guardar(punto);
      boton.disabled = false;
    }, () => {
      alert("No pudimos obtener tu ubicación. Revisa los permisos o marca el punto manualmente.");
      boton.disabled = false;
    }, {enableHighAccuracy:true,timeout:12000});
  });
}

$("#cerrarGeneral").addEventListener("click", () => {
  modalGeneral.classList.remove("visible");
});

/* CUENTAS */
const modalAcceso = $("#modalAcceso");
const seleccionRol = $("#seleccionRol");
const formularioCuenta = $("#formularioCuenta");
const formCuenta = $("#formCuenta");

let rolSeleccionado = "";
let modoCuenta = "registro";
let usuarioActual = null;
let perfilActual = null;

function mostrarMensaje(texto, tipo = "error") {
  const mensaje = $("#mensajeCuenta");
  mensaje.textContent = texto;
  mensaje.className = "mensaje-cuenta " + tipo;
}

function solicitarServicio(categoria = "") {
  if (!auth.currentUser) {
    abrirAcceso();
    return;
  }

  if (!perfilActual) {
    mostrarGeneral(`
      <span class="etiqueta">MI CUENTA</span>
      <h2>Perfil pendiente</h2>
      <p>Tu sesión está activa, pero no encontramos tu perfil en FIXIA. Vuelve a ingresar o contacta con soporte.</p>
    `);
    return;
  }

  if (perfilActual.rol !== "cliente") {
    mostrarGeneral(`
      <span class="etiqueta">SOLICITAR SERVICIO</span>
      <h2>Necesitas una cuenta de cliente</h2>
      <p>Has ingresado como trabajador. Para publicar un problema debes utilizar una cuenta de cliente.</p>
    `);
    return;
  }

  abrirFormularioSolicitud(categoria);
}

function abrirFormularioSolicitud(categoria = "") {
  const opciones = [
    "Electricidad",
    "Gasfitería",
    "Carpintería",
    "Computación",
    "Limpieza",
    "Albañilería"
  ];

  const opcionesHTML = opciones.map(op =>
    `<option value="${escaparHTML(op)}" ${op === categoria ? "selected" : ""}>${escaparHTML(op)}</option>`
  ).join("");

  mostrarGeneral(`
    <span class="etiqueta">NUEVA SOLICITUD</span>
    <h2>Cuéntanos qué problema tienes</h2>
    <p>Describe lo que necesitas para que los trabajadores de esa categoría puedan revisar tu solicitud.</p>

    <form id="formSolicitud" class="fixia-form-solicitud">
      <label for="solCategoria">Categoría del servicio</label>
      <select id="solCategoria" required>${opcionesHTML}</select>

      <label for="solTitulo">Título del problema</label>
      <input id="solTitulo" type="text" maxlength="90"
        placeholder="Ej. Fuga de agua debajo del lavadero" required>

      <label for="solDescripcion">Describe el problema</label>
      <textarea id="solDescripcion" rows="5" maxlength="1500"
        placeholder="Explica qué ocurrió y qué necesitas reparar..." required></textarea>

      <label for="solUbicacion">Dirección o referencia del servicio (opcional si marcas el mapa)</label>
      <input id="solUbicacion" type="text" maxlength="500" value="${escaparHTML(perfilActual.ubicacion || "")}" placeholder="Puedes escribir una referencia adicional">
      <div id="mapaSolicitud" class="fixia-mapa" aria-label="Mapa para elegir el lugar del servicio"></div>
      <div class="fixia-mapa-coordenadas"><button type="button" class="btn-mapa-actual" id="ubicacionActualSolicitud">Usar mi ubicación actual</button><small>Toca el mapa o arrastra el marcador.</small></div>
      <input id="solLatitud" type="hidden" value="${Number.isFinite(perfilActual.ubicacionLat) ? perfilActual.ubicacionLat : ""}"><input id="solLongitud" type="hidden" value="${Number.isFinite(perfilActual.ubicacionLng) ? perfilActual.ubicacionLng : ""}">

      <label for="solTelefono">Teléfono de contacto</label>
      <input id="solTelefono" type="tel" maxlength="25"
        value="${escaparHTML(perfilActual.telefono || "")}"
        placeholder="Tu número de contacto" required>

      <p class="fixia-ayuda">Por ahora, las solicitudes se publican sin fotos ni videos para mantener el servicio en el plan gratuito.</p>
      <p id="solMensaje" class="mensaje-cuenta" role="status"></p>

      <button class="btn-enviar" id="publicarSolicitud" type="submit">Publicar solicitud</button>
    </form>
  `);
  iniciarMapaFixia({mapId:"mapaSolicitud",latId:"solLatitud",lngId:"solLongitud",botonId:"ubicacionActualSolicitud",locationId:"solUbicacion"});
}

async function publicarSolicitud(evento) {
  evento.preventDefault();

  const boton = $("#publicarSolicitud");
  const mensaje = $("#solMensaje");
  const categoria = $("#solCategoria").value;
  const titulo = $("#solTitulo").value.trim();
  const descripcion = $("#solDescripcion").value.trim();
  const ubicacionEscrita = $("#solUbicacion").value.trim();
  const lat = Number($("#solLatitud").value), lng = Number($("#solLongitud").value);
  const coordenadas = $("#solLatitud").value && $("#solLongitud").value && Number.isFinite(lat) && Number.isFinite(lng) ? {lat,lng} : extraerCoordenadasMaps(ubicacionEscrita);
  const ubicacion = ubicacionEscrita || (coordenadas ? `Punto del mapa (${coordenadas.lat.toFixed(5)}, ${coordenadas.lng.toFixed(5)})` : "");
  const telefono = $("#solTelefono").value.trim();

  if (!auth.currentUser || perfilActual?.rol !== "cliente") {
    mensaje.textContent = "Inicia sesión con una cuenta de cliente para publicar.";
    return;
  }

  if (!titulo || !descripcion || !ubicacion || !telefono) {
    mensaje.textContent = "Completa todos los campos.";
    return;
  }

  boton.disabled = true;
  mensaje.textContent = "Publicando tu solicitud...";

  try {
    const solicitudRef = doc(collection(db, "solicitudes"));

    await setDoc(solicitudRef, {
      clientUid: auth.currentUser.uid,
      clientName: perfilActual.nombre || auth.currentUser.displayName || "Cliente FIXIA",
      category: categoria,
      title: titulo,
      description: descripcion,
      location: ubicacion.slice(0, 500),
      ...(coordenadas ? {locationLat: coordenadas.lat, locationLng: coordenadas.lng} : {}),
      phone: telefono,
      status: "publicada",
      createdAt: serverTimestamp(),
      workerUid: null,
      workerName: null
    });

    mostrarGeneral(`
      <span class="etiqueta">SOLICITUD PUBLICADA</span>
      <h2>¡Tu problema ya está publicado!</h2>
      <p>Los trabajadores de <strong>${escaparHTML(categoria)}</strong> podrán revisar tu solicitud y aceptar el trabajo.</p>
      <button class="btn-enviar" id="verMisSolicitudes">Ver mis solicitudes</button>
    `);

    await cargarResumenInicioCliente();
    $("#verMisSolicitudes").addEventListener("click", () => {
      modalGeneral.classList.remove("visible");
      mostrarPanelInicioCliente("solicitudes");
      $("#inicioRol")?.scrollIntoView({behavior:"smooth"});
    });
  } catch (error) {
    console.error("Error al publicar solicitud:", error);
    mensaje.textContent = error.code === "permission-denied"
      ? "Firebase rechazó la publicación. Hay que revisar las reglas de Firestore."
      : `No se pudo publicar (${error.code || "error"}). Revisa tu conexión e inténtalo nuevamente.`;
    boton.disabled = false;
  }
}

async function cargarPanelCliente() {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") return;
  mostrarGeneral(`
    <div class="cliente-modal-panel">
      <span class="etiqueta">MI ESPACIO</span>
      ${perfilActual.fotoUrl ? `<img class="fixia-perfil-foto-grande" src="${escaparHTML(perfilActual.fotoUrl)}" alt="Tu foto de perfil">` : ""}
      <h2>Hola, ${escaparHTML(perfilActual.nombre || "cliente")}</h2>
      <p>Desde este panel puedes gestionar tus servicios y encontrar ayuda.</p>
      <div class="cliente-modal-acciones">
        <button class="cliente-accion" id="clienteEditarPerfil"><span>👤</span><strong>Editar mi perfil</strong><small>Actualiza tu foto y tus datos personales.</small></button>
        <button class="cliente-accion principal" id="clienteNuevaSolicitud"><span>＋</span><strong>Solicitar un servicio</strong><small>Publica lo que necesitas.</small></button>
        <button class="cliente-accion" id="clienteMisSolicitudes"><span>📋</span><strong>Mis solicitudes</strong><small>Revisa el estado de tus publicaciones.</small></button>
        <button class="cliente-accion" id="clienteServicios"><span>🧰</span><strong>Buscar trabajadores</strong><small>Conoce las especialidades disponibles.</small></button>
      </div>
      <div class="cliente-ayuda"><strong>Recuerda:</strong> podrás iniciar un chat cuando un trabajador acepte tu solicitud. Revisa el precio acordado antes de confirmar un servicio.</div>
    </div>`);
  $("#clienteEditarPerfil").addEventListener("click", abrirEditorPerfil);
  $("#clienteNuevaSolicitud").addEventListener("click", () => solicitarServicio());
  $("#clienteMisSolicitudes").addEventListener("click", () => {
    modalGeneral.classList.remove("visible");
    mostrarPanelInicioCliente("solicitudes");
    $("#inicioRol")?.scrollIntoView({behavior:"smooth"});
  });
  $("#clienteServicios").addEventListener("click", () => {
    modalGeneral.classList.remove("visible");
    $("#trabajadores")?.scrollIntoView({behavior:"smooth"});
  });
}

async function cargarMisSolicitudes() {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") return;

  mostrarGeneral(`
    <span class="etiqueta">MIS SOLICITUDES</span>
    <h2>Mis publicaciones</h2>
    <p>Cargando tus solicitudes...</p>
  `);

  try {
    const q = query(
      collection(db, "solicitudes"),
      where("clientUid", "==", auth.currentUser.uid)
    );

    const resultado = await getDocs(q);
    const tarjetas = resultado.docs
      .map(d => tarjetaSolicitud(d.id, d.data(), false))
      .join("");

    contenidoGeneral.innerHTML = `
      <span class="etiqueta">MIS SOLICITUDES</span>
      <h2>Mis publicaciones</h2>
      ${tarjetas || "<p>Aún no has publicado ningún problema.</p>"}
    `;
  } catch (error) {
    console.error(error);
    contenidoGeneral.innerHTML = `
      <h2>No se pudieron cargar tus solicitudes</h2>
      <p>${escaparHTML(error.message)}</p>
    `;
  }
}

async function eliminarSolicitudCliente(solicitudId, boton) {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") { alert("Solo una cuenta de cliente puede eliminar solicitudes."); return; }
  if (!confirm("¿Deseas eliminar esta solicitud? Esta acción no se puede deshacer.")) return;
  if (boton) boton.disabled = true;
  try {
    const referencia = doc(db, "solicitudes", solicitudId);
    const actual = await getDoc(referencia);
    if (!actual.exists()) throw new Error("La solicitud ya no existe.");
    const datos = actual.data();
    if (datos.clientUid !== auth.currentUser.uid || datos.status !== "publicada" || datos.workerUid) throw new Error("Solo puedes eliminar solicitudes que ningún trabajador haya aceptado.");
    await deleteDoc(referencia);
    if (document.querySelector("#homePanelCliente")) await mostrarPanelInicioCliente("solicitudes"); else await cargarMisSolicitudes();
    await cargarResumenInicioCliente();
  } catch (error) {
    console.error("No se pudo eliminar la solicitud:", error);
    alert(error.message || "No se pudo eliminar la solicitud. Revisa las reglas de Firestore.");
    if (boton?.isConnected) boton.disabled = false;
  }
}

async function calificarServicio(solicitudId, boton) {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") return;
  const solicitudSnap = await getDoc(doc(db, "solicitudes", solicitudId));
  if (!solicitudSnap.exists()) return alert("No encontramos el servicio.");
  const solicitud = solicitudSnap.data();
  if (solicitud.status !== "completada" || solicitud.clientUid !== auth.currentUser.uid || !solicitud.workerUid) {
    return alert("Solo puedes calificar un servicio completado por ti.");
  }
  const resenaRef = doc(db, "resenas", solicitudId);
  if ((await getDoc(resenaRef)).exists()) return alert("Ya calificaste este servicio.");
  const rating = Number(prompt("Califica el servicio del 1 al 5:"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return alert("Ingresa una calificación válida del 1 al 5.");
  const comment = (prompt("Comentario opcional, máximo 500 caracteres:") || "").trim().slice(0, 500);
  if (boton) boton.disabled = true;
  try {
    await setDoc(resenaRef, {solicitudId, workerUid: solicitud.workerUid, rating, comment, createdAt: serverTimestamp()});
    alert("Gracias. Tu reseña fue publicada.");
    await cargarMisSolicitudes();
  } catch (error) {
    console.error(error);
    alert(error.code === "permission-denied" ? "Firestore no permitió guardar la reseña. Revisa las reglas actualizadas." : "No se pudo guardar la reseña.");
    if (boton?.isConnected) boton.disabled = false;
  }
}

function tarjetaSolicitud(id, solicitud, esTrabajador) {
  const estado = solicitud.status === "aceptada"
    ? "Aceptada"
    : solicitud.status === "pendiente_confirmacion"
      ? "Pendiente de confirmación"
      : solicitud.status === "completada"
        ? "Finalizada por el trabajador"
        : solicitud.status === "publicada"
          ? "Disponible"
          : "En proceso";

  const pago = solicitud.payment || {};
  const monto = Number(pago.amount || solicitud.serviceAmount || 0);
  const pagoAprobado = pago.status === "approved";
  const pagoPendiente = pago.status === "pending" && pago.orderId;
  const accionesPago = !esTrabajador && solicitud.status === "completada" &&
    auth.currentUser?.uid === solicitud.clientUid
    ? pagoAprobado
      ? "<p class='mensaje-cuenta exito'>Pago de prueba aprobado. El trabajador ya marcó el servicio como finalizado.</p>"
      : "<p><strong>Monto acordado:</strong> S/ " + (monto > 0 ? monto.toFixed(2) : "Por definir") + "</p>" +
        (pagoPendiente
          ? "<p>Tu orden sigue pendiente. Puedes continuar el pago en Mercado Pago o verificar su estado.</p>" +
            "<button class='btn-enviar' type='button' data-continuar-pago='" + escaparHTML(id) + "'>Volver a Mercado Pago</button>" +
            "<button class='btn-enviar' type='button' data-verificar-pago='" + escaparHTML(id) + "'>Verificar pago</button>"
          : monto > 0
            ? "<button class='btn-enviar' type='button' data-pagar-solicitud='" + escaparHTML(id) + "'>Pagar servicio</button>"
            : "<p>El trabajador todavía no registra el monto acordado.</p>")
    : "";

  return `
    <article class="fixia-solicitud-card">
      <div class="fixia-solicitud-top">
        <span class="especialidad">${escaparHTML(solicitud.category || "Servicio")}</span>
        <span class="fixia-estado">${estado}</span>
      </div>

      <h3>${escaparHTML(solicitud.title || "Problema reportado")}</h3>
      <p>${escaparHTML(solicitud.description || "")}</p>
      <p><strong>Ubicación:</strong> ${escaparHTML(solicitud.location || "No indicada")}</p>
      <p><strong>Contacto:</strong> ${escaparHTML(solicitud.phone || "No indicado")}</p>

      ${esTrabajador ? `<p><strong>Cliente:</strong> ${escaparHTML(solicitud.clientName || "Cliente FIXIA")}</p>` : ""}

      ${solicitud.workerUid
        ? `<p><strong>Trabajador:</strong> ${escaparHTML(solicitud.workerName || "Asignado")}</p>`
        : ""}

      ${["aceptada", "pendiente_confirmacion", "completada"].includes(solicitud.status) && auth.currentUser && (auth.currentUser.uid === solicitud.clientUid || auth.currentUser.uid === solicitud.workerUid)
        ? `<button class="btn-enviar" type="button" data-chat-solicitud="${escaparHTML(id)}">Abrir chat privado</button>`
        : ""}

      ${esTrabajador && solicitud.status === "aceptada" && auth.currentUser?.uid === solicitud.workerUid
        ? `<label for="montoServicio-${escaparHTML(id)}">Monto acordado con el cliente (S/)</label>
          <input id="montoServicio-${escaparHTML(id)}" type="number" min="1" max="10000" step="0.01" placeholder="Ejemplo: 80.00">
          <button class="btn-enviar" type="button" data-finalizar-solicitud="${escaparHTML(id)}">Guardar monto y finalizar servicio</button>`
        : ""}

      ${!esTrabajador && solicitud.status === "publicada" && auth.currentUser?.uid === solicitud.clientUid
        ? `<button class="btn-enviar btn-eliminar-solicitud" type="button" data-eliminar-solicitud="${escaparHTML(id)}">Eliminar solicitud</button>`
        : ""}

      ${accionesPago}
      ${!esTrabajador && solicitud.status === "completada" && auth.currentUser?.uid === solicitud.clientUid
        ? `<button class="btn-enviar" type="button" data-calificar-servicio="${escaparHTML(id)}">Calificar servicio</button>`
        : ""}

      ${esTrabajador && solicitud.status === "publicada"
        ? (perfilActual?.disponible === true
          ? `<button class="btn-enviar" data-aceptar-solicitud="${escaparHTML(id)}">Aceptar solicitud</button>`
          : `<p class="fixia-ayuda">Ponte en línea para aceptar nuevas solicitudes.</p><button class="btn-enviar" disabled>Aceptar solicitud</button>`)
        : ""}
    </article>
  `;
}
/* CHAT PRIVADO CLIENTE-TRABAJADOR */
let cancelarEscuchaChat = null;
let solicitudChatActualId = null;

async function abrirChatSolicitud(solicitudId) {
  if (!auth.currentUser) return;
  if (cancelarEscuchaChat) cancelarEscuchaChat();
  solicitudChatActualId = solicitudId;
  mostrarGeneral("<span class=\"etiqueta\">CHAT PRIVADO</span><h2>Conversación</h2><p>Cargando...</p>");
  try {
    const ref = doc(db, "solicitudes", solicitudId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("La solicitud ya no existe.");
    const solicitud = snap.data();
    const uid = auth.currentUser.uid;
    if (!["aceptada", "pendiente_confirmacion", "completada"].includes(solicitud.status) || (uid !== solicitud.clientUid && uid !== solicitud.workerUid)) {
      throw new Error("Solo el cliente y el trabajador asignado pueden acceder a esta conversación.");
    }
    const chatSoloLectura = solicitud.payment?.status === "approved";
    contenidoGeneral.innerHTML = "<span class=\"etiqueta\">CHAT PRIVADO</span><h2>" + escaparHTML(solicitud.title || "Servicio FIXIA") + "</h2><p>" + escaparHTML(solicitud.category || "") + " · " + escaparHTML(solicitud.location || "") + "</p>" + (chatSoloLectura ? "<p class=\"mensaje-cuenta exito\">Pago aprobado. Esta conversación quedó cerrada para nuevos mensajes, pero puedes consultar el historial.</p>" : "") + "<div id=\"fixiaMensajes\" class=\"fixia-chat-mensajes\"></div>" + (chatSoloLectura ? "" : "<form id=\"formChat\" class=\"fixia-chat-form\"><label for=\"textoChat\">Escribe un mensaje</label><textarea id=\"textoChat\" rows=\"2\" maxlength=\"1000\" required placeholder=\"Coordina los detalles del servicio...\"></textarea><button class=\"btn-enviar\" id=\"enviarChat\" type=\"submit\">Enviar mensaje</button></form>");
    const q = query(collection(db, "solicitudes", solicitudId, "mensajes"), orderBy("createdAt", "asc"), limit(100));
    cancelarEscuchaChat = onSnapshot(q, resultado => {
      const lista = $("#fixiaMensajes");
      if (!lista) return;
      lista.innerHTML = "";
      if (resultado.empty) lista.textContent = "Aún no hay mensajes. Inicia la conversación.";
      resultado.forEach(documento => {
        const m = documento.data();
        const item = document.createElement("article");
        item.className = "fixia-chat-mensaje" + (m.senderUid === uid ? " propio" : "");
        const nombre = document.createElement("strong");
        nombre.textContent = m.senderName || "Usuario";
        const texto = document.createElement("p");
        texto.textContent = m.text || "";
        item.append(nombre, texto);
        lista.append(item);
      });
      lista.scrollTop = lista.scrollHeight;
    }, error => {
      console.error("Error al cargar el chat:", error);
      const lista = $("#fixiaMensajes");
      if (lista) lista.textContent = "No se pudo cargar el chat. Revisa las reglas de Firestore.";
    });
  } catch (error) {
    mostrarGeneral("<h2>No se pudo abrir el chat</h2><p>" + escaparHTML(error.message) + "</p>");
  }
}

async function enviarMensajeChat(evento) {
  evento.preventDefault();
  const campo = $("#textoChat");
  const boton = $("#enviarChat");
  const texto = campo.value.trim();
  if (!texto || !auth.currentUser || !solicitudChatActualId) return;
  boton.disabled = true;
  try {
    const solicitudRef = doc(db, "solicitudes", solicitudChatActualId);
    const solicitudSnap = await getDoc(solicitudRef);
    if (!solicitudSnap.exists()) throw new Error("La solicitud ya no existe.");
    const solicitud = solicitudSnap.data();
    const uid = auth.currentUser.uid;
    if (!["aceptada", "pendiente_confirmacion", "completada"].includes(solicitud.status) || (uid !== solicitud.clientUid && uid !== solicitud.workerUid)) throw new Error("No tienes permiso para enviar mensajes.");
    if (solicitud.payment?.status === "approved") throw new Error("El pago ya fue aprobado y el chat está cerrado para nuevos mensajes.");
    await addDoc(collection(db, "solicitudes", solicitudChatActualId, "mensajes"), { senderUid: uid, senderName: perfilActual?.nombre || auth.currentUser.displayName || "Usuario FIXIA", text: texto, createdAt: serverTimestamp() });
    campo.value = "";
  } catch (error) {
    console.error(error);
    alert("No se pudo enviar el mensaje. Verifica las reglas de Firestore.");
  } finally {
    if (boton.isConnected) boton.disabled = false;
  }
}

/* FIN DEL CHAT PRIVADO */

/* SOLICITUDES DISPONIBLES DEL TRABAJADOR */
async function cargarSolicitudesTrabajador() {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;

  mostrarGeneral(`
    <span class="etiqueta">PANEL DEL TRABAJADOR</span>
    <h2>Solicitudes disponibles</h2>
    <p>Cargando solicitudes...</p>
  `);

  try {
    const q = query(
      collection(db, "solicitudes"),
      where("category", "==", perfilActual.especialidad),
      where("status", "==", "publicada")
    );

    const resultado = await getDocs(q);
    const tarjetas = resultado.docs
      .map(d => tarjetaSolicitud(d.id, d.data(), true))
      .join("");

    contenidoGeneral.innerHTML = `
      <span class="etiqueta">PANEL DEL TRABAJADOR</span>
      <h2>Solicitudes disponibles</h2>

      <div class="fixia-panel-botones">
        <button class="btn-enviar" id="btnDisponibles">Solicitudes disponibles</button>
        <button class="btn-enviar" id="btnMisTrabajos">Mis trabajos</button>
      </div>

      <p>Especialidad: ${escaparHTML(perfilActual.especialidad || "No indicada")} · Plan: ${escaparHTML(perfilActual.plan || "Básico")}</p>
      <p>Estado: <strong>${perfilActual.disponible === true ? "En línea" : "Fuera de línea"}</strong></p>
      <button class="btn-enviar" data-cambiar-disponibilidad="1">${perfilActual.disponible === true ? "Ponerme fuera de línea" : "Ponerme en línea"}</button>

      ${tarjetas || "<p>Por ahora no hay solicitudes disponibles en tu categoría.</p>"}
    `;

    $("#btnDisponibles").addEventListener("click", cargarSolicitudesTrabajador);
    $("#btnMisTrabajos").addEventListener("click", cargarMisTrabajosTrabajador);

  } catch (error) {
    console.error(error);

    contenidoGeneral.innerHTML = `
      <h2>No se pudieron cargar las solicitudes</h2>
      <p>${escaparHTML(error.message)}</p>
    `;
  }
}

async function cargarPanelTrabajador() {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;
  const disponible = perfilActual.disponible === true;
  const plan = perfilActual.plan || "Básico";
  mostrarGeneral(`
    <div class="fixia-dashboard-head">
      <span class="etiqueta">ESPACIO DEL TRABAJADOR</span>
      <h2>Hola, ${escaparHTML(perfilActual.nombre || "trabajador")}</h2>
      <p>Administra tus solicitudes y tus servicios desde aquí.</p>
    </div>
    <div class="fixia-dashboard-stats">
      <article><strong>${disponible ? "En línea" : "Fuera de línea"}</strong><span>Tu disponibilidad</span></article>
      <article><strong>${escaparHTML(plan)}</strong><span>Plan demostrativo activo</span></article>
    </div>
    <button class="btn-enviar" data-cambiar-disponibilidad="1">${disponible ? "Ponerme fuera de línea" : "Ponerme en línea"}</button>
    <div class="fixia-dashboard-grid">
      <button class="fixia-dashboard-tile" id="irSolicitudes"><span>📥</span><strong>Solicitudes disponibles</strong><small>Revisa trabajos de tu especialidad.</small></button>
      <button class="fixia-dashboard-tile" id="irTrabajos"><span>🧰</span><strong>Trabajos aceptados</strong><small>Gestiona tus servicios y conversa.</small></button>
      <button class="fixia-dashboard-tile" id="irPlanes"><span>⭐</span><strong>Mi plan</strong><small>Activa Básico, Plus o Premium.</small></button>
      <button class="fixia-dashboard-tile" id="irPerfil"><span>👤</span><strong>Mi perfil</strong><small>Revisa tus datos profesionales.</small></button>
    </div>
  `);
  $("#irSolicitudes").addEventListener("click", cargarSolicitudesTrabajador);
  $("#irTrabajos").addEventListener("click", cargarMisTrabajosTrabajador);
  $("#irPlanes").addEventListener("click", mostrarPlanesTrabajador);
  $("#irPerfil").addEventListener("click", mostrarPerfilTrabajador);
}

async function cambiarDisponibilidadTrabajador() {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;
  try {
    const nuevoEstado = perfilActual.disponible !== true;
    await setDoc(doc(db, "trabajadores_publicos", auth.currentUser.uid), {
      disponible: nuevoEstado,
      updatedAt: serverTimestamp()
    }, { merge: true });
    perfilActual.disponible = nuevoEstado;
    actualizarInicioPorRol(auth.currentUser, perfilActual);
  } catch (error) {
    alert(traducirErrorFirebase(error));
  }
}

async function activarPlanTrabajador(plan, desdeInicio = false) {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") {
    alert("Esta opción está disponible para cuentas de trabajador.");
    return;
  }
  if (!["Básico", "Plus", "Premium"].includes(plan)) return;
  try {
    await setDoc(doc(db, "trabajadores_publicos", auth.currentUser.uid), {
      plan,
      planDemo: true,
      planUpdatedAt: serverTimestamp()
    }, { merge: true });
    perfilActual.plan = plan;
    if (desdeInicio) {
      actualizarInicioPorRol(auth.currentUser, perfilActual);
      await mostrarPanelInicioTrabajador("planes", "¡Plan " + plan + " activado! Sus beneficios ya están aplicados.");
      return;
    }
    mostrarGeneral(`
      <span class="etiqueta">PLAN ACTUALIZADO</span>
      <h2>Plan ${escaparHTML(plan)} activado</h2>
      <p>Tu plan demostrativo ya está aplicado a tu perfil. No se realizó ningún cobro.</p>
      <button class="btn-enviar" id="volverPanelPlan">Volver a mi panel</button>
    `);
    $("#volverPanelPlan").addEventListener("click", cargarPanelTrabajador);
  } catch (error) {
    alert(traducirErrorFirebase(error));
  }
}

function mostrarPlanesTrabajador() {
  const actual = perfilActual?.plan || "Básico";
  mostrarGeneral(`
    <span class="etiqueta">PLANES DEMOSTRATIVOS</span>
    <h2>Elige cómo mostrar tu perfil</h2>
    <p>La selección es gratuita durante la demostración. No se realizan cobros ni renovaciones.</p>
    <div class="fixia-plan-grid">
      <article class="fixia-plan-card"><h3>Básico</h3><strong>Gratis</strong><p>Perfil profesional y recepción de solicitudes.</p><button class="btn-enviar" data-activar-plan="Básico">${actual === "Básico" ? "Plan activo" : "Activar Básico"}</button></article>
      <article class="fixia-plan-card"><h3>Plus</h3><strong>Demo</strong><p>Distintivo Plus y mayor presencia visual en el perfil.</p><button class="btn-enviar" data-activar-plan="Plus">${actual === "Plus" ? "Plan activo" : "Probar Plus"}</button></article>
      <article class="fixia-plan-card"><h3>Premium</h3><strong>Demo</strong><p>Distintivo Premium y perfil destacado en la demostración.</p><button class="btn-enviar" data-activar-plan="Premium">${actual === "Premium" ? "Plan activo" : "Probar Premium"}</button></article>
    </div>
    <p class="nota">Los beneficios son demostrativos; no hay cobros, pagos recurrentes ni promesa de posicionamiento real.</p>
  `);
}

function abrirEditorPerfil() {
  if (!auth.currentUser || !perfilActual) return;
  const trabajador = perfilActual.rol === "trabajador";
  const esEmpresaPerfil = trabajador && perfilActual.tipoProveedor === "empresa";
  const nombre = (esEmpresaPerfil ? perfilActual.nombreEmpresa : perfilActual.nombre) || auth.currentUser.displayName || "";
  const galeria = Array.isArray(perfilActual.galeria) ? perfilActual.galeria : [];
  let html = '<span class="etiqueta">PERSONALIZA TU CUENTA</span><h2>Editar mi perfil</h2><p>Actualiza tus datos y agrega imágenes.</p>';
  html += '<form id="formEditarPerfil" class="fixia-editor-perfil">';
  html += '<label for="perfilNombre">' + (esEmpresaPerfil ? "Nombre comercial" : "Nombre completo") + '</label><input id="perfilNombre" type="text" maxlength="90" value="' + escaparHTML(nombre) + '" required>';
  html += '<label for="perfilFoto">Foto de perfil o logotipo</label>';
  if (perfilActual.fotoUrl) html += '<img class="fixia-editor-preview" src="' + escaparHTML(perfilActual.fotoUrl) + '" alt="Foto actual">';
  html += '<input id="perfilFoto" type="file" accept="image/*">';
  if (trabajador) {
    html += '<label for="perfilPortada">Imagen de portada</label>';
    if (perfilActual.portadaUrl) html += '<img class="fixia-editor-portada" src="' + escaparHTML(perfilActual.portadaUrl) + '" alt="Portada actual">';
    html += '<input id="perfilPortada" type="file" accept="image/*">';
    html += '<label for="perfilDescripcion">Presentación</label><textarea id="perfilDescripcion" rows="4" maxlength="500">' + escaparHTML(perfilActual.descripcion || "") + '</textarea>';
    html += '<label for="perfilExperiencia">Experiencia</label><select id="perfilExperiencia">';
    ["Menos de 1 año","1 a 3 años","4 a 6 años","Más de 6 años"].forEach(x => { html += '<option ' + (perfilActual.experiencia === x ? "selected" : "") + '>' + x + '</option>'; });
    html += '</select><label for="perfilZona">Zona de atención</label><input id="perfilZona" maxlength="180" value="' + escaparHTML(perfilActual.ubicacion || "") + '">';
    html += '<label for="perfilGaleria">Galería de trabajos (hasta 4 imágenes)</label>';
    if (galeria.length) html += '<div class="fixia-editor-galeria">' + galeria.map(url => '<img src="' + escaparHTML(url) + '" alt="Trabajo realizado">').join("") + '</div>';
    html += '<input id="perfilGaleria" type="file" accept="image/*" multiple><small>Al elegir imágenes nuevas, reemplazarán la galería anterior.</small>';
  } else {
    html += '<label for="perfilTelefono">Teléfono</label><input id="perfilTelefono" type="tel" maxlength="25" value="' + escaparHTML(perfilActual.telefono || "") + '">';
    html += '<label for="perfilUbicacion">Referencia de ubicación (privada)</label><input id="perfilUbicacion" maxlength="180" value="' + escaparHTML(perfilActual.ubicacion || "") + '">';
  }
  html += '<p class="fixia-editor-aviso">Las imágenes se almacenan en Cloudinary. No subas documentos ni información sensible.</p>';
  html += '<button class="btn-enviar" type="submit" id="guardarPerfilBtn">Guardar cambios</button><button class="btn-secundario" type="button" id="cancelarEdicionPerfil">Cancelar</button><p id="mensajeEdicionPerfil" role="status"></p></form>';
  mostrarGeneral(html);
  $("#cancelarEdicionPerfil").addEventListener("click", () => trabajador ? mostrarPerfilTrabajador() : cargarPanelCliente());
}

async function subirImagenPerfil(archivo, carpeta) {
  if (!archivo) return "";
  if (CLOUDINARY_CLOUD_NAME === "TU_CLOUD_NAME" || CLOUDINARY_UPLOAD_PRESET === "TU_UPLOAD_PRESET") {
    throw new Error("Falta configurar Cloudinary: Cloud name y Upload preset en app.js.");
  }
  if (!archivo.type.startsWith("image/") || archivo.size > 5 * 1024 * 1024) {
    throw new Error("Cada imagen debe ser una imagen de máximo 5 MB.");
  }
  const datos = new FormData();
  datos.append("file", archivo);
  datos.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  datos.append("folder", carpeta);
  const respuesta = await fetch("https://api.cloudinary.com/v1_1/" + CLOUDINARY_CLOUD_NAME + "/image/upload", {method:"POST", body:datos});
  const resultado = await respuesta.json();
  if (!respuesta.ok || !resultado.secure_url) throw new Error(resultado.error?.message || "No se pudo subir la imagen.");
  return resultado.secure_url;
}

async function guardarEdicionPerfil(evento) {
  evento.preventDefault();
  const boton = $("#guardarPerfilBtn");
  const mensaje = $("#mensajeEdicionPerfil");
  if (!auth.currentUser || !perfilActual) return;
  const trabajador = perfilActual.rol === "trabajador";
  boton.disabled = true;
  mensaje.textContent = "Guardando cambios...";
  try {
    const uid = auth.currentUser.uid;
    const nombre = $("#perfilNombre").value.trim();
    if (!nombre) throw new Error("Escribe tu nombre.");
    const fotoArchivo = $("#perfilFoto").files[0];
    const fotoUrl = fotoArchivo ? await subirImagenPerfil(fotoArchivo, "fixia/perfiles/" + uid) : (perfilActual.fotoUrl || "");
    const privado = {fotoUrl, updatedAt:serverTimestamp()};
    if (!trabajador || perfilActual.tipoProveedor !== "empresa") privado.nombre = nombre;
    if (trabajador) {
      const portadaArchivo = $("#perfilPortada").files[0];
      const portadaUrl = portadaArchivo ? await subirImagenPerfil(portadaArchivo, "fixia/portadas/" + uid) : (perfilActual.portadaUrl || "");
      const archivos = Array.from($("#perfilGaleria").files || []);
      if (archivos.length > 4) throw new Error("Puedes subir como máximo 4 imágenes a la galería.");
      const galeria = archivos.length ? await Promise.all(archivos.map(f => subirImagenPerfil(f, "fixia/galeria/" + uid))) : (perfilActual.galeria || []);
      const descripcion = $("#perfilDescripcion").value.trim();
      const experiencia = $("#perfilExperiencia").value;
      const ubicacion = $("#perfilZona").value.trim();
      Object.assign(privado, {descripcion, experiencia, ubicacion});
      await setDoc(doc(db,"usuarios",uid), privado, {merge:true});
      const datosPublicos = {fotoUrl,portadaUrl,galeria,descripcion,experiencia,ubicacion,updatedAt:serverTimestamp()};
      if (perfilActual.tipoProveedor === "empresa") datosPublicos.nombreEmpresa = nombre;
      else datosPublicos.nombre = nombre;
      await setDoc(doc(db,"trabajadores_publicos",uid), datosPublicos, {merge:true});
      perfilActual = {...perfilActual,...privado,...datosPublicos,portadaUrl,galeria};
      if (perfilActual.tipoProveedor !== "empresa") await updateProfile(auth.currentUser,{displayName:nombre});
      mostrarPerfilTrabajador();
    } else {
      const telefono = $("#perfilTelefono").value.trim();
      const ubicacion = $("#perfilUbicacion").value.trim();
      Object.assign(privado,{telefono,ubicacion});
      await setDoc(doc(db,"usuarios",uid),privado,{merge:true});
      perfilActual = {...perfilActual,...privado};
      await updateProfile(auth.currentUser,{displayName:nombre});
      cargarPanelCliente();
    }
    actualizarInicioPorRol(auth.currentUser,perfilActual);
  } catch(error) {
    console.error("No se pudo actualizar el perfil:",error);
    mensaje.textContent = error.message || traducirErrorFirebase(error);
    boton.disabled = false;
  }
}

function mostrarPerfilTrabajador() {



  mostrarGeneral(`
    <span class="etiqueta">MI PERFIL PROFESIONAL</span>
    <h2>${escaparHTML(perfilActual?.tipoProveedor === "empresa" ? (perfilActual?.nombreEmpresa || "Empresa FIXIA") : (perfilActual?.nombre || "Trabajador FIXIA"))}</h2>
    <p><strong>Especialidad:</strong> ${escaparHTML(perfilActual?.especialidad || "Sin indicar")}</p>
    <p><strong>Ubicación:</strong> ${escaparHTML(perfilActual?.ubicacion || "Sin indicar")}</p>
    <p><strong>Experiencia:</strong> ${escaparHTML(perfilActual?.experiencia || "Sin indicar")}</p>
    <p><strong>Plan:</strong> ${escaparHTML(perfilActual?.plan || "Básico")}</p>
    <p><strong>Disponibilidad:</strong> ${perfilActual?.disponible === true ? "En línea" : "Fuera de línea"}</p>
    ${perfilActual?.fotoUrl ? `<img class="fixia-perfil-foto-grande" src="${escaparHTML(perfilActual.fotoUrl)}" alt="Foto de perfil">` : ""}
    ${perfilActual?.portadaUrl ? `<img class="fixia-perfil-portada" src="${escaparHTML(perfilActual.portadaUrl)}" alt="Portada">` : ""}
    <p><strong>Presentación:</strong> ${escaparHTML(perfilActual?.descripcion || "Aún no agregas una presentación.")}</p>
    ${Array.isArray(perfilActual?.galeria) && perfilActual.galeria.length ? `<div class="fixia-perfil-galeria">${perfilActual.galeria.map(url => `<img src="${escaparHTML(url)}" alt="Trabajo realizado">`).join("")}</div>` : ""}
    <button class="btn-enviar" id="editarMiPerfil">Editar perfil</button>
    <button class="btn-secundario" id="volverPanelPerfil">Volver a mi panel</button>
  `);
  $("#editarMiPerfil").addEventListener("click", abrirEditorPerfil);
  $("#volverPanelPerfil").addEventListener("click", cargarPanelTrabajador);
}

/* TRABAJOS QUE YA ACEPTÓ EL TRABAJADOR */
async function cargarMisTrabajosTrabajador() {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;

  mostrarGeneral(`
    <span class="etiqueta">PANEL DEL TRABAJADOR</span>
    <h2>Mis trabajos</h2>
    <p>Cargando tus trabajos...</p>
  `);

  try {
    const q = query(
      collection(db, "solicitudes"),
      where("workerUid", "==", auth.currentUser.uid),
      where("status", "in", ["aceptada", "pendiente_confirmacion", "completada"])
    );

    const resultado = await getDocs(q);

    const tarjetas = resultado.docs
      .map(d => tarjetaSolicitud(d.id, d.data(), true))
      .join("");

    contenidoGeneral.innerHTML = `
      <span class="etiqueta">PANEL DEL TRABAJADOR</span>
      <h2>Mis trabajos</h2>

      <div class="fixia-panel-botones">
        <button class="btn-enviar" id="btnDisponibles">Solicitudes disponibles</button>
        <button class="btn-enviar" id="btnMisTrabajos">Mis trabajos</button>
      </div>

      ${tarjetas || "<p>Aún no has aceptado ningún trabajo.</p>"}
    `;

    $("#btnDisponibles").addEventListener("click", cargarSolicitudesTrabajador);
    $("#btnMisTrabajos").addEventListener("click", cargarMisTrabajosTrabajador);

  } catch (error) {
    console.error(error);

    contenidoGeneral.innerHTML = `
      <h2>No se pudieron cargar tus trabajos</h2>
      <p>${escaparHTML(error.message)}</p>
    `;
  }
}

async function finalizarServicioConPrecio(solicitudId, boton, desdeInicio = false) {
  const campo = $("#montoServicio-" + CSS.escape(solicitudId));
  const amount = Number(campo?.value);
  if (!Number.isFinite(amount) || amount < 1 || amount > 10000) {
    alert("Ingresa el monto acordado entre S/ 1 y S/ 10 000.");
    return;
  }

  boton.disabled = true;
  try {
    const token = await tokenFirebaseActual();
    const response = await fetch("/api/payments/finish", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ solicitudId, amount })
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "No se pudo finalizar el servicio.");
    }
    if (desdeInicio) await mostrarPanelInicioTrabajador("trabajos", "El servicio quedó finalizado por ti. El cliente ya puede realizar el pago.");
    else await cargarMisTrabajosTrabajador();
  } catch (error) {
    alert(error.message || "No se pudo guardar el monto del servicio.");
    boton.disabled = false;
  }
}

/* PAGOS DE PRUEBA CON MERCADO PAGO */
async function tokenFirebaseActual() {
  if (!auth.currentUser) throw new Error("Inicia sesión para continuar.");
  return auth.currentUser.getIdToken();
}

async function iniciarPagoServicio(solicitudId, boton) {
  boton.disabled = true;
  try {
    const token = await tokenFirebaseActual();
    const response = await fetch("/api/payments/create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ solicitudId })
    });
    const data = await response.json();
    if (!response.ok || !data.checkoutUrl) {
      throw new Error(data.error || "No se pudo iniciar el pago.");
    }
    window.location.href = data.checkoutUrl;
  } catch (error) {
    alert(error.message || "No se pudo conectar con Mercado Pago.");
    boton.disabled = false;
  }
}

async function verificarPagoServicio(solicitudId, boton) {
  boton.disabled = true;
  try {
    const token = await tokenFirebaseActual();
    const response = await fetch("/api/payments/status", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ solicitudId })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudo verificar el pago.");
    if (data.status === "approved") {
      alert("Pago de prueba aprobado. El servicio quedó pagado correctamente.");
    } else if (data.status === "rejected") {
      alert("Mercado Pago rechazó o canceló el pago. Puedes iniciar otro intento.");
    } else {
      alert("El pago todavía está pendiente. Vuelve a verificarlo en unos momentos.");
    }
    await cargarMisSolicitudes();
  } catch (error) {
    alert(error.message || "No se pudo verificar el pago.");
    boton.disabled = false;
  }
}

async function continuarPagoServicio(solicitudId, boton) {
  boton.disabled = true;
  try {
    const token = await tokenFirebaseActual();
    const response = await fetch("/api/payments/status", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ solicitudId })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudo consultar la orden.");
    if (data.status === "approved") {
      alert("El pago ya figura como aprobado.");
      await cargarMisSolicitudes();
      return;
    }
    if (data.status === "rejected") {
      alert("La orden anterior fue cancelada o venció. Actualiza tus solicitudes para iniciar otro intento.");
      await cargarMisSolicitudes();
      return;
    }
    if (data.checkoutUrl) {
      window.location.href = data.checkoutUrl;
      return;
    }
    throw new Error("Mercado Pago no devolvió el enlace de esta orden. Verifica el pago nuevamente.");
  } catch (error) {
    alert(error.message || "No se pudo abrir Mercado Pago.");
    if (boton?.isConnected) boton.disabled = false;
  }
}

async function confirmarServicioConPago(solicitudId) {
  try {
    const token = await tokenFirebaseActual();
    const response = await fetch("/api/payments/confirm", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ solicitudId })
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "No se pudo confirmar el servicio.");
    }
    await cargarMisSolicitudes();
  } catch (error) {
    alert(error.message || "No se pudo confirmar el servicio.");
    await cargarMisSolicitudes();
  }
}

/* FINALIZAR Y CONFIRMAR SERVICIO */
async function cambiarEstadoServicio(id, accion) {
  if (!auth.currentUser) return;
  const refSolicitud = doc(db, "solicitudes", id);
  try {
    await runTransaction(db, async transaction => {
      const snap = await transaction.get(refSolicitud);
      if (!snap.exists()) throw new Error("La solicitud ya no existe.");
      const datos = snap.data();
      const uid = auth.currentUser.uid;

      if (accion === "finalizar") {
        if (perfilActual?.rol !== "trabajador" || datos.workerUid !== uid || datos.status !== "aceptada") {
          throw new Error("No puedes finalizar esta solicitud.");
        }
        transaction.update(refSolicitud, {
          status: "pendiente_confirmacion",
          workerFinishedAt: serverTimestamp()
        });
      } else {
        if (perfilActual?.rol !== "cliente" || datos.clientUid !== uid || datos.status !== "pendiente_confirmacion") {
          throw new Error("No puedes confirmar esta solicitud.");
        }
        transaction.update(refSolicitud, {
          status: "completada",
          clientConfirmedAt: serverTimestamp()
        });
      }
    });
    if (perfilActual?.rol === "trabajador") await cargarMisTrabajosTrabajador();
    else await cargarMisSolicitudes();
  } catch (error) {
    console.error("Error al actualizar el servicio:", error);
    alert(error.message || "No se pudo actualizar el servicio.");
    if (perfilActual?.rol === "trabajador") await cargarMisTrabajosTrabajador();
    else await cargarMisSolicitudes();
  }
}

/* ACEPTAR SOLICITUD */
async function aceptarSolicitud(id, desdeInicio = false) {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;
  if (perfilActual.disponible !== true) {
    alert("Ponte en línea antes de aceptar una solicitud.");
    return;
  }

  try {
    const solicitudRef = doc(db, "solicitudes", id);

    await runTransaction(db, async transaction => {
      const snap = await transaction.get(solicitudRef);

      if (!snap.exists()) {
        throw new Error("Esta solicitud ya no existe.");
      }

      const datos = snap.data();

      if (datos.status !== "publicada") {
        throw new Error("Otro trabajador ya aceptó esta solicitud.");
      }

      if (datos.category !== perfilActual.especialidad) {
        throw new Error("Esta solicitud no corresponde a tu especialidad.");
      }

      transaction.update(solicitudRef, {
        status: "aceptada",
        workerUid: auth.currentUser.uid,
        workerName: perfilActual.nombre || auth.currentUser.displayName || "Trabajador FIXIA",
        acceptedAt: serverTimestamp()
      });
    });

    if (desdeInicio) return true;

    mostrarGeneral(`
      <span class="etiqueta">SOLICITUD ACEPTADA</span>
      <h2>Has aceptado el trabajo</h2>
      <p>La solicitud quedó asignada a tu cuenta. Ya puedes iniciar el chat privado con el cliente desde tus trabajos aceptados.</p>
      <button class="btn-enviar" id="abrirChatRecienAceptado">Iniciar chat con el cliente</button>
      <button class="btn-enviar" id="volverSolicitudes">Ver más solicitudes</button>
      <button class="btn-enviar" id="verTrabajosAceptados">Ver mis trabajos aceptados</button>
    `);

    $("#abrirChatRecienAceptado").addEventListener("click", () => abrirChatSolicitud(id));
    $("#volverSolicitudes").addEventListener("click", cargarSolicitudesTrabajador);
    $("#verTrabajosAceptados").addEventListener("click", cargarMisTrabajosTrabajador);

  } catch (error) {
    console.error(error);
    if (desdeInicio) {
      alert(error.message || "No se pudo aceptar la solicitud.");
      return false;
    }

    mostrarGeneral(`
      <h2>No se pudo aceptar</h2>
      <p>${escaparHTML(error.message)}</p>
      <button class="btn-enviar" id="volverSolicitudes">Volver a solicitudes</button>
    `);

    $("#volverSolicitudes").addEventListener("click", cargarSolicitudesTrabajador);
  }
}

/* ABRIR ACCESO */
function abrirAcceso() {
  modalAcceso.classList.add("visible");
  seleccionRol.classList.remove("oculto");
  formularioCuenta.classList.add("oculto");
  formCuenta.reset();
  $("#mensajeCuenta").textContent = "";
  rolSeleccionado = "";
}

$("#bienvenidaRegistro").addEventListener("click", abrirAcceso);
$("#llamadaRegistro").addEventListener("click", abrirAcceso);

$("#cerrarAcceso").addEventListener("click", () => {
  modalAcceso.classList.remove("visible");
});

/* SELECCIÓN DE ROL */
$$(".rol").forEach(boton => {
  boton.addEventListener("click", () => {
    rolSeleccionado = boton.dataset.rol.toLowerCase();
    $("#tipoProveedorCuenta").value = "independiente";
    $("#nombreEmpresaCuenta").value = "";
    $("#nombreEmpresaCuenta").required = false;
    $("#camposEmpresaCuenta").classList.add("oculto");

    seleccionRol.classList.add("oculto");
    formularioCuenta.classList.remove("oculto");

    $("#etiquetaRol").textContent = "CUENTA DE " + rolSeleccionado.toUpperCase();

    $("#camposTrabajador").classList.toggle("oculto", rolSeleccionado !== "trabajador");
    $("#mapaUbicacionClienteCampos").classList.toggle("oculto", rolSeleccionado !== "cliente");

    cambiarModo("registro");
    setTimeout(() => {
      if (rolSeleccionado === "cliente") {
        iniciarMapaFixia({mapId:"mapaClienteCuenta",latId:"latClienteCuenta",lngId:"lngClienteCuenta",botonId:"ubicacionActualCliente",locationId:"ubicacionClienteCuenta"});
      } else {
        iniciarMapaFixia({mapId:"mapaTrabajadorCuenta",latId:"latTrabajadorCuenta",lngId:"lngTrabajadorCuenta",botonId:"ubicacionActualTrabajador",locationId:"ubicacionCuenta"});
      }
    }, 100);
  });
});

$("#tipoProveedorCuenta").addEventListener("change", () => {
  const esEmpresa = $("#tipoProveedorCuenta").value === "empresa";
  $("#camposEmpresaCuenta").classList.toggle("oculto", !esEmpresa);
  $("#nombreEmpresaCuenta").required = esEmpresa;
});

$("#volverRol").addEventListener("click", () => {
  formularioCuenta.classList.add("oculto");
  seleccionRol.classList.remove("oculto");
  formCuenta.reset();
  $("#mensajeCuenta").textContent = "";
});

/* CAMBIAR ENTRE REGISTRO E INICIO DE SESIÓN */
function cambiarModo(modo) {
  modoCuenta = modo;

  const esRegistro = modo === "registro";

  $("#modoRegistro").classList.toggle("activo", esRegistro);
  $("#modoLogin").classList.toggle("activo", !esRegistro);

  $("#tituloCuenta").textContent = esRegistro
    ? "Crear cuenta"
    : "Iniciar sesión";

  $("#descripcionCuenta").textContent = esRegistro
    ? "Completa tus datos para crear tu cuenta en FIXIA."
    : "Ingresa con el correo y la contraseña de tu cuenta.";

  $("#camposRegistro").classList.toggle("oculto", !esRegistro);

  $("#enviarCuenta").textContent = esRegistro
    ? "Crear cuenta"
    : "Ingresar";

  $("#nombreCuenta").required = esRegistro;
  $("#telefonoCuenta").required = esRegistro;
  const esTrabajador = rolSeleccionado === "trabajador";
  // La ubicación puede seleccionarse en el mapa; el texto queda como referencia opcional.
  $("#ubicacionClienteCuenta").required = false;

  $("#especialidadCuenta").required = esRegistro && esTrabajador;
  $("#ubicacionCuenta").required = false;
  $("#experienciaCuenta").required = esRegistro && esTrabajador;
  $("#aceptaCondicionesTrabajador").required = esRegistro && esTrabajador;

  const password = $("#contrasenaCuenta");

  password.minLength = 6;
  password.placeholder = "Mínimo 6 caracteres";

  $("#mensajeCuenta").textContent = "";
  $("#mensajeCuenta").className = "mensaje-cuenta";
}

$("#modoRegistro").addEventListener("click", () => cambiarModo("registro"));
$("#modoLogin").addEventListener("click", () => cambiarModo("login"));

/* DATOS DEL TRABAJADOR */
function datosUbicacionClienteCuenta() {
  const esTrabajador = rolSeleccionado === "trabajador";
  const ubicacionEscrita = esTrabajador ? $("#ubicacionCuenta").value.trim() : $("#ubicacionClienteCuenta").value.trim();
  const lat = Number(esTrabajador ? $("#latTrabajadorCuenta").value : $("#latClienteCuenta").value);
  const lng = Number(esTrabajador ? $("#lngTrabajadorCuenta").value : $("#lngClienteCuenta").value);
  const tieneCoordenadas = Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
    (esTrabajador ? $("#latTrabajadorCuenta").value && $("#lngTrabajadorCuenta").value : $("#latClienteCuenta").value && $("#lngClienteCuenta").value);
  const ubicacion = ubicacionEscrita || (tieneCoordenadas ? `Punto del mapa (${lat.toFixed(5)}, ${lng.toFixed(5)})` : "");
  return {ubicacion,ubicacionLat:lat,ubicacionLng:lng};
}

function datosTrabajadorDesdeFormulario() {
  const tipoProveedor = $("#tipoProveedorCuenta").value || "independiente";
  const nombreEmpresa = $("#nombreEmpresaCuenta").value.trim();
  return {
    tipoProveedor,
    nombreEmpresa: tipoProveedor === "empresa" ? nombreEmpresa : "",
    especialidad: $("#especialidadCuenta").value,
    ubicacion: datosUbicacionClienteCuenta().ubicacion,
    ubicacionLat: Number($("#latTrabajadorCuenta").value),
    ubicacionLng: Number($("#lngTrabajadorCuenta").value),
    experiencia: $("#experienciaCuenta").value,
    descripcion: tipoProveedor === "empresa" ? nombreEmpresa : `${$("#especialidadCuenta").value}. Experiencia: ${$("#experienciaCuenta").value.toLowerCase()}.`
  };
}

/* GUARDAR PERFIL EN FIRESTORE */
async function guardarPerfilNuevo(user, datos, rol) {
  const privado = {
    nombre: datos.nombre,
    telefono: datos.telefono || "",
    correo: user.email || "",
    rol,
    ...datosUbicacionClienteCuenta(),
    ...(rol === "trabajador" ? {
      condicionesTrabajadorAceptadas: datos.condicionesTrabajadorAceptadas === true,
      condicionesTrabajadorAceptadasAt: serverTimestamp()
    } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const batch = writeBatch(db);

  batch.set(doc(db, "usuarios", user.uid), privado);

  if (rol === "trabajador") {
    batch.set(doc(db, "trabajadores_publicos", user.uid), {
      nombre: datos.nombre,
      tipoProveedor: datos.tipoProveedor || "independiente",
      nombreEmpresa: datos.nombreEmpresa || "",
      especialidad: datos.especialidad,
      ubicacion: datos.ubicacion,
      ubicacionLat: datos.ubicacionLat,
      ubicacionLng: datos.ubicacionLng,
      experiencia: datos.experiencia,
      descripcion: datos.descripcion || "",
      plan: "Básico",
      disponible: false,
      createdAt: serverTimestamp()
    });
  }

  await batch.commit();
}

/* REGISTRO CON CORREO */
async function registrarConCorreo() {
  const nombre = $("#nombreCuenta").value.trim();
  const telefono = $("#telefonoCuenta").value.trim();
  const correo = $("#correoCuenta").value.trim();
  const contrasena = $("#contrasenaCuenta").value;

  if (contrasena.length < 6) {
    mostrarMensaje("La contraseña debe tener al menos 6 caracteres.");
    return;
  }

  const datos = { nombre, telefono, ...datosUbicacionClienteCuenta() };

  if (rolSeleccionado === "trabajador") {
    Object.assign(datos, datosTrabajadorDesdeFormulario());

    if (!datos.especialidad || !datos.ubicacion || !Number.isFinite(datos.ubicacionLat) || !Number.isFinite(datos.ubicacionLng) || !datos.experiencia ||
        (datos.tipoProveedor === "empresa" && !datos.nombreEmpresa)) {
      mostrarMensaje("Completa especialidad, ubicación y experiencia; si eres empresa, agrega su nombre comercial.");
      return;
    }
    if (!$("#aceptaCondicionesTrabajador").checked) {
      mostrarMensaje("Debes leer y aceptar las condiciones para crear una cuenta de trabajador.");
      return;
    }
    datos.condicionesTrabajadorAceptadas = true;
  }

  if (!datos.ubicacion || !Number.isFinite(datos.ubicacionLat) || !Number.isFinite(datos.ubicacionLng)) {
    mostrarMensaje("Selecciona tu ubicación en el mapa y escribe una dirección o referencia.");
    return;
  }

  $("#enviarCuenta").disabled = true;

  try {
    const credencial = await createUserWithEmailAndPassword(
      auth,
      correo,
      contrasena
    );

    await updateProfile(credencial.user, {
      displayName: nombre
    });

    await guardarPerfilNuevo(
      credencial.user,
      datos,
      rolSeleccionado
    );

    mostrarMensaje(
      "¡Cuenta creada! Tus datos se guardaron correctamente.",
      "exito"
    );

    setTimeout(() => modalAcceso.classList.remove("visible"), 1200);

  } catch (error) {
    console.error(error);
    mostrarMensaje(traducirErrorFirebase(error));

  } finally {
    $("#enviarCuenta").disabled = false;
  }
}

/* INICIAR SESIÓN CON CORREO */
async function iniciarConCorreo() {
  const correo = $("#correoCuenta").value.trim();
  const contrasena = $("#contrasenaCuenta").value;

  $("#enviarCuenta").disabled = true;

  try {
    const credencial = await signInWithEmailAndPassword(
      auth,
      correo,
      contrasena
    );

    const perfilSnap = await getDoc(
      doc(db, "usuarios", credencial.user.uid)
    );

    if (!perfilSnap.exists()) {
      mostrarMensaje(
        "Tu cuenta inició sesión, pero todavía no tiene un perfil registrado. Contacta con soporte."
      );
      return;
    }

    const perfil = perfilSnap.data();

    if (rolSeleccionado && perfil.rol !== rolSeleccionado) {
      mostrarMensaje(
        `Esta cuenta está registrada como ${perfil.rol}. Selecciona ese tipo de cuenta para ingresar.`
      );
      return;
    }

    mostrarMensaje("¡Bienvenido de nuevo a FIXIA!", "exito");

    setTimeout(() => modalAcceso.classList.remove("visible"), 1000);

  } catch (error) {
    console.error(error);
    mostrarMensaje(traducirErrorFirebase(error));

  } finally {
    $("#enviarCuenta").disabled = false;
  }
}

/* ENVIAR FORMULARIO DE CUENTA */
formCuenta.addEventListener("submit", async evento => {
  evento.preventDefault();

  if (!rolSeleccionado) {
    mostrarMensaje("Primero selecciona el tipo de cuenta.");
    return;
  }

  if (modoCuenta === "registro") {
    await registrarConCorreo();
  } else {
    await iniciarConCorreo();
  }
});

/* ACCESO CON GOOGLE */
async function accesoGoogle() {
  if (!rolSeleccionado) {
    mostrarMensaje("Selecciona primero si eres cliente o trabajador.");
    return;
  }

  const boton = $("#googleCuenta");
  boton.disabled = true;

  try {
    const resultado = await signInWithPopup(auth, proveedorGoogle);
    const user = resultado.user;

    const perfilRef = doc(db, "usuarios", user.uid);
    const perfilSnap = await getDoc(perfilRef);

    if (perfilSnap.exists()) {
      const perfil = perfilSnap.data();

      if (perfil.rol !== rolSeleccionado) {
        await signOut(auth);
        mostrarMensaje(`Esta cuenta está registrada como ${perfil.rol}. Selecciona ese tipo de cuenta.`);
        return;
      }

      mostrarMensaje(`Has ingresado con Google como ${perfil.rol}.`, "exito");
      setTimeout(() => modalAcceso.classList.remove("visible"), 1000);
      return;
    }

    const nombre = $("#nombreCuenta").value.trim()
      || user.displayName
      || "Usuario de FIXIA";

    const telefono = $("#telefonoCuenta").value.trim();

    const datos = { nombre, telefono, ...datosUbicacionClienteCuenta() };

    if (!telefono) {
      await signOut(auth);
      mostrarMensaje("Escribe tu número de teléfono antes de continuar con Google.");
      return;
    }

    if (rolSeleccionado === "trabajador") {
      Object.assign(datos, datosTrabajadorDesdeFormulario());

      if (!datos.especialidad || !datos.ubicacion || !Number.isFinite(datos.ubicacionLat) || !Number.isFinite(datos.ubicacionLng) || !datos.experiencia ||
          (datos.tipoProveedor === "empresa" && !datos.nombreEmpresa)) {
        await signOut(auth);
        mostrarMensaje("Completa especialidad, ubicación y experiencia; si eres empresa, agrega su nombre comercial.");
        return;
      }
      if (!$("#aceptaCondicionesTrabajador").checked) {
        await signOut(auth);
        mostrarMensaje("Debes leer y aceptar las condiciones para crear una cuenta de trabajador.");
        return;
      }
      datos.condicionesTrabajadorAceptadas = true;
    }

    if (!datos.ubicacion || !Number.isFinite(datos.ubicacionLat) || !Number.isFinite(datos.ubicacionLng)) {
      await signOut(auth);
      mostrarMensaje("Selecciona tu ubicación en el mapa y escribe una dirección o referencia.");
      return;
    }

    await guardarPerfilNuevo(user, datos, rolSeleccionado);

    mostrarMensaje("¡Cuenta de Google creada correctamente!", "exito");

    setTimeout(() => modalAcceso.classList.remove("visible"), 1000);

  } catch (error) {
    console.error(error);
    mostrarMensaje(traducirErrorFirebase(error));

  } finally {
    boton.disabled = false;
  }
}

$("#googleCuenta").addEventListener("click", accesoGoogle);
/* PANEL DE ADMINISTRACIÓN */
async function cargarPanelAdministrador() {
  if (!esCuentaAdmin()) {
    mostrarGeneral("<h2>Acceso denegado</h2><p>Esta cuenta no tiene permisos de administración.</p>");
    return;
  }
  mostrarGeneral("<span class='etiqueta'>FIXIA ADMIN</span><h2>Panel de administración</h2><p>Cargando información...</p>");
  try {
    const resultados = await Promise.all([
      getDocs(collection(db, "usuarios")),
      getDocs(collection(db, "trabajadores_publicos")),
      getDocs(collection(db, "solicitudes")),
      getDocs(collection(db, "pagos"))
    ]);
    const usuarios = resultados[0], trabajadores = resultados[1], solicitudesSnap = resultados[2], pagos = resultados[3];
    const solicitudes = solicitudesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const cantidad = estado => solicitudes.filter(s => s.status === estado).length;
    const recientes = solicitudes.sort((x,y) => (y.createdAt?.seconds || 0) - (x.createdAt?.seconds || 0)).slice(0,20);
    const listaSolicitudes = recientes.map(s =>
      "<article class='fixia-admin-item'><strong>" + escaparHTML(s.title || "Solicitud sin título") +
      "</strong><span>" + escaparHTML(s.category || "Sin categoría") + " · " + escaparHTML(s.status || "Sin estado") +
      "</span><small>Cliente: " + escaparHTML(s.clientName || "No indicado") +
      "</small><small>Ubicación: " + escaparHTML(s.location || "No indicada") + "</small></article>"
    ).join("");
    const listaTrabajadores = trabajadores.docs.slice(0,30).map(d => {
      const t = d.data();
      return "<article class='fixia-admin-item'><strong>" + escaparHTML(t.nombre || "Trabajador") +
        "</strong><span>" + escaparHTML(t.especialidad || "Sin especialidad") +
        "</span><small>" + escaparHTML(t.ubicacion || "Ubicación no indicada") +
        "</small><button type='button' class='btn-admin-retirar' data-borrar-registro-trabajador='" + escaparHTML(d.id) +
        "' >Borrar datos guardados</button></article>";
    }).join("");
    mostrarGeneral(
      "<span class='etiqueta'>FIXIA ADMINISTRADOR</span><h2>Panel de administración</h2><p>Resumen general de la plataforma.</p>" +
      "<div class='fixia-admin-resumen'>" +
      "<article><strong>" + usuarios.size + "</strong><span>Usuarios</span></article>" +
      "<article><strong>" + trabajadores.size + "</strong><span>Trabajadores</span></article>" +
      "<article><strong>" + solicitudes.length + "</strong><span>Solicitudes</span></article>" +
      "<article><strong>" + pagos.size + "</strong><span>Registros de pago</span></article></div>" +
      "<h3>Estado de solicitudes</h3><div class='fixia-admin-estados'>" +
      "<p>Publicadas: <strong>" + cantidad("publicada") + "</strong></p>" +
      "<p>Aceptadas: <strong>" + cantidad("aceptada") + "</strong></p>" +
      "<p>Por confirmar: <strong>" + cantidad("pendiente_confirmacion") + "</strong></p>" +
      "<p>Completadas: <strong>" + cantidad("completada") + "</strong></p></div>" +
      "<h3>Solicitudes recientes</h3><div class='fixia-admin-lista'>" + (listaSolicitudes || "<p>Aún no hay solicitudes.</p>") + "</div>" +
      "<h3>Trabajadores registrados</h3><p class='nota'>Después de eliminar una cuenta en Firebase Authentication, usa esta opción para borrar sus documentos de perfil que quedaron en Firestore. Se conservan las solicitudes y el historial.</p><div class='fixia-admin-lista'>" + (listaTrabajadores || "<p>Aún no hay trabajadores.</p>") + "</div>" +
      "<p class='nota'>Este panel muestra datos guardados en Firebase. Los pagos todavía no se procesan automáticamente.</p>" +
      "<button class='btn-enviar' id='actualizarPanelAdmin'>Actualizar información</button>"
    );
    $("#actualizarPanelAdmin")?.addEventListener("click", cargarPanelAdministrador);
  } catch (error) {
    console.error("Error al cargar el panel de administración:", error);
    mostrarGeneral("<h2>No se pudo cargar el panel</h2><p>" + escaparHTML(traducirErrorFirebase(error)) + "</p><p>Comprueba que las reglas de Firestore estén publicadas.</p>");
  }
}

/* INICIO DIFERENCIADO SEGÚN EL TIPO DE CUENTA */
function actualizarInicioPorRol(user, perfil) {
  const inicioRol = $("#inicioRol");
  const seccionServicios = $("#servicios");
  const seccionTrabajadores = $("#trabajadores");
  const llamada = document.querySelector(".llamada");
  const hero = document.querySelector(".bienvenida");
  if (!inicioRol || !hero) return;

  if (!user || !perfil || !["cliente", "trabajador"].includes(perfil.rol)) {
    inicioRol.classList.add("oculto");
    hero.classList.remove("oculto");
    [seccionServicios, seccionTrabajadores].forEach(s => s?.classList.remove("oculto"));
    llamada?.classList.remove("oculto");
    return;
  }

  hero.classList.add("oculto");
  inicioRol.classList.remove("oculto");

  if (perfil.rol === "cliente") {
    [seccionServicios, seccionTrabajadores].forEach(s => s?.classList.remove("oculto"));
    llamada?.classList.add("oculto");
    inicioRol.innerHTML = `
      <div class="fixia-home-rol cliente">
        <div class="cliente-bienvenida">
          <span class="etiqueta">PANEL DEL CLIENTE</span>
          <h1>¡Hola, ${escaparHTML(perfil.nombre || user.displayName || "cliente")}!</h1>
          <p>Administra tus solicitudes y encuentra al trabajador que necesitas desde un solo lugar.</p>
        </div>
        <div class="cliente-resumen" id="clienteHomeResumen">
          <article><span>📋</span><strong>—</strong><small>Solicitudes totales</small></article>
          <article><span>🟡</span><strong>—</strong><small>En proceso</small></article>
          <article><span>✅</span><strong>—</strong><small>Completadas</small></article>
        </div>
        <div class="cliente-acciones">
          <button class="cliente-accion principal" id="clienteHomeCrear"><span>＋</span><strong>Solicitar un servicio</strong><small>Publica el problema que necesitas resolver.</small></button>
          <button class="cliente-accion" data-cliente-panel="solicitudes"><span>📋</span><strong>Mis solicitudes</strong><small>Consulta estados, pagos y trabajadores asignados.</small></button>
          <button class="cliente-accion" id="clienteHomeBuscar"><span>🧰</span><strong>Buscar trabajadores</strong><small>Explora perfiles por especialidad y ubicación.</small></button>
        </div>
        <div class="cliente-como-funciona">
          <h2>¿Cómo funciona FIXIA?</h2>
          <div class="cliente-pasos">
            <article><b>01</b><strong>Publica tu necesidad</strong><p>Elige una categoría y describe el trabajo.</p></article>
            <article><b>02</b><strong>Coordina con el trabajador</strong><p>Cuando acepte, podrás conversar por el chat.</p></article>
            <article><b>03</b><strong>Revisa y confirma</strong><p>Comprueba el monto y confirma cuando el servicio termine.</p></article>
          </div>
        </div>
        <section class="cliente-panel-contenido" id="homePanelCliente" aria-live="polite">
          <div class="cliente-panel-vacio"><span>👋</span><h2>¿Qué necesitas hacer hoy?</h2><p>Selecciona una de las opciones para comenzar.</p></div>
        </section>
      </div>`;
    cargarResumenInicioCliente();
  } else {
    [seccionServicios, llamada].forEach(s => s?.classList.add("oculto"));
    seccionTrabajadores?.classList.add("oculto");
    const enLinea = perfil.disponible === true;
    const planActual = perfil.plan || "Básico";
    inicioRol.innerHTML = `
      <div class="fixia-home-rol trabajador">
        <span class="etiqueta">ESPACIO DEL TRABAJADOR</span>
        <h1>¡Bienvenido, ${escaparHTML(perfil.nombre || user.displayName || "trabajador")}!</h1>
        <p class="fixia-home-descripcion">Tu especialidad es <strong>${escaparHTML(perfil.especialidad || "Por completar")}</strong>. Aquí puedes gestionar tu disponibilidad, revisar solicitudes de clientes y atender tus trabajos.</p>
        <div class="fixia-estado-home ${enLinea ? "en-linea" : "fuera-linea"}">${enLinea ? "● Estás en línea y puedes recibir solicitudes" : "○ Estás fuera de línea"}</div>
        <div class="fixia-home-opciones">
          <button class="fixia-home-opcion fixia-home-disponibilidad" id="homeDisponibilidad">
            <span>◉</span><strong>${enLinea ? "Ponerme fuera de línea" : "Ponerme en línea"}</strong><small>Cambiar mi disponibilidad</small>
          </button>
          <button class="fixia-home-opcion" data-home-panel="solicitudes">
            <span>📥</span><strong>Ver solicitudes disponibles</strong><small>Pedidos de clientes de tu especialidad</small>
          </button>
          <button class="fixia-home-opcion" data-home-panel="trabajos">
            <span>🧰</span><strong>Mis trabajos aceptados</strong><small>Revisar y gestionar mis servicios</small>
          </button>
          <button class="fixia-home-opcion" data-home-panel="planes">
            <span>⭐</span><strong>Mi plan: ${escaparHTML(planActual)}</strong><small>Ver beneficios y cambiar de plan</small>
          </button>
        </div>
        <section class="fixia-home-panel" id="homePanelTrabajador" aria-live="polite">
          <p>Selecciona una opción para ver su contenido aquí.</p>
        </section>
      </div>`;

  }
}

/* PANEL Y RESUMEN DEL CLIENTE EN LA PÁGINA PRINCIPAL */
async function cargarResumenInicioCliente() {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") return;
  const resumen = $("#clienteHomeResumen");
  if (!resumen) return;
  try {
    const q = query(collection(db, "solicitudes"), where("clientUid", "==", auth.currentUser.uid));
    const snap = await getDocs(q);
    const solicitudes = snap.docs.map(d => d.data());
    const enProceso = solicitudes.filter(s => ["publicada", "aceptada", "pendiente_confirmacion"].includes(s.status)).length;
    const completadas = solicitudes.filter(s => s.status === "completada").length;
    resumen.innerHTML = `
      <article><span>📋</span><strong>${solicitudes.length}</strong><small>Solicitudes totales</small></article>
      <article><span>🟡</span><strong>${enProceso}</strong><small>En proceso</small></article>
      <article><span>✅</span><strong>${completadas}</strong><small>Completadas</small></article>`;
  } catch (error) {
    console.warn("No se pudo cargar el resumen del cliente:", error);
    resumen.innerHTML = "<p>No se pudo cargar el resumen de tus solicitudes.</p>";
  }
}

async function mostrarPanelInicioCliente(seccion) {
  const panel = $("#homePanelCliente");
  if (!panel || perfilActual?.rol !== "cliente" || !auth.currentUser) return;
  panel.innerHTML = '<p class="fixia-panel-cargando">Cargando tus solicitudes...</p>';
  try {
    const q = query(collection(db, "solicitudes"), where("clientUid", "==", auth.currentUser.uid));
    const snap = await getDocs(q);
    const solicitudes = snap.docs
      .map(d => ({ id: d.id, data: d.data() }))
      .sort((a,b) => (b.data.createdAt?.seconds || 0) - (a.data.createdAt?.seconds || 0));
    if (seccion !== "solicitudes") return;
    panel.innerHTML = `
      <div class="cliente-panel-titulo"><span class="etiqueta">SEGUIMIENTO</span><h2>Mis solicitudes</h2><p>Aquí puedes revisar el avance de cada servicio que has publicado.</p></div>
      <div class="cliente-lista-solicitudes">
        ${solicitudes.map(item => tarjetaSolicitud(item.id, item.data, false)).join("") || '<div class="cliente-panel-vacio"><span>📭</span><h3>Aún no tienes solicitudes</h3><p>Cuando publiques un servicio, aparecerá aquí para que puedas seguirlo.</p><button class="btn-principal" id="clientePanelCrear">Crear mi primera solicitud</button></div>'}
      </div>`;
    $("#clientePanelCrear")?.addEventListener("click", () => solicitarServicio());
    panel.scrollIntoView({behavior:"smooth",block:"nearest"});
  } catch (error) {
    console.error("No se pudieron cargar las solicitudes del cliente:", error);
    panel.innerHTML = '<h2>No se pudieron cargar tus solicitudes</h2><p>Inténtalo nuevamente en unos momentos.</p>';
  }
}

/* CONTENIDO DEL PANEL DEL TRABAJADOR DENTRO DEL INICIO */
async function mostrarPanelInicioTrabajador(seccion, aviso = "") {
  const panel = $("#homePanelTrabajador");
  if (!panel || perfilActual?.rol !== "trabajador") return;
  panel.innerHTML = '<p class="fixia-panel-cargando">Cargando información...</p>';

  if (seccion === "planes") {
    const actual = perfilActual.plan || "Básico";
    const planes = [
      { nombre: "Básico", icono: "🌱", beneficio: "Perfil profesional estándar y recepción de solicitudes de tu especialidad." },
      { nombre: "Plus", icono: "⭐", beneficio: "Incluye distintivo Plus y prioridad visual frente a perfiles Básicos." },
      { nombre: "Premium", icono: "🚀", beneficio: "Incluye distintivo Premium y prioridad máxima en la lista de trabajadores." }
    ];
    panel.innerHTML = `
      <div class="fixia-panel-titulo"><span class="etiqueta">MIS PLANES</span><h2>Elige tu plan</h2><p>Los planes se activan gratis en esta demostración.</p></div>
      ${aviso ? `<p class="mensaje-cuenta exito">${escaparHTML(aviso)}</p>` : ""}
      <div class="fixia-plan-grid">
        ${planes.map(plan => `
          <article class="fixia-plan-card ${plan.nombre === "Premium" ? "fixia-plan-premium" : plan.nombre === "Plus" ? "fixia-plan-plus" : ""}">
            <span class="fixia-plan-icono">${plan.icono}</span><h3>${plan.nombre}</h3>
            <strong>${plan.nombre === "Básico" ? "Gratis" : "Demo gratuita"}</strong>
            <p>${plan.beneficio}</p>
            <button class="btn-enviar" data-activar-plan="${plan.nombre}" ${actual === plan.nombre ? "disabled" : ""}>${actual === plan.nombre ? "Plan activo" : "Activar " + plan.nombre}</button>
          </article>`).join("")}
      </div>
      <p class="nota">No se realizan cobros ni renovaciones. Los distintivos y el orden de aparición se aplican dentro de FIXIA.</p>`;
    return;
  }

  try {
    const consulta = seccion === "solicitudes"
      ? query(collection(db, "solicitudes"), where("category", "==", perfilActual.especialidad), where("status", "==", "publicada"))
      : query(collection(db, "solicitudes"), where("workerUid", "==", auth.currentUser.uid), where("status", "in", ["aceptada", "pendiente_confirmacion", "completada"]));
    const resultado = await getDocs(consulta);
    const tarjetas = resultado.docs.map(d => tarjetaSolicitud(d.id, d.data(), true)).join("");
    const titulo = seccion === "solicitudes" ? "Solicitudes disponibles" : "Mis trabajos aceptados";
    panel.innerHTML = `
      <div class="fixia-panel-titulo"><span class="etiqueta">${seccion === "solicitudes" ? "OPORTUNIDADES" : "MIS SERVICIOS"}</span><h2>${titulo}</h2>
      <p>Especialidad: <strong>${escaparHTML(perfilActual.especialidad || "No indicada")}</strong></p></div>
      ${aviso ? `<p class="mensaje-cuenta exito">${escaparHTML(aviso)}</p>` : ""}
      ${tarjetas || `<p class="fixia-panel-vacio">${seccion === "solicitudes" ? "Todavía no hay solicitudes publicadas para tu especialidad." : "Aún no has aceptado ningún trabajo."}</p>`}`;
  } catch (error) {
    console.error("No se pudo cargar el panel del trabajador:", error);
    panel.innerHTML = '<h2>No se pudo cargar esta sección</h2><p>Revisa tu conexión e inténtalo nuevamente.</p>';
  }
}

$("#inicioRol").addEventListener("click", async evento => {
  if (perfilActual?.rol === "cliente") {
    const crear = evento.target.closest("#clienteHomeCrear");
    if (crear) { solicitarServicio(); return; }
    const buscar = evento.target.closest("#clienteHomeBuscar");
    if (buscar) { $("#trabajadores")?.scrollIntoView({behavior:"smooth"}); return; }
    const panelCliente = evento.target.closest("[data-cliente-panel]");
    if (panelCliente) { await mostrarPanelInicioCliente(panelCliente.dataset.clientePanel); return; }
    const eliminarCliente = evento.target.closest("[data-eliminar-solicitud]");
    if (eliminarCliente) { await eliminarSolicitudCliente(eliminarCliente.dataset.eliminarSolicitud, eliminarCliente); return; }
    const chatCliente = evento.target.closest("[data-chat-solicitud]");
    if (chatCliente) { await abrirChatSolicitud(chatCliente.dataset.chatSolicitud); return; }
    const pagarCliente = evento.target.closest("[data-pagar-solicitud]");
    if (pagarCliente) { await iniciarPagoServicio(pagarCliente.dataset.pagarSolicitud, pagarCliente); return; }
    const continuarCliente = evento.target.closest("[data-continuar-pago]");
    if (continuarCliente) { await continuarPagoServicio(continuarCliente.dataset.continuarPago, continuarCliente); return; }
    const verificarCliente = evento.target.closest("[data-verificar-pago]");
    if (verificarCliente) { await verificarPagoServicio(verificarCliente.dataset.verificarPago, verificarCliente); return; }
    const confirmarCliente = evento.target.closest("[data-confirmar-solicitud]");
    if (confirmarCliente) { await confirmarServicioConPago(confirmarCliente.dataset.confirmarSolicitud); return; }
    return;
  }
  const disponibilidad = evento.target.closest("#homeDisponibilidad");
  if (disponibilidad) {
    disponibilidad.disabled = true;
    await cambiarDisponibilidadTrabajador();
    return;
  }
  const opcion = evento.target.closest("[data-home-panel]");
  if (opcion) {
    await mostrarPanelInicioTrabajador(opcion.dataset.homePanel);
    return;
  }
  const plan = evento.target.closest("[data-activar-plan]");
  if (plan) {
    plan.disabled = true;
    await activarPlanTrabajador(plan.dataset.activarPlan, true);
    return;
  }
  const aceptar = evento.target.closest("[data-aceptar-solicitud]");
  if (aceptar) {
    aceptar.disabled = true;
    const aceptada = await aceptarSolicitud(aceptar.dataset.aceptarSolicitud, true);
    await mostrarPanelInicioTrabajador(aceptada ? "trabajos" : "solicitudes", aceptada ? "Solicitud aceptada correctamente." : "Revisa el estado de la solicitud e inténtalo nuevamente.");
    return;
  }
  const chat = evento.target.closest("[data-chat-solicitud]");
  if (chat) {
    await abrirChatSolicitud(chat.dataset.chatSolicitud);
    return;
  }
  const finalizar = evento.target.closest("[data-finalizar-solicitud]");
  if (finalizar) {
    await finalizarServicioConPrecio(finalizar.dataset.finalizarSolicitud, finalizar, true);
  }
});

/* SESIÓN Y NAVEGACIÓN */
function actualizarNavegacion(user, perfil) {
  const botonAcceso = $("#abrirAcceso");
  const botonRegistro = $("#abrirRegistro");

  if (user && perfil) {
    botonAcceso.textContent = perfil.nombre || user.displayName || "Mi cuenta";

    botonAcceso.onclick = (evento) => {
      evento.preventDefault();

      mostrarGeneral(`
        <span class="etiqueta">MI CUENTA</span>
        <h2>${escaparHTML(perfil.nombre || "Usuario")}</h2>
        <p><strong>Correo:</strong> ${escaparHTML(user.email || "")}</p>
        <p><strong>Tipo:</strong> ${escaparHTML(perfil.rol || "")}</p>

        ${
          esCuentaAdmin(user)
            ? `
              <button class="btn-enviar" id="abrirPanelAdministrador">Panel de administración</button>
            `
            : perfil.rol === "trabajador"
            ? `
              <button class="btn-enviar" id="abrirPanelTrabajador">
                Abrir mi panel de trabajador
              </button>
            `
            : `
              <button class="btn-enviar" id="abrirPanelCliente">
                Abrir mi panel de cliente
              </button>
            `
        }

        <button class="btn-enviar" id="cerrarSesion">
          Cerrar sesión
        </button>
      `);

      const panelAdministrador = $("#abrirPanelAdministrador");
      if (panelAdministrador) panelAdministrador.addEventListener("click", cargarPanelAdministrador);

      const panelTrabajador = $("#abrirPanelTrabajador");

      if (panelTrabajador) {
        panelTrabajador.addEventListener("click", cargarPanelTrabajador);
      }

      const panelCliente = $("#abrirPanelCliente");

      if (panelCliente) {
        panelCliente.addEventListener("click", cargarPanelCliente);
      }
    };

    botonRegistro.classList.add("oculto");
    botonRegistro.onclick = null;

  } else {
    botonAcceso.textContent = "Ingresar";

    botonAcceso.onclick = (evento) => {
      evento.preventDefault();
      abrirAcceso();
    };

    botonRegistro.classList.remove("oculto");

    botonRegistro.onclick = (evento) => {
      evento.preventDefault();
      abrirAcceso();
    };
  }
}

/* COMPROBAR SESIÓN */
onAuthStateChanged(auth, async user => {
  usuarioActual = user;

  if (!user) {
    perfilActual = null;
    actualizarNavegacion(null, null);
    actualizarInicioPorRol(null, null);
    return;
  }

  try {
    const snap = await getDoc(
      doc(db, "usuarios", user.uid)
    );

    perfilActual = snap.exists()
      ? snap.data()
      : (esCuentaAdmin(user) ? { nombre: user.displayName || "Administrador FIXIA", rol: "administrador" } : null);

    if (perfilActual?.rol === "trabajador") {
      const trabajadorSnap = await getDoc(
        doc(db, "trabajadores_publicos", user.uid)
      );

      if (trabajadorSnap.exists()) {
        perfilActual = {
          ...perfilActual,
          ...trabajadorSnap.data()
        };
      }
    }

    actualizarNavegacion(user, perfilActual);
    actualizarInicioPorRol(user, perfilActual);

    if (perfilActual) {
      modalAcceso.classList.remove("visible");
    } else {
      console.error(
        "La cuenta autenticada no tiene perfil en Firestore:",
        user.uid
      );
    }

  } catch (error) {
    console.error("No se pudo cargar el perfil:", error);
  }
});

/* FUNCIÓN PARA EVITAR INSERTAR HTML INSEGURO */
function escaparHTML(valor = "") {
  return String(valor).replace(/[&<>"']/g, caracter => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caracter]);
}

/* CARGAR TRABAJADORES PÚBLICOS */
async function cargarTrabajadores() {
  try {
    const resultado = await getDocs(
      collection(db, "trabajadores_publicos")
    );

    const lista = $("#listaTrabajadores");
    lista.querySelectorAll(".trabajador-real").forEach(tarjeta => tarjeta.remove());
    if (!resultado.empty) {
      lista.querySelectorAll(".trabajador:not(.trabajador-real)").forEach(tarjeta => tarjeta.remove());
    }

    const prioridadPlan = { Premium: 0, Plus: 1, "Básico": 2 };
    const documentosOrdenados = [...resultado.docs].sort((a, b) =>
      (prioridadPlan[a.data().plan || "Básico"] ?? 2) - (prioridadPlan[b.data().plan || "Básico"] ?? 2)
    );

    documentosOrdenados.forEach(documento => {
      const trabajador = documento.data();
      const tarjeta = document.createElement("article");

      tarjeta.className = "trabajador trabajador-real";
      const planTrabajador = trabajador.plan || "Básico";
      if (planTrabajador === "Premium") tarjeta.classList.add("fixia-destacado-premium");
      else if (planTrabajador === "Plus") tarjeta.classList.add("fixia-destacado-plus");
      tarjeta.dataset.categoria = trabajador.especialidad || "";
      const esEmpresa = trabajador.tipoProveedor === "empresa";
      const nombreVisible = esEmpresa ? (trabajador.nombreEmpresa || "Empresa FIXIA") : (trabajador.nombre || "Trabajador FIXIA");
      tarjeta.dataset.nombre = nombreVisible;

      tarjeta.innerHTML = `
        ${trabajador.fotoUrl ? `<img class="fixia-avatar-imagen" src="${escaparHTML(trabajador.fotoUrl)}" alt="Foto de ${escaparHTML(nombreVisible)}">` : `<div class="avatar">${esEmpresa ? "🏢" : "🧰"}</div>`}
        <span class="especialidad">${escaparHTML(trabajador.especialidad || "Servicio")}</span>
        <span class="fixia-tipo-proveedor">${esEmpresa ? "EMPRESA" : "INDEPENDIENTE"}</span>
        <h3>${escaparHTML(nombreVisible)}</h3>

        <p>
          ${escaparHTML(trabajador.descripcion || "Trabajador registrado en FIXIA.")}
        </p>

        <span class="ubicacion">
          📍 ${escaparHTML(trabajador.ubicacion || "Ubicación no indicada")}
        </span>
        <span class="fixia-trabajador-meta">${trabajador.disponible === true ? "🟢 En línea" : "⚪ Fuera de línea"}</span>
        ${planTrabajador !== "Básico" ? '<span class="fixia-plan-beneficio">Perfil destacado</span>' : ""}

        <button class="btn-perfil" type="button">
          Ver perfil
        </button>
      `;

      tarjeta.querySelector("button").addEventListener("click", async () => {
        const resenasSnap = await getDocs(query(collection(db, "resenas"), where("workerUid", "==", documento.id)));
        const resenas = resenasSnap.docs.map(d => d.data());
        const promedio = resenas.length ? resenas.reduce((s, r) => s + Number(r.rating || 0), 0) / resenas.length : 0;
        const resenasHTML = resenas.slice(-5).reverse().map(r => `<p class="fixia-resena"><strong>${"⭐".repeat(Number(r.rating || 0))}</strong><br>${escaparHTML(r.comment || "Sin comentario")}</p>`).join("") || "<p>Aún no hay reseñas.</p>";
        mostrarGeneral(`
          <span class="etiqueta">PERFIL ${esEmpresa ? "DE EMPRESA" : "DEL TRABAJADOR"}</span>
          ${trabajador.portadaUrl ? `<img class="fixia-perfil-portada" src="${escaparHTML(trabajador.portadaUrl)}" alt="Portada de perfil">` : ""}
          ${trabajador.fotoUrl ? `<img class="fixia-perfil-foto-grande" src="${escaparHTML(trabajador.fotoUrl)}" alt="Foto de perfil">` : ""}
          <h2>${escaparHTML(nombreVisible)}</h2>
          <p><strong>Tipo:</strong> ${esEmpresa ? "Empresa" : "Trabajador independiente"}</p>

          <p><strong>Calificación:</strong> ${resenas.length ? "⭐ " + promedio.toFixed(1) + "/5 · " + resenas.length + " reseñas" : "Aún sin reseñas"}</p>
          <h3>Opiniones de clientes</h3>
          ${resenasHTML}
          <p>
            <strong>Especialidad:</strong>
            ${escaparHTML(trabajador.especialidad || "No indicada")}
          </p>

          <p>
            <strong>Ubicación:</strong>
            ${escaparHTML(trabajador.ubicacion || "No indicada")}
          </p>

          <p>
            <strong>Experiencia:</strong>
            ${escaparHTML(trabajador.experiencia || "No indicada")}
          </p>

          <p>
            ${escaparHTML(trabajador.descripcion || "")}
          </p>
          <p><strong>Disponibilidad:</strong> ${trabajador.disponible === true ? "En línea" : "Fuera de línea"}</p>
          ${Array.isArray(trabajador.galeria) && trabajador.galeria.length ? `<h3>Trabajos realizados</h3><div class="fixia-perfil-galeria">${trabajador.galeria.map(url => `<img src="${escaparHTML(url)}" alt="Trabajo realizado">`).join("")}</div>` : ""}
          <button class="btn-enviar" id="solicitarPerfilReal">
            Solicitar servicio
          </button>
        `);

        $("#solicitarPerfilReal").addEventListener("click", () => {
          modalGeneral.classList.remove("visible");
          solicitarServicio();
        });
      });

      lista.append(tarjeta);
    });

    aplicarFiltroActual();

  } catch (error) {
    console.error(
      "No se pudieron cargar los trabajadores:",
      error
    );
  }
}

/* BUSCADOR Y CATEGORÍAS */
const buscador = $("#buscador");
const categorias = $$(".categoria");
const sinResultados = $("#sinResultados");

function normalizar(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function aplicarFiltroActual() {
  const busqueda = normalizar(buscador.value);
  const tarjetas = $$(".trabajador");

  let encontrados = 0;

  tarjetas.forEach(tarjeta => {
    const coincide = !busqueda ||
      normalizar(tarjeta.textContent).includes(busqueda);

    tarjeta.style.display = coincide ? "" : "none";

    if (coincide) encontrados++;
  });

  categorias.forEach(categoria => {
    categoria.style.display =
      !busqueda ||
      normalizar(categoria.textContent).includes(busqueda)
        ? ""
        : "none";
  });

  sinResultados.style.display =
    encontrados === 0 ? "block" : "none";
}

function filtrarServicios(texto) {
  buscador.value = texto;
  aplicarFiltroActual();
}

$("#buscar").addEventListener("click", () => {
  filtrarServicios(buscador.value);

  $("#trabajadores").scrollIntoView({
    behavior: "smooth"
  });
});

buscador.addEventListener("keydown", evento => {
  if (evento.key === "Enter") {
    filtrarServicios(buscador.value);

    $("#trabajadores").scrollIntoView({
      behavior: "smooth"
    });
  }
});

categorias.forEach(categoria => {
  categoria.addEventListener("click", () => {
    const seleccion = categoria.dataset.categoria;

    categorias.forEach(item => {
      item.classList.remove("seleccionada");
    });

    categoria.classList.add("seleccionada");

    solicitarServicio(seleccion);
  });
});

/* PERFILES DE EJEMPLO */
const perfiles = {
  "Carlos Ramírez": {
    especialidad: "Electricidad",
    descripcion: "Perfil de ejemplo dedicado a instalaciones y mantenimiento eléctrico.",
    ubicacion: "Chimbote"
  },

  "José Torres": {
    especialidad: "Gasfitería",
    descripcion: "Perfil de ejemplo dedicado a reparación de tuberías y conexiones.",
    ubicacion: "Nuevo Chimbote"
  },

  "Miguel López": {
    especialidad: "Computación",
    descripcion: "Perfil de ejemplo dedicado a soporte técnico y mantenimiento de computadoras.",
    ubicacion: "Chimbote"
  }
};

$$(".btn-perfil").forEach(boton => {
  boton.addEventListener("click", () => {
    const nombre = boton.dataset.perfil;
    const perfil = perfiles[nombre];

    if (!perfil) return;

    mostrarGeneral(`
      <span class="etiqueta">PERFIL DE EJEMPLO</span>

      <h2>${escaparHTML(nombre)}</h2>

      <p>
        <strong>Especialidad:</strong>
        ${escaparHTML(perfil.especialidad)}
      </p>

      <p>
        <strong>Ubicación:</strong>
        ${escaparHTML(perfil.ubicacion)}
      </p>

      <p>${escaparHTML(perfil.descripcion)}</p>

      <p class="nota">
        Este perfil es una muestra y no corresponde a una cuenta registrada.
      </p>

      <button class="btn-enviar" id="solicitarPerfil">
        Solicitar servicio
      </button>
    `);

    $("#solicitarPerfil").addEventListener("click", () => {
      modalGeneral.classList.remove("visible");
      solicitarServicio();
    });
  });
});

/* PLANES */
$$( ".btn-plan" ).forEach(boton => {
  boton.addEventListener("click", async () => {
    const plan = boton.dataset.plan;
    if (auth.currentUser && perfilActual?.rol === "trabajador") {
      await activarPlanTrabajador(plan);
      return;
    }
    mostrarGeneral(`
      <span class="etiqueta">PLANES DEMOSTRATIVOS</span>
      <h2>Plan ${escaparHTML(plan)}</h2>
      <p>${plan === "Básico" ? "Perfil profesional y recepción de solicitudes." : plan === "Plus" ? "Distintivo Plus y prioridad visual frente a perfiles Básicos." : "Distintivo Premium y prioridad máxima en la lista de trabajadores."}</p>
      <p class="nota">Para activar un plan, ingresa con una cuenta de trabajador. No se realizan cobros.</p>
      <button class="btn-enviar" id="irCuentaPlan">Ingresar como trabajador</button>
    `);
    $("#irCuentaPlan").addEventListener("click", () => {
      modalGeneral.classList.remove("visible");
      abrirAcceso();
    });
  });
});
 
/* ERRORES DE FIREBASE */
function traducirErrorFirebase(error) {
  const codigo = error?.code || "";

  const mensajes = {
    "auth/email-already-in-use":
      "Este correo ya tiene una cuenta. Inicia sesión.",

    "auth/invalid-email":
      "El correo electrónico no tiene un formato válido.",

    "auth/weak-password":
      "La contraseña debe tener al menos 6 caracteres.",

    "auth/invalid-credential":
      "El correo o la contraseña son incorrectos.",

    "auth/user-not-found":
      "No existe una cuenta con ese correo.",

    "auth/wrong-password":
      "La contraseña es incorrecta.",

    "auth/popup-closed-by-user":
      "Cerraste la ventana de Google antes de terminar.",

    "auth/popup-blocked":
      "El navegador bloqueó la ventana emergente. Permite las ventanas emergentes para este sitio.",

    "auth/unauthorized-domain":
      "Este dominio no está autorizado en Firebase Authentication.",

    "permission-denied":
      "Firebase rechazó la operación por las reglas de Firestore. Revisa las reglas publicadas."
  };

  return mensajes[codigo] ||
    `No se pudo completar la operación (${codigo || "error"}). Revisa la conexión e inténtalo nuevamente.`;
}

/* ESTILOS DEL SISTEMA DE SOLICITUDES */
const estilosSolicitudes = document.createElement("style");

estilosSolicitudes.textContent = `
  .fixia-form-solicitud {
    display: grid;
    gap: 9px;
    margin-top: 18px;
  }

  .fixia-form-solicitud label {
    font-weight: 600;
    margin-top: 5px;
  }

  .fixia-form-solicitud input,
  .fixia-form-solicitud select,
  .fixia-form-solicitud textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 12px;
    border: 1px solid #d7dce5;
    border-radius: 10px;
    font: inherit;
    background: #fff;
    color: #172033;
  }

  .fixia-form-solicitud textarea {
    resize: vertical;
  }

  .fixia-ayuda {
    color: #687386;
    font-size: .85rem;
  }

  .fixia-panel-botones {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 14px 0;
  }

  .fixia-solicitud-card {
    border: 1px solid #e0e5ed;
    border-radius: 14px;
    padding: 16px;
    margin: 14px 0;
    background: #fff;
  }

  .fixia-solicitud-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .fixia-estado {
    font-size: .8rem;
    border-radius: 20px;
    padding: 5px 10px;
    background: #eaf2ff;
    color: #2454a6;
  }

  #publicarSolicitud:disabled {
    opacity: .6;
    cursor: wait;
  }
`;

document.head.append(estilosSolicitudes);

const estilosAdmin = document.createElement("style");
estilosAdmin.textContent = ".fixia-admin-resumen{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:18px 0}.fixia-admin-resumen article,.fixia-admin-item{padding:13px;border:1px solid #e0e5ed;border-radius:10px;background:#f8fbff}.fixia-admin-resumen strong{display:block;font-size:25px;color:#123c70}.fixia-admin-resumen span,.fixia-admin-item span,.fixia-admin-item small{display:block;color:#64748b;font-size:13px;margin-top:5px}.fixia-admin-estados{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 20px}.fixia-admin-estados p{padding:10px;background:#f4f8fc;border-radius:8px;font-size:13px}.fixia-admin-lista{display:grid;gap:8px;margin:12px 0 22px}.fixia-admin-item strong{display:block;color:#123c70}";
document.head.append(estilosAdmin);


/* CERRAR MODALES */
[modalAcceso, modalGeneral].forEach(modal => {
  modal.addEventListener("click", evento => {
    if (evento.target === modal) {
      modal.classList.remove("visible");
    }
  });
});

/* BARRA DE PROGRESO Y VOLVER ARRIBA */
const progreso = $("#progreso");
const volverArriba = $("#volverArriba");

window.addEventListener("scroll", () => {
  const altura =
    document.documentElement.scrollHeight - window.innerHeight;

  const porcentaje = altura > 0
    ? (window.scrollY / altura) * 100
    : 0;

  progreso.style.width = porcentaje + "%";

  volverArriba.style.display =
    window.scrollY > 350 ? "block" : "none";
});

volverArriba.addEventListener("click", () => {
  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
});

/* SECCIÓN ACTIVA */
const secciones = $$("main section[id]");
const enlacesNavegacion = $$(".navegacion a");

window.addEventListener("scroll", () => {
  let actual = "";

  secciones.forEach(seccion => {
    if (window.scrollY >= seccion.offsetTop - 150) {
      actual = seccion.id;
    }
  });

  enlacesNavegacion.forEach(enlace => {
    enlace.classList.toggle(
      "activo",
      enlace.getAttribute("href") === "#" + actual
    );
  });
});

/* INICIO */
cargarTrabajadores();