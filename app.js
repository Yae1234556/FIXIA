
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
  getDoc,
  writeBatch,
  collection,
  getDocs,
  serverTimestamp,
  setDoc,
  query,
  where,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

/* FIREBASE */

const firebaseConfig = {
  apiKey: "AIzaSyB2AP9qXTG94V6USghdC4iqxuDy1zZNrg",
  authDomain: "fixia-5e65f.firebaseapp.com",
  projectId: "fixia-5e65f",
  storageBucket: "fixia-5e65f.firebasestorage.app",
  messagingSenderId: "822896360390",
  appId: "1:822896360390:web:c03171019fa81dc60f10c7"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const proveedorGoogle = new GoogleAuthProvider();
proveedorGoogle.setCustomParameters({ prompt: "select_account" });

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

let usuarioActual = null;
let perfilActual = null;
let rolSeleccionado = "";
let modoCuenta = "registro";

/* FUNCIONES GENERALES */

function escaparHTML(valor = "") {
  return String(valor).replace(/[&<>"']/g, caracter => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caracter]);
}

function mostrarMensaje(texto, tipo = "error") {
  const mensaje = $("#mensajeCuenta");
  if (!mensaje) return;
  mensaje.textContent = texto;
  mensaje.className = "mensaje-cuenta " + tipo;
}

function traducirErrorFirebase(error) {
  const codigo = error?.code || "";

  const mensajes = {
    "auth/email-already-in-use": "Este correo ya tiene una cuenta. Inicia sesión.",
    "auth/invalid-email": "El correo electrónico no tiene un formato válido.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/invalid-credential": "El correo o la contraseña son incorrectos.",
    "auth/user-not-found": "No existe una cuenta con ese correo.",
    "auth/wrong-password": "La contraseña es incorrecta.",
    "auth/popup-closed-by-user": "Cerraste la ventana de Google antes de terminar.",
    "auth/popup-blocked": "Permite las ventanas emergentes para este sitio.",
    "auth/unauthorized-domain": "Este dominio no está autorizado en Firebase.",
    "permission-denied": "Firebase rechazó la operación por las reglas de Firestore."
  };

  return mensajes[codigo] ||
    `No se pudo completar la operación (${codigo || "error"}).`;
}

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

/* PANEL INDEPENDIENTE DEL TRABAJADOR */

const panelTrabajador = document.createElement("section");
panelTrabajador.id = "panelTrabajador";
panelTrabajador.className = "seccion panel-trabajador";
panelTrabajador.style.display = "none";

panelTrabajador.innerHTML = `
  <div class="titulo-seccion">
    <span class="etiqueta">ESPACIO DEL TRABAJADOR</span>
    <h2>Panel de trabajo</h2>
    <p>Administra las solicitudes de tu especialidad.</p>
  </div>
  <div class="panel-trabajador-contenido" id="contenidoPanelTrabajador">
    <p>Inicia sesión como trabajador para continuar.</p>
  </div>
`;

$("#trabajadores").after(panelTrabajador);

const enlacePanel = document.createElement("a");
enlacePanel.id = "enlacePanelTrabajador";
enlacePanel.href = "#panelTrabajador";
enlacePanel.textContent = "Panel trabajador";
enlacePanel.style.display = "none";

navegacion.insertBefore(enlacePanel, $("#abrirAcceso"));

enlacePanel.addEventListener("click", evento => {
  evento.preventDefault();
  panelTrabajador.style.display = "block";
  cargarSolicitudesTrabajador();
  panelTrabajador.scrollIntoView({ behavior: "smooth" });
  navegacion.classList.remove("abierto");
  menu.textContent = "☰";
});

const estiloPanel = document.createElement("style");

estiloPanel.textContent = `
  .panel-trabajador {
    padding: 55px 20px;
    background: #f2f7fb;
    min-height: 400px;
  }

  .panel-trabajador-contenido {
    max-width: 950px;
    margin: auto;
  }

  .panel-trabajador-contenido .fixia-solicitud-card {
    background: white;
    border-radius: 15px;
    padding: 20px;
    margin: 16px 0;
    border: 1px solid #e0e5ed;
  }

  .panel-acciones {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    margin: 20px 0;
  }

  .panel-acciones button {
    padding: 11px 18px;
    border: 0;
    border-radius: 10px;
    background: #1769aa;
    color: white;
    cursor: pointer;
  }

  .panel-acciones button.activo {
    background: #12314a;
  }

  .panel-trabajador-contenido .btn-enviar {
    margin-top: 12px;
  }
`;

document.head.append(estiloPanel);

/* MODAL GENERAL */

const modalGeneral = $("#modalGeneral");
const contenidoGeneral = $("#contenidoGeneral");

function mostrarGeneral(html) {
  contenidoGeneral.innerHTML = html;
  modalGeneral.classList.add("visible");
}

$("#cerrarGeneral").addEventListener("click", () => {
  modalGeneral.classList.remove("visible");
});

contenidoGeneral.addEventListener("submit", async evento => {
  if (evento.target?.id === "formSolicitud") {
    await publicarSolicitud(evento);
  }
});

contenidoGeneral.addEventListener("click", async evento => {
  const aceptar = evento.target.closest("[data-aceptar-solicitud]");

  if (aceptar) {
    aceptar.disabled = true;
    await aceptarSolicitud(aceptar.dataset.aceptarSolicitud);
  }

  if (evento.target?.id === "cerrarSesion") {
    try {
      await signOut(auth);
      modalGeneral.classList.remove("visible");
    } catch (error) {
      alert(traducirErrorFirebase(error));
    }
  }
});

/* CUENTAS */

const modalAcceso = $("#modalAcceso");
const seleccionRol = $("#seleccionRol");
const formularioCuenta = $("#formularioCuenta");
const formCuenta = $("#formCuenta");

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

$$(".rol").forEach(boton => {
  boton.addEventListener("click", () => {
    rolSeleccionado = boton.dataset.rol.toLowerCase();

    seleccionRol.classList.add("oculto");
    formularioCuenta.classList.remove("oculto");

    $("#etiquetaRol").textContent =
      "CUENTA DE " + rolSeleccionado.toUpperCase();

    $("#camposTrabajador").classList.toggle(
      "oculto",
      rolSeleccionado !== "trabajador"
    );

    cambiarModo("registro");
  });
});

$("#volverRol").addEventListener("click", () => {
  formularioCuenta.classList.add("oculto");
  seleccionRol.classList.remove("oculto");
  formCuenta.reset();
  $("#mensajeCuenta").textContent = "";
});

function cambiarModo(modo) {
  modoCuenta = modo;
  const esRegistro = modo === "registro";

  $("#modoRegistro").classList.toggle("activo", esRegistro);
  $("#modoLogin").classList.toggle("activo", !esRegistro);

  $("#tituloCuenta").textContent =
    esRegistro ? "Crear cuenta" : "Iniciar sesión";

  $("#descripcionCuenta").textContent = esRegistro
    ? "Completa tus datos para crear tu cuenta en FIXIA."
    : "Ingresa con el correo y la contraseña de tu cuenta.";

  $("#camposRegistro").classList.toggle("oculto", !esRegistro);
  $("#enviarCuenta").textContent = esRegistro ? "Crear cuenta" : "Ingresar";

  $("#nombreCuenta").required = esRegistro;
  $("#telefonoCuenta").required = esRegistro;

  const esTrabajador = rolSeleccionado === "trabajador";

  $("#especialidadCuenta").required = esRegistro && esTrabajador;
  $("#ubicacionCuenta").required = esRegistro && esTrabajador;
  $("#experienciaCuenta").required = esRegistro && esTrabajador;

  $("#contrasenaCuenta").minLength = 6;
  $("#mensajeCuenta").textContent = "";
}

$("#modoRegistro").addEventListener("click", () => cambiarModo("registro"));
$("#modoLogin").addEventListener("click", () => cambiarModo("login"));

function datosTrabajadorDesdeFormulario() {
  const especialidad = $("#especialidadCuenta").value;
  const experiencia = $("#experienciaCuenta").value;

  return {
    especialidad,
    ubicacion: $("#ubicacionCuenta").value.trim(),
    experiencia,
    descripcion: `${especialidad}. Experiencia: ${experiencia.toLowerCase()}.`
  };
}

/* GUARDAR PERFILES */

async function guardarPerfilNuevo(user, datos, rol) {
  const batch = writeBatch(db);

  batch.set(doc(db, "usuarios", user.uid), {
    nombre: datos.nombre,
    telefono: datos.telefono || "",
    correo: user.email || "",
    rol,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  if (rol === "trabajador") {
    batch.set(doc(db, "trabajadores_publicos", user.uid), {
      nombre: datos.nombre,
      especialidad: datos.especialidad,
      ubicacion: datos.ubicacion,
      experiencia: datos.experiencia,
      descripcion: datos.descripcion || "",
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

  const datos = { nombre, telefono };

  if (rolSeleccionado === "trabajador") {
    Object.assign(datos, datosTrabajadorDesdeFormulario());

    if (!datos.especialidad || !datos.ubicacion || !datos.experiencia) {
      mostrarMensaje("Completa los datos de tu perfil de trabajador.");
      return;
    }
  }

  $("#enviarCuenta").disabled = true;

  try {
    const credencial = await createUserWithEmailAndPassword(
      auth,
      correo,
      contrasena
    );

    await updateProfile(credencial.user, { displayName: nombre });

    await guardarPerfilNuevo(
      credencial.user,
      datos,
      rolSeleccionado
    );

    mostrarMensaje("¡Cuenta creada correctamente!", "exito");

    setTimeout(() => {
      modalAcceso.classList.remove("visible");
    }, 1200);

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
        "Tu cuenta inició sesión, pero todavía no tiene un perfil registrado."
      );
      return;
    }

    const perfil = perfilSnap.data();

    if (perfil.rol !== rolSeleccionado) {
      mostrarMensaje(
        `Esta cuenta está registrada como ${perfil.rol}.`
      );
      return;
    }

    mostrarMensaje("¡Bienvenido de nuevo a FIXIA!", "exito");

    setTimeout(() => {
      modalAcceso.classList.remove("visible");
    }, 1000);

  } catch (error) {
    console.error(error);
    mostrarMensaje(traducirErrorFirebase(error));

  } finally {
    $("#enviarCuenta").disabled = false;
  }
}

formCuenta.addEventListener("submit", async evento => {
  evento.preventDefault();

  if (!rolSeleccionado) {
    mostrarMensaje("Primero selecciona tu tipo de cuenta.");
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
    mostrarMensaje("Selecciona primero tu tipo de cuenta.");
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
        mostrarMensaje(
          `Esta cuenta ya está registrada como ${perfil.rol}.`
        );
        return;
      }

      mostrarMensaje(`Has ingresado con Google como ${perfil.rol}.`, "exito");

      setTimeout(() => {
        modalAcceso.classList.remove("visible");
      }, 1000);

      return;
    }

    const nombre =
      $("#nombreCuenta").value.trim() ||
      user.displayName ||
      "Usuario de FIXIA";

    const telefono = $("#telefonoCuenta").value.trim();

    const datos = { nombre, telefono };

    if (rolSeleccionado === "trabajador") {
      Object.assign(datos, datosTrabajadorDesdeFormulario());

      if (!telefono || !datos.especialidad || !datos.ubicacion || !datos.experiencia) {
        await signOut(auth);

        mostrarMensaje(
          "Completa teléfono, especialidad, ubicación y experiencia antes de continuar con Google."
        );

        return;
      }
    }

    await guardarPerfilNuevo(user, datos, rolSeleccionado);

    mostrarMensaje("¡Cuenta de Google creada correctamente!", "exito");

    setTimeout(() => {
      modalAcceso.classList.remove("visible");
    }, 1000);

  } catch (error) {
    console.error("Error en acceso Google:", error);
    mostrarMensaje(traducirErrorFirebase(error));

  } finally {
    boton.disabled = false;
  }
}

$("#googleCuenta").addEventListener("click", accesoGoogle);

/* SOLICITUDES DEL CLIENTE */

function solicitarServicio(categoria = "") {
  if (!auth.currentUser) {
    abrirAcceso();
    return;
  }

  if (!perfilActual) {
    mostrarGeneral(`
      <h2>Perfil pendiente</h2>
      <p>No encontramos tu perfil en FIXIA.</p>
    `);
    return;
  }

  if (perfilActual.rol !== "cliente") {
    mostrarGeneral(`
      <h2>Necesitas una cuenta de cliente</h2>
      <p>Has ingresado como trabajador. Utiliza una cuenta de cliente para publicar problemas.</p>
    `);
    return;
  }

  abrirFormularioSolicitud(categoria);
}

function abrirFormularioSolicitud(categoria = "") {
  const opciones = [
    "Gasfitería",
    "Electricidad",
    "Pintura",
    "Reparaciones generales",
    "Limpieza",
    "Carpintería",
    "Jardinería",
    "Cámaras y seguridad"
  ];

  const opcionesHTML = opciones.map(op => `
    <option value="${escaparHTML(op)}"
      ${op === categoria ? "selected" : ""}>
      ${escaparHTML(op)}
    </option>
  `).join("");

  mostrarGeneral(`
    <span class="etiqueta">NUEVA SOLICITUD</span>
    <h2>Cuéntanos qué problema tienes</h2>

    <form id="formSolicitud" class="fixia-form-solicitud">

      <label for="solCategoria">Categoría</label>
      <select id="solCategoria" required>
        <option value="">Selecciona una categoría</option>
        ${opcionesHTML}
      </select>

      <label for="solTitulo">Título del problema</label>
      <input id="solTitulo" maxlength="90" required
        placeholder="Ej. Fuga de agua">

      <label for="solDescripcion">Descripción</label>
      <textarea id="solDescripcion" rows="5" maxlength="1500"
        required placeholder="Describe el problema..."></textarea>

      <label for="solUbicacion">Ubicación</label>
      <input id="solUbicacion" maxlength="160" required
        placeholder="Ciudad, urbanización y referencia">

      <label for="solTelefono">Teléfono</label>
      <input id="solTelefono" type="tel" maxlength="25"
        required value="${escaparHTML(perfilActual.telefono || "")}">

      <p class="fixia-ayuda">
        Por ahora, las solicitudes se publican sin fotos ni videos.
      </p>

      <p id="solMensaje" class="mensaje-cuenta"></p>

      <button class="btn-enviar" id="publicarSolicitud" type="submit">
        Publicar solicitud
      </button>
    </form>
  `);
}

async function publicarSolicitud(evento) {
  evento.preventDefault();

  const boton = $("#publicarSolicitud");
  const mensaje = $("#solMensaje");

  const categoria = $("#solCategoria").value;
  const titulo = $("#solTitulo").value.trim();
  const descripcion = $("#solDescripcion").value.trim();
  const ubicacion = $("#solUbicacion").value.trim();
  const telefono = $("#solTelefono").value.trim();

  if (!auth.currentUser || perfilActual?.rol !== "cliente") {
    mensaje.textContent = "Inicia sesión como cliente.";
    return;
  }

  if (!categoria || !titulo || !descripcion || !ubicacion || !telefono) {
    mensaje.textContent = "Completa todos los campos.";
    return;
  }

  boton.disabled = true;
  mensaje.textContent = "Publicando solicitud...";

  try {
    const solicitudRef = doc(collection(db, "solicitudes"));

    await setDoc(solicitudRef, {
      clientUid: auth.currentUser.uid,
      clientName: perfilActual.nombre || auth.currentUser.displayName || "Cliente FIXIA",
      category: categoria,
      title: titulo,
      description: descripcion,
      location: ubicacion,
      phone: telefono,
      status: "publicada",
      createdAt: serverTimestamp(),
      workerUid: null,
      workerName: null
    });

    mostrarGeneral(`
      <span class="etiqueta">SOLICITUD PUBLICADA</span>
      <h2>¡Tu problema ya está publicado!</h2>
      <p>Los trabajadores de ${escaparHTML(categoria)} podrán revisar tu solicitud.</p>
      <button class="btn-enviar" id="verMisSolicitudes">
        Ver mis solicitudes
      </button>
    `);

    $("#verMisSolicitudes").addEventListener(
      "click",
      cargarMisSolicitudes
    );

  } catch (error) {
    console.error("Error al publicar:", error);

    mensaje.textContent = traducirErrorFirebase(error);
    boton.disabled = false;
  }
}

/* TARJETAS DE SOLICITUDES */

function tarjetaSolicitud(id, solicitud, esTrabajador) {
  const estado = solicitud.status === "aceptada"
    ? "Aceptada"
    : "Disponible";

  return `
    <article class="fixia-solicitud-card">

      <div class="fixia-solicitud-top">
        <span class="especialidad">
          ${escaparHTML(solicitud.category || "Servicio")}
        </span>
        <span class="fixia-estado">${estado}</span>
      </div>

      <h3>${escaparHTML(solicitud.title || "Problema reportado")}</h3>

      <p>${escaparHTML(solicitud.description || "")}</p>

      <p><strong>Ubicación:</strong>
        ${escaparHTML(solicitud.location || "No indicada")}
      </p>

      <p><strong>Teléfono:</strong>
        ${escaparHTML(solicitud.phone || "No indicado")}
      </p>

      ${esTrabajador ? `
        <p><strong>Cliente:</strong>
          ${escaparHTML(solicitud.clientName || "Cliente FIXIA")}
        </p>
      ` : ""}

      ${solicitud.status === "aceptada" ? `
        <p><strong>Trabajador:</strong>
          ${escaparHTML(solicitud.workerName || "Asignado")}
        </p>
      ` : ""}

      ${esTrabajador && solicitud.status === "publicada" ? `
        <button class="btn-enviar"
          data-aceptar-solicitud="${escaparHTML(id)}">
          Aceptar trabajo
        </button>
      ` : ""}

    </article>
  `;
}

/* MIS SOLICITUDES DEL CLIENTE */

async function cargarMisSolicitudes() {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") return;

  mostrarGeneral(`
    <span class="etiqueta">MIS SOLICITUDES</span>
    <h2>Mis publicaciones</h2>
    <p>Cargando...</p>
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

/* PANEL DEL TRABAJADOR */

async function cargarSolicitudesTrabajador() {
  const contenido = $("#contenidoPanelTrabajador");

  if (!auth.currentUser || perfilActual?.rol !== "trabajador") {
    contenido.innerHTML = "<p>Debes ingresar como trabajador.</p>";
    return;
  }

  if (!perfilActual.especialidad) {
    contenido.innerHTML = `
      <h3>Perfil incompleto</h3>
      <p>No encontramos tu especialidad. Revisa tu perfil.</p>
    `;
    return;
  }

  panelTrabajador.style.display = "block";

  contenido.innerHTML = `
    <h3>Tu especialidad: ${escaparHTML(perfilActual.especialidad)}</h3>

    <div class="panel-acciones">
      <button id="btnDisponibles" class="activo">Disponibles</button>
      <button id="btnAceptadas">Mis trabajos</button>
      <button id="btnActualizarPanel">Actualizar</button>
    </div>

    <p>Cargando solicitudes...</p>
  `;

  $("#btnDisponibles").onclick = () =>
    mostrarSolicitudesPanel("publicada");

  $("#btnAceptadas").onclick = () =>
    mostrarSolicitudesPanel("aceptada");

  $("#btnActualizarPanel").onclick = () =>
    mostrarSolicitudesPanel("publicada");

  await mostrarSolicitudesPanel("publicada");
}

async function mostrarSolicitudesPanel(estado) {
  const contenido = $("#contenidoPanelTrabajador");

  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;

  contenido.innerHTML = "<p>Buscando solicitudes...</p>";

  try {
    const condiciones = [
      where("category", "==", perfilActual.especialidad),
      where("status", "==", estado)
    ];

    if (estado === "aceptada") {
      condiciones.push(
        where("workerUid", "==", auth.currentUser.uid)
      );
    }

    const q = query(
      collection(db, "solicitudes"),
      ...condiciones
    );

    const resultado = await getDocs(q);

    if (resultado.empty) {
      contenido.innerHTML = `
        <h3>
          ${estado === "publicada"
            ? "No hay solicitudes disponibles"
            : "Todavía no has aceptado trabajos"}
        </h3>

        <p>
          ${estado === "publicada"
            ? "Cuando un cliente publique un problema de tu especialidad, aparecerá aquí."
            : "Los trabajos que aceptes aparecerán en esta sección."}
        </p>

        <button class="btn-enviar" id="btnVolverDisponibles">
          Actualizar solicitudes
        </button>
      `;

      $("#btnVolverDisponibles").onclick = () =>
        mostrarSolicitudesPanel("publicada");

      return;
    }

    const tarjetas = resultado.docs
      .map(d => tarjetaSolicitud(d.id, d.data(), true))
      .join("");

    contenido.innerHTML = `
      <h3>
        ${estado === "publicada"
          ? "Solicitudes disponibles"
          : "Mis trabajos aceptados"}
      </h3>

      <p>${resultado.size} solicitud(es) encontrada(s).</p>

      <div class="panel-acciones">
        <button id="btnDisponibles"
          class="${estado === "publicada" ? "activo" : ""}">
          Disponibles
        </button>

        <button id="btnAceptadas"
          class="${estado === "aceptada" ? "activo" : ""}">
          Mis trabajos
        </button>

        <button id="btnActualizarPanel">Actualizar</button>
      </div>

      ${tarjetas}
    `;

    $("#btnDisponibles").onclick = () =>
      mostrarSolicitudesPanel("publicada");

    $("#btnAceptadas").onclick = () =>
      mostrarSolicitudesPanel("aceptada");

    $("#btnActualizarPanel").onclick = () =>
      mostrarSolicitudesPanel(estado);

  } catch (error) {
    console.error("Error en el panel del trabajador:", error);

    contenido.innerHTML = `
      <h3>No se pudieron cargar las solicitudes</h3>
      <p>${escaparHTML(error.message)}</p>
      <p>Código: ${escaparHTML(error.code || "desconocido")}</p>
    `;
  }
}

/* ACEPTAR TRABAJO */

async function aceptarSolicitud(id) {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;

  try {
    const solicitudRef = doc(db, "solicitudes", id);

    await runTransaction(db, async transaction => {
      const snap = await transaction.get(solicitudRef);

      if (!snap.exists()) {
        throw new Error("Esta solicitud ya no existe.");
      }

      const datos = snap.data();

      if (datos.status !== "publicada" || datos.workerUid !== null) {
        throw new Error("Otro trabajador ya aceptó esta solicitud.");
      }

      if (datos.category !== perfilActual.especialidad) {
        throw new Error("La solicitud no corresponde a tu especialidad.");
      }

      transaction.update(solicitudRef, {
        status: "aceptada",
        workerUid: auth.currentUser.uid,
        workerName: perfilActual.nombre || auth.currentUser.displayName || "Trabajador FIXIA",
        acceptedAt: serverTimestamp()
      });
    });

    panelTrabajador.style.display = "block";

    await mostrarSolicitudesPanel("aceptada");

    panelTrabajador.scrollIntoView({ behavior: "smooth" });

  } catch (error) {
    console.error(error);

    mostrarGeneral(`
      <h2>No se pudo aceptar el trabajo</h2>
      <p>${escaparHTML(error.message)}</p>
      <button class="btn-enviar" id="volverSolicitudes">
        Volver al panel
      </button>
    `);

    $("#volverSolicitudes").onclick = () => {
      modalGeneral.classList.remove("visible");
      panelTrabajador.style.display = "block";
      cargarSolicitudesTrabajador();
      panelTrabajador.scrollIntoView({ behavior: "smooth" });
    };
  }
}

/* NAVEGACIÓN DE CUENTAS */

function actualizarNavegacion(user, perfil) {
  const botonAcceso = $("#abrirAcceso");
  const botonRegistro = $("#abrirRegistro");

  enlacePanel.style.display =
    user && perfil?.rol === "trabajador" ? "inline-block" : "none";

  if (!user || perfil?.rol !== "trabajador") {
    panelTrabajador.style.display = "none";
  }

  if (user && perfil) {
    botonAcceso.textContent = perfil.nombre || user.displayName || "Mi cuenta";

    botonAcceso.onclick = evento => {
      evento.preventDefault();

      mostrarGeneral(`
        <span class="etiqueta">MI CUENTA</span>
        <h2>${escaparHTML(perfil.nombre || "Usuario")}</h2>

        <p><strong>Correo:</strong>
          ${escaparHTML(user.email || "")}
        </p>

        <p><strong>Tipo:</strong>
          ${escaparHTML(perfil.rol || "")}
        </p>

        ${perfil.rol === "trabajador" ? `
          <p><strong>Especialidad:</strong>
            ${escaparHTML(perfil.especialidad || "No indicada")}
          </p>

          <button class="btn-enviar" id="abrirPanelTrabajador">
            Ir a mi panel de trabajo
          </button>
        ` : `
          <button class="btn-enviar" id="abrirPanelCliente">
            Mis solicitudes
          </button>
        `}

        <button class="btn-enviar" id="cerrarSesion">
          Cerrar sesión
        </button>
      `);

      const botonPanel = $("#abrirPanelTrabajador");

      if (botonPanel) {
        botonPanel.onclick = () => {
          modalGeneral.classList.remove("visible");
          panelTrabajador.style.display = "block";
          cargarSolicitudesTrabajador();
          panelTrabajador.scrollIntoView({ behavior: "smooth" });
        };
      }

      const botonCliente = $("#abrirPanelCliente");

      if (botonCliente) {
        botonCliente.onclick = cargarMisSolicitudes;
      }
    };

    botonRegistro.classList.add("oculto");
    botonRegistro.onclick = null;

  } else {
    botonAcceso.textContent = "Ingresar";

    botonAcceso.onclick = evento => {
      evento.preventDefault();
      abrirAcceso();
    };

    botonRegistro.classList.remove("oculto");

    botonRegistro.onclick = evento => {
      evento.preventDefault();
      abrirAcceso();
    };
  }
}

/* RESTAURAR SESIÓN */

onAuthStateChanged(auth, async user => {
  usuarioActual = user;

  if (!user) {
    perfilActual = null;
    actualizarNavegacion(null, null);
    return;
  }

  try {
    const snap = await getDoc(
      doc(db, "usuarios", user.uid)
    );

    perfilActual = snap.exists() ? snap.data() : null;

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

/* CARGAR TRABAJADORES PÚBLICOS */

async function cargarTrabajadores() {
  try {
    const resultado = await getDocs(
      collection(db, "trabajadores_publicos")
    );

    const lista = $("#listaTrabajadores");

    resultado.forEach(documento => {
      const trabajador = documento.data();

      const tarjeta = document.createElement("article");

      tarjeta.className = "trabajador trabajador-real";
      tarjeta.dataset.categoria = trabajador.especialidad || "";
      tarjeta.dataset.nombre = trabajador.nombre || "";

      tarjeta.innerHTML = `
        <div class="avatar">🧰</div>

        <span class="especialidad">
          ${escaparHTML(trabajador.especialidad || "Servicio")}
        </span>

        <h3>${escaparHTML(trabajador.nombre || "Trabajador FIXIA")}</h3>

        <p>${escaparHTML(trabajador.descripcion || "")}</p>

        <span class="ubicacion">
          📍 ${escaparHTML(trabajador.ubicacion || "Ubicación no indicada")}
        </span>

        <button class="btn-perfil" type="button">Ver perfil</button>
      `;

      tarjeta.querySelector("button").addEventListener("click", () => {
        mostrarGeneral(`
          <span class="etiqueta">PERFIL DEL TRABAJADOR</span>

          <h2>${escaparHTML(trabajador.nombre || "Trabajador FIXIA")}</h2>

          <p><strong>Especialidad:</strong>
            ${escaparHTML(trabajador.especialidad || "")}
          </p>

          <p><strong>Ubicación:</strong>
            ${escaparHTML(trabajador.ubicacion || "")}
          </p>

          <p><strong>Experiencia:</strong>
            ${escaparHTML(trabajador.experiencia || "")}
          </p>

          <p>${escaparHTML(trabajador.descripcion || "")}</p>

          <button class="btn-enviar" id="solicitarPerfilReal">
            Solicitar servicio
          </button>
        `);

        $("#solicitarPerfilReal").onclick = () => {
          modalGeneral.classList.remove("visible");
          solicitarServicio();
        };
      });

      lista.prepend(tarjeta);
    });

    aplicarFiltroActual();

  } catch (error) {
    console.error("No se pudieron cargar los trabajadores:", error);
  }
}

/* BUSCADOR Y CATEGORÍAS */

const buscador = $("#buscador");
const categorias = $$(".categoria");
const sinResultados = $("#sinResultados");

function normalizar(texto) {
  return texto.toLowerCase()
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
      !busqueda || normalizar(categoria.textContent).includes(busqueda)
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

    categorias.forEach(item =>
      item.classList.remove("seleccionada")
    );

    categoria.classList.add("seleccionada");

    solicitarServicio(seleccion);
  });
});

/* PERFILES DE EJEMPLO */

const perfiles = {
  "Carlos Ramírez": {
    especialidad: "Electricidad",
    descripcion: "Instalaciones y mantenimiento eléctrico.",
    ubicacion: "Chimbote"
  },

  "José Torres": {
    especialidad: "Gasfitería",
    descripcion: "Reparación de tuberías y conexiones.",
    ubicacion: "Nuevo Chimbote"
  },

  "Miguel López": {
    especialidad: "Computación",
    descripcion: "Soporte técnico y mantenimiento de computadoras.",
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

      <p><strong>Especialidad:</strong>
        ${escaparHTML(perfil.especialidad)}
      </p>

      <p><strong>Ubicación:</strong>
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

    $("#solicitarPerfil").onclick = () => {
      modalGeneral.classList.remove("visible");
      solicitarServicio();
    };
  });
});

/* CALCULADORA */

$("#calcular").addEventListener("click", () => {
  const monto = Number($("#monto").value);
  const resultado = $("#resultado");

  if (!Number.isFinite(monto) || monto <= 0) {
    resultado.innerHTML =
      "<p>Ingresa un monto válido mayor que cero.</p>";
    return;
  }

  resultado.innerHTML = `
    <p>Precio del servicio:
      <strong>S/ ${monto.toFixed(2)}</strong>
    </p>

    <p>Trabajador (91%):
      <strong>S/ ${(monto * 0.91).toFixed(2)}</strong>
    </p>

    <p>FIXIA (9%):
      <strong>S/ ${(monto * 0.09).toFixed(2)}</strong>
    </p>
  `;
});

/* PLANES */

$$(".btn-plan").forEach(boton => {
  boton.addEventListener("click", () => {
    const plan = boton.dataset.plan;

    mostrarGeneral(`
      <span class="etiqueta">PUBLICIDAD EN FIXIA</span>

      <h2>Plan ${escaparHTML(plan)}</h2>

      <p>Has seleccionado el plan ${escaparHTML(plan)}.</p>

      <p>
        Esta opción forma parte de la propuesta informativa de FIXIA.
      </p>

      <button class="btn-enviar" id="cerrarPlan">
        Entendido
      </button>
    `);

    $("#cerrarPlan").onclick = () =>
      modalGeneral.classList.remove("visible");
  });
});

/* ESTILOS DE SOLICITUDES */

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

/* CERRAR MODALES */

[modalAcceso, modalGeneral].forEach(modal => {
  modal.addEventListener("click", evento => {
    if (evento.target === modal) {
      modal.classList.remove("visible");
    }
  });
});

/* PROGRESO Y VOLVER ARRIBA */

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
