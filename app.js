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
  updateDoc,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";

/* CONFIGURACIÓN DE FIREBASE */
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
const storage = getStorage(app);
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
});

contenidoGeneral.addEventListener("click", async evento => {
  const aceptar = evento.target.closest("[data-aceptar-solicitud]");
  if (aceptar) {
    aceptar.disabled = true;
    await aceptarSolicitud(aceptar.dataset.aceptarSolicitud);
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

function mostrarGeneral(html) {
  contenidoGeneral.innerHTML = html;
  modalGeneral.classList.add("visible");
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
    mostrarGeneral(`<span class="etiqueta">MI CUENTA</span><h2>Perfil pendiente</h2><p>Tu sesión está activa, pero no encontramos tu perfil en FIXIA. Vuelve a ingresar o contacta con soporte.</p>`);
    return;
  }

  if (perfilActual.rol !== "cliente") {
    mostrarGeneral(`<span class="etiqueta">SOLICITAR SERVICIO</span><h2>Necesitas una cuenta de cliente</h2><p>Has ingresado como trabajador. Para publicar un problema debes utilizar una cuenta de cliente.</p>`);
    return;
  }

  abrirFormularioSolicitud(categoria);
}

function abrirFormularioSolicitud(categoria = "") {
  const opciones = ["Electricidad", "Gasfitería", "Carpintería", "Computación", "Limpieza", "Albañilería"];
  const opcionesHTML = opciones.map(op => `<option value="${op}" ${op === categoria ? "selected" : ""}>${op}</option>`).join("");
  mostrarGeneral(`
    <span class="etiqueta">NUEVA SOLICITUD</span>
    <h2>Cuéntanos qué problema tienes</h2>
    <p>Describe lo que necesitas. Los trabajadores de esta categoría podrán revisar tu solicitud y las imágenes o videos antes de aceptarla.</p>
    <form id="formSolicitud" class="fixia-form-solicitud">
      <label for="solCategoria">Categoría del servicio</label>
      <select id="solCategoria" required>${opcionesHTML}</select>
      <label for="solTitulo">Título del problema</label>
      <input id="solTitulo" type="text" maxlength="90" placeholder="Ej. Fuga de agua debajo del lavadero" required>
      <label for="solDescripcion">Describe el problema</label>
      <textarea id="solDescripcion" rows="5" maxlength="1500" placeholder="Explica qué ocurrió, desde cuándo y qué necesitas reparar..." required></textarea>
      <label for="solUbicacion">Ubicación del servicio</label>
      <input id="solUbicacion" type="text" maxlength="160" placeholder="Ej. Chimbote, urbanización, referencia" required>
      <label for="solTelefono">Teléfono de contacto</label>
      <input id="solTelefono" type="tel" maxlength="25" value="${escaparHTML(perfilActual.telefono || "")}" placeholder="Tu número de contacto" required>
      <label for="solArchivos">Fotos o videos del problema</label>
      <input id="solArchivos" type="file" accept="image/*,video/*" multiple>
      <small class="fixia-ayuda">Puedes adjuntar hasta 5 archivos. Máximo 20 MB por archivo. Se aceptan fotos y videos.</small>
      <div id="solPreview" class="fixia-preview"></div>
      <p id="solMensaje" class="mensaje-cuenta" role="status"></p>
      <button class="btn-enviar" id="publicarSolicitud" type="submit">Publicar solicitud</button>
    </form>
  `);
  prepararVistaPreviaSolicitud();
}

function prepararVistaPreviaSolicitud() {
  const selector = $("#solArchivos");
  selector.addEventListener("change", () => {
    const archivos = [...selector.files];
    const preview = $("#solPreview");
    if (archivos.length > 5) {
      selector.value = "";
      preview.innerHTML = "<p class=\"mensaje-cuenta\">Solo puedes adjuntar hasta 5 archivos.</p>";
      return;
    }
    preview.innerHTML = "";
    archivos.forEach(archivo => {
      const item = document.createElement("div");
      item.className = "fixia-archivo-item";
      item.textContent = `${archivo.type.startsWith("video/") ? "🎥" : "🖼️"} ${archivo.name} (${(archivo.size / 1024 / 1024).toFixed(1)} MB)`;
      preview.append(item);
    });
  });
}

async function publicarSolicitud(evento) {
  evento.preventDefault();
  const boton = $("#publicarSolicitud");
  const mensaje = $("#solMensaje");
  const archivos = [...$("#solArchivos").files];
  const categoria = $("#solCategoria").value;
  const titulo = $("#solTitulo").value.trim();
  const descripcion = $("#solDescripcion").value.trim();
  const ubicacion = $("#solUbicacion").value.trim();
  const telefono = $("#solTelefono").value.trim();

  if (archivos.length > 5) {
    mensaje.textContent = "Solo puedes adjuntar hasta 5 archivos.";
    return;
  }
  const noValidos = archivos.find(f => !(f.type.startsWith("image/") || f.type.startsWith("video/")) || f.size > 20 * 1024 * 1024);
  if (noValidos) {
    mensaje.textContent = "Cada archivo debe ser una foto o video y pesar como máximo 20 MB.";
    return;
  }
  if (!auth.currentUser || perfilActual?.rol !== "cliente") {
    mensaje.textContent = "Inicia sesión con una cuenta de cliente para publicar.";
    return;
  }

  boton.disabled = true;
  mensaje.textContent = "Publicando tu solicitud... No cierres esta ventana.";
  let solicitudRef;
  try {
    solicitudRef = doc(collection(db, "solicitudes"));
    await setDoc(solicitudRef, {
      clientUid: auth.currentUser.uid,
      clientName: perfilActual.nombre || auth.currentUser.displayName || "Cliente FIXIA",
      category: categoria,
      title: titulo,
      description: descripcion,
      location: ubicacion,
      phone: telefono,
      status: "subiendo",
      media: [],
      createdAt: serverTimestamp(),
      workerUid: null,
      workerName: null
    });

    const media = [];
    for (let i = 0; i < archivos.length; i++) {
      const archivo = archivos[i];
      const nombreSeguro = archivo.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
      const ruta = `solicitudes/${auth.currentUser.uid}/${solicitudRef.id}/${i}_${Date.now()}_${nombreSeguro}`;
      const archivoRef = storageRef(storage, ruta);
      const subida = await uploadBytes(archivoRef, archivo, { contentType: archivo.type });
      const url = await getDownloadURL(subida.ref);
            media.push({ name: archivo.name, type: archivo.type, url, path: ruta });
    }

    await updateDoc(solicitudRef, { media, status: "publicada", publishedAt: serverTimestamp() });
    mostrarGeneral(`
      <span class="etiqueta">SOLICITUD PUBLICADA</span>
      <h2>¡Tu problema ya está publicado!</h2>
      <p>Los trabajadores de <strong>${escaparHTML(categoria)}</strong> pueden revisar tu descripción y los archivos adjuntos, y aceptar la solicitud si pueden ayudarte.</p>
      <button class="btn-enviar" id="verMisSolicitudes">Ver mis solicitudes</button>
    `);
    $("#verMisSolicitudes").addEventListener("click", cargarMisSolicitudes);
  } catch (error) {
    console.error("Error al publicar solicitud:", error);
    mensaje.textContent = error.code === "storage/unauthorized" || error.code === "permission-denied"
      ? "Firebase bloqueó el envío. Revisa las reglas de Firestore y Storage indicadas en las instrucciones."
      : `No se pudo publicar (${error.code || "error"}). Revisa tu conexión e inténtalo otra vez.`;
    boton.disabled = false;
  }
}

async function cargarMisSolicitudes() {
  if (!auth.currentUser || perfilActual?.rol !== "cliente") return;
  mostrarGeneral(`<span class="etiqueta">MIS SOLICITUDES</span><h2>Mis publicaciones</h2><p>Cargando tus solicitudes...</p>`);
  try {
    const q = query(collection(db, "solicitudes"), where("clientUid", "==", auth.currentUser.uid));
    const resultado = await getDocs(q);
    const tarjetas = resultado.docs.map(d => tarjetaSolicitud(d.id, d.data(), false)).join("");
    contenidoGeneral.innerHTML = `<span class="etiqueta">MIS SOLICITUDES</span><h2>Mis publicaciones</h2>${tarjetas || "<p>Aún no has publicado ningún problema.</p>"}`;
  } catch (error) {
    console.error(error);
    contenidoGeneral.innerHTML = `<h2>No se pudieron cargar tus solicitudes</h2><p>${escaparHTML(error.message)}</p>`;
  }
}

function tarjetaSolicitud(id, solicitud, esTrabajador) {
  const estado = solicitud.status === "aceptada" ? "Aceptada" : solicitud.status === "publicada" ? "Disponible" : "En proceso";
  const archivos = (solicitud.media || []).map(archivo => archivo.type?.startsWith("video/")
    ? `<video controls preload="metadata" src="${escaparHTML(archivo.url)}"></video>`
    : `<a href="${escaparHTML(archivo.url)}" target="_blank" rel="noopener"><img src="${escaparHTML(archivo.url)}" alt="Imagen del problema"></a>`).join("");
  return `<article class="fixia-solicitud-card">
    <div class="fixia-solicitud-top"><span class="especialidad">${escaparHTML(solicitud.category || "Servicio")}</span><span class="fixia-estado">${estado}</span></div>
    <h3>${escaparHTML(solicitud.title || "Problema reportado")}</h3>
    <p>${escaparHTML(solicitud.description || "")}</p>
    <p><strong>Ubicación:</strong> ${escaparHTML(solicitud.location || "No indicada")}</p>
    <p><strong>Contacto:</strong> ${escaparHTML(solicitud.phone || "No indicado")}</p>
    ${esTrabajador ? `<p><strong>Cliente:</strong> ${escaparHTML(solicitud.clientName || "Cliente FIXIA")}</p>` : ""}
    <div class="fixia-media-grid">${archivos}</div>
    ${solicitud.status === "aceptada" ? `<p><strong>Trabajador:</strong> ${escaparHTML(solicitud.workerName || "Asignado")}</p>` : ""}
    ${esTrabajador && solicitud.status === "publicada" ? `<button class="btn-enviar" data-aceptar-solicitud="${escaparHTML(id)}">Aceptar solicitud</button>` : ""}
  </article>`;
}

async function cargarSolicitudesTrabajador() {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;
  mostrarGeneral(`<span class="etiqueta">PANEL DEL TRABAJADOR</span><h2>Solicitudes disponibles</h2><p>Cargando solicitudes de ${escaparHTML(perfilActual.especialidad || "tu categoría")}...</p>`);
  try {
    const q = query(
      collection(db, "solicitudes"),
      where("category", "==", perfilActual.especialidad),
      where("status", "==", "publicada")
    );
    const resultado = await getDocs(q);
    const tarjetas = resultado.docs.map(d => tarjetaSolicitud(d.id, d.data(), true)).join("");
    contenidoGeneral.innerHTML = `<span class="etiqueta">PANEL DEL TRABAJADOR</span><h2>Solicitudes de ${escaparHTML(perfilActual.especialidad || "tu categoría")}</h2><p>Revisa los detalles y acepta los trabajos que puedas realizar.</p>${tarjetas || "<p>Por ahora no hay solicitudes disponibles en tu categoría.</p>"}`;
  } catch (error) {
    console.error(error);
    contenidoGeneral.innerHTML = `<h2>No se pudieron cargar las solicitudes</h2><p>${escaparHTML(error.message)}</p>`;
  }
}

async function aceptarSolicitud(id) {
  if (!auth.currentUser || perfilActual?.rol !== "trabajador") return;
  try {
    const solicitudRef = doc(db, "solicitudes", id);
    await runTransaction(db, async transaction => {
      const snap = await transaction.get(solicitudRef);
      if (!snap.exists()) throw new Error("Esta solicitud ya no existe.");
      const datos = snap.data();
      if (datos.status !== "publicada") throw new Error("Otro trabajador ya aceptó esta solicitud.");
      if (datos.category !== perfilActual.especialidad) throw new Error("Esta solicitud no corresponde a tu especialidad.");
      transaction.update(solicitudRef, {
        status: "aceptada",
        workerUid: auth.currentUser.uid,
        workerName: perfilActual.nombre || auth.currentUser.displayName || "Trabajador FIXIA",
        acceptedAt: serverTimestamp()
      });
    });
    mostrarGeneral(`<span class="etiqueta">SOLICITUD ACEPTADA</span><h2>Has aceptado el trabajo</h2><p>La solicitud quedó asignada a tu cuenta. Puedes comunicarte con el cliente usando los datos de contacto publicados.</p><button class="btn-enviar" id="volverSolicitudes">Ver más solicitudes</button>`);
    $("#volverSolicitudes").addEventListener("click", cargarSolicitudesTrabajador);
  } catch (error) {
    console.error(error);
    mostrarGeneral(`<h2>No se pudo aceptar</h2><p>${escaparHTML(error.message)}</p><button class="btn-enviar" id="volverSolicitudes">Volver a solicitudes</button>`);
    $("#volverSolicitudes").addEventListener("click", cargarSolicitudesTrabajador);
  }
}

function abrirAcceso() {
  modalAcceso.classList.add("visible");
  seleccionRol.classList.remove("oculto");
  formularioCuenta.classList.add("oculto");
  formCuenta.reset();
  $("#mensajeCuenta").textContent = "";
  rolSeleccionado = "";
}

// Los botones se controlan desde actualizarNavegacion() para evitar
// que queden activos los eventos de acceso cuando ya existe una sesión.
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

    $("#etiquetaRol").textContent = "CUENTA DE " + rolSeleccionado.toUpperCase();
    $("#camposTrabajador").classList.toggle("oculto", rolSeleccionado !== "trabajador");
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
  $("#tituloCuenta").textContent = esRegistro ? "Crear cuenta" : "Iniciar sesión";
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

  const password = $("#contrasenaCuenta");
  password.minLength = 6;
  password.placeholder = "Mínimo 6 caracteres";
  $("#mensajeCuenta").textContent = "";
  $("#mensajeCuenta").className = "mensaje-cuenta";
}
$("#modoRegistro").addEventListener("click", () => cambiarModo("registro"));
$("#modoLogin").addEventListener("click", () => cambiarModo("login"));

function datosTrabajadorDesdeFormulario() {
  return {
    especialidad: $("#especialidadCuenta").value,
    ubicacion: $("#ubicacionCuenta").value.trim(),
    experiencia: $("#experienciaCuenta").value,
    descripcion: `${$("#especialidadCuenta").value}. Experiencia: ${$("#experienciaCuenta").value.toLowerCase()}.`
  };
}

async function guardarPerfilNuevo(user, datos, rol) {
  const privado = {
    nombre: datos.nombre,
    telefono: datos.telefono || "",
    correo: user.email || "",
    rol,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const batch = writeBatch(db);
  batch.set(doc(db, "usuarios", user.uid), privado);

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
      mostrarMensaje("Completa la información de tu perfil de trabajador.");
      return;
    }
  }

  $("#enviarCuenta").disabled = true;
  try {
    const credencial = await createUserWithEmailAndPassword(auth, correo, contrasena);
    await updateProfile(credencial.user, { displayName: nombre });
    await guardarPerfilNuevo(credencial.user, datos, rolSeleccionado);
    mostrarMensaje("¡Cuenta creada! Tus datos se guardaron correctamente.", "exito");
    setTimeout(() => modalAcceso.classList.remove("visible"), 1200);
  } catch (error) {
    console.error(error);
    mostrarMensaje(traducirErrorFirebase(error));
  } finally {
    $("#enviarCuenta").disabled = false;
  }
}

async function iniciarConCorreo() {
  const correo = $("#correoCuenta").value.trim();
  const contrasena = $("#contrasenaCuenta").value;

  $("#enviarCuenta").disabled = true;
  try {
    const credencial = await signInWithEmailAndPassword(auth, correo, contrasena);
    const perfilSnap = await getDoc(doc(db, "usuarios", credencial.user.uid));

    if (!perfilSnap.exists()) {
      mostrarMensaje("Tu cuenta inició sesión, pero todavía no tiene un perfil registrado. Contacta con soporte.");
      return;
    }

    const perfil = perfilSnap.data();
    if (rolSeleccionado && perfil.rol !== rolSeleccionado) {
      mostrarMensaje(`Esta cuenta está registrada como ${perfil.rol}. Selecciona ese tipo de cuenta para ingresar.`);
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

formCuenta.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (!rolSeleccionado) {
    mostrarMensaje("Primero selecciona el tipo de cuenta.");
    return;
  }
  if (modoCuenta === "registro") await registrarConCorreo();
  else await iniciarConCorreo();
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
      mostrarMensaje(`Has ingresado con Google como ${perfil.rol}.`, "exito");
      setTimeout(() => modalAcceso.classList.remove("visible"), 1000);
      return;
    }

    const nombre = $("#nombreCuenta").value.trim() || user.displayName || "Usuario de FIXIA";
    const telefono = $("#telefonoCuenta").value.trim();
    const datos = { nombre, telefono };

    if (rolSeleccionado === "trabajador") {
      Object.assign(datos, datosTrabajadorDesdeFormulario());
      if (!datos.especialidad || !datos.ubicacion || !datos.experiencia) {
        await signOut(auth);
        mostrarMensaje("Antes de continuar con Google, completa nombre, teléfono, especialidad, ubicación y experiencia.");
        return;
      }
      if (!telefono) {
        await signOut(auth);
        mostrarMensaje("Antes de continuar con Google, escribe tu número de teléfono.");
        return;
      }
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

/* SESIÓN Y NAVEGACIÓN */
function actualizarNavegacion(user, perfil) {
  const botonAcceso = $("#abrirAcceso");
  const botonRegistro = $("#abrirRegistro");

  if (user && perfil) {
    // Con sesión iniciada, el botón abre los datos de la cuenta.
    botonAcceso.textContent = perfil.nombre || user.displayName || "Mi cuenta";
    botonAcceso.onclick = (evento) => {
      evento.preventDefault();
      mostrarGeneral(`
        <span class="etiqueta">MI CUENTA</span>
        <h2>${escaparHTML(perfil.nombre || "Usuario")}</h2>
        <p><strong>Correo:</strong> ${escaparHTML(user.email || "")}</p>
        <p><strong>Tipo:</strong> ${escaparHTML(perfil.rol || "")}</p>
        ${perfil.rol === "trabajador" ? '<button class="btn-enviar" id="abrirPanelTrabajador">Ver solicitudes de trabajo</button>' : '<button class="btn-enviar" id="abrirPanelCliente">Mis solicitudes</button>'}
        <button class="btn-enviar" id="cerrarSesion">Cerrar sesión</button>
      `);
      const panelTrabajador = $("#abrirPanelTrabajador");
      if (panelTrabajador) panelTrabajador.addEventListener("click", cargarSolicitudesTrabajador);
      const panelCliente = $("#abrirPanelCliente");
      if (panelCliente) panelCliente.addEventListener("click", cargarMisSolicitudes);
    };
    botonRegistro.classList.add("oculto");
    botonRegistro.onclick = null;
  } else {
    // Sin sesión, ambos botones permiten abrir el formulario.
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

onAuthStateChanged(auth, async user => {
  usuarioActual = user;
  if (!user) {
    perfilActual = null;
    actualizarNavegacion(null, null);
    return;
  }

  try {
    const snap = await getDoc(doc(db, "usuarios", user.uid));
        perfilActual = snap.exists() ? snap.data() : null;
    if (perfilActual?.rol === "trabajador") {
      const trabajadorSnap = await getDoc(doc(db, "trabajadores_publicos", user.uid));
      if (trabajadorSnap.exists()) perfilActual = { ...perfilActual, ...trabajadorSnap.data() };
    }
    actualizarNavegacion(user, perfilActual);

    if (perfilActual) {
      // Cierra el formulario si Firebase restauró o confirmó una sesión válida.
      modalAcceso.classList.remove("visible");
    } else {
      console.error("La cuenta autenticada no tiene perfil en Firestore:", user.uid);
    }
  } catch (error) {
    console.error("No se pudo cargar el perfil:", error);
  }
});

/* TRABAJADORES PÚBLICOS DE FIRESTORE */
function escaparHTML(valor = "") {
  return String(valor).replace(/[&<>"']/g, caracter => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[caracter]);
}

async function cargarTrabajadores() {
  try {
    const resultado = await getDocs(collection(db, "trabajadores_publicos"));
    const lista = $("#listaTrabajadores");

    resultado.forEach(documento => {
      const trabajador = documento.data();
      const tarjeta = document.createElement("article");
      tarjeta.className = "trabajador trabajador-real";
      tarjeta.dataset.categoria = trabajador.especialidad || "";
      tarjeta.dataset.nombre = trabajador.nombre || "";
      tarjeta.innerHTML = `
        <div class="avatar">🧰</div>
        <span class="especialidad">${escaparHTML(trabajador.especialidad || "Servicio")}</span>
        <h3>${escaparHTML(trabajador.nombre || "Trabajador FIXIA")}</h3>
        <p>${escaparHTML(trabajador.descripcion || "Trabajador registrado en FIXIA.")}</p>
        <span class="ubicacion">📍 ${escaparHTML(trabajador.ubicacion || "Ubicación no indicada")}</span>
        <button class="btn-perfil" type="button">Ver perfil</button>
      `;
      tarjeta.querySelector("button").addEventListener("click", () => {
        mostrarGeneral(`
          <span class="etiqueta">PERFIL DEL TRABAJADOR</span>
          <h2>${escaparHTML(trabajador.nombre || "Trabajador FIXIA")}</h2>
          <p><strong>Especialidad:</strong> ${escaparHTML(trabajador.especialidad || "No indicada")}</p>
          <p><strong>Ubicación:</strong> ${escaparHTML(trabajador.ubicacion || "No indicada")}</p>
          <p><strong>Experiencia:</strong> ${escaparHTML(trabajador.experiencia || "No indicada")}</p>
          <p>${escaparHTML(trabajador.descripcion || "")}</p>
          <button class="btn-enviar" id="solicitarPerfilReal">Solicitar servicio</button>
        `);
        $("#solicitarPerfilReal").addEventListener("click", () => {
          modalGeneral.classList.remove("visible");
          solicitarServicio();
        });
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
  return texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function aplicarFiltroActual() {
  const busqueda = normalizar(buscador.value);
  const tarjetas = $$(".trabajador");
  let encontrados = 0;

  tarjetas.forEach(tarjeta => {
    const coincide = !busqueda || normalizar(tarjeta.textContent).includes(busqueda);
    tarjeta.style.display = coincide ? "" : "none";
    if (coincide) encontrados++;
  });

  categorias.forEach(categoria => {
    categoria.style.display = !busqueda || normalizar(categoria.textContent).includes(busqueda) ? "" : "none";
  });

  sinResultados.style.display = encontrados === 0 ? "block" : "none";
}

function filtrarServicios(texto) {
  buscador.value = texto;
  aplicarFiltroActual();
}

$("#buscar").addEventListener("click", () => {
  filtrarServicios(buscador.value);
  $("#trabajadores").scrollIntoView({ behavior: "smooth" });
});

buscador.addEventListener("keydown", evento => {
  if (evento.key === "Enter") {
    filtrarServicios(buscador.value);
    $("#trabajadores").scrollIntoView({ behavior: "smooth" });
  }
});

categorias.forEach(categoria => {
  categoria.addEventListener("click", () => {
    const seleccion = categoria.dataset.categoria;
    categorias.forEach(item => item.classList.remove("seleccionada"));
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
      <p><strong>Especialidad:</strong> ${escaparHTML(perfil.especialidad)}</p>
      <p><strong>Ubicación:</strong> ${escaparHTML(perfil.ubicacion)}</p>
      <p>${escaparHTML(perfil.descripcion)}</p>
      <p class="nota">Este perfil es una muestra y no corresponde a una cuenta registrada.</p>
      <button class="btn-enviar" id="solicitarPerfil">Solicitar servicio</button>
    `);
    $("#solicitarPerfil").addEventListener("click", () => {
      modalGeneral.classList.remove("visible");
      solicitarServicio();
    });
  });
});

/* CALCULADORA */
$("#calcular").addEventListener("click", () => {
  const monto = Number($("#monto").value);
  const resultado = $("#resultado");

  if (!Number.isFinite(monto) || monto <= 0) {
    resultado.innerHTML = "<p>Ingresa un monto válido mayor que cero.</p>";
    return;
  }

  resultado.innerHTML = `
    <p>Precio del servicio: <strong>S/ ${monto.toFixed(2)}</strong></p>
    <p>Trabajador (91%): <strong>S/ ${(monto * 0.91).toFixed(2)}</strong></p>
    <p>FIXIA (9%): <strong>S/ ${(monto * 0.09).toFixed(2)}</strong></p>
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
      <p>Esta opción forma parte de la propuesta informativa de FIXIA. Las condiciones y los precios todavía no están definidos.</p>
      <button class="btn-enviar" id="cerrarPlan">Entendido</button>
    `);
    $("#cerrarPlan").addEventListener("click", () => modalGeneral.classList.remove("visible"));
  });
});

/* ERRORES DE FIREBASE */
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
    "auth/popup-blocked": "El navegador bloqueó la ventana emergente. Permite las ventanas emergentes para este sitio.",
    "auth/unauthorized-domain": "Este dominio no está autorizado en Firebase Authentication.",
    "permission-denied": "Firebase rechazó la operación por las reglas de Firestore. Revisa las reglas publicadas."
  };
  return mensajes[codigo] || `No se pudo completar la operación (${codigo || "error"}). Revisa la conexión e inténtalo nuevamente.`;
}

/* ESTILOS DEL SISTEMA DE SOLICITUDES */
const estilosSolicitudes = document.createElement("style");
estilosSolicitudes.textContent = `
  .fixia-form-solicitud { display:grid; gap:9px; margin-top:18px; }
  .fixia-form-solicitud label { font-weight:600; margin-top:5px; }
  .fixia-form-solicitud input, .fixia-form-solicitud select, .fixia-form-solicitud textarea { width:100%; box-sizing:border-box; padding:12px; border:1px solid #d7dce5; border-radius:10px; font:inherit; background:#fff; color:#172033; }
  .fixia-form-solicitud textarea { resize:vertical; }
  .fixia-ayuda { color:#687386; font-size:.85rem; }
  .fixia-preview { display:grid; gap:6px; }
  .fixia-archivo-item { padding:8px 10px; background:#f2f5fa; border-radius:8px; overflow-wrap:anywhere; font-size:.9rem; }
  .fixia-solicitud-card { border:1px solid #e0e5ed; border-radius:14px; padding:16px; margin:14px 0; background:#fff; }
  .fixia-solicitud-top { display:flex; justify-content:space-between; align-items:center; gap:8px; }
  .fixia-estado { font-size:.8rem; border-radius:20px; padding:5px 10px; background:#eaf2ff; color:#2454a6; }
  .fixia-media-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:8px; margin:12px 0; }
  .fixia-media-grid img, .fixia-media-grid video { width:100%; max-height:220px; object-fit:cover; border-radius:9px; background:#eef1f5; }
  #publicarSolicitud:disabled { opacity:.6; cursor:wait; }
`;
document.head.append(estilosSolicitudes);

/* MODALES */
[modalAcceso, modalGeneral].forEach(modal => {
  modal.addEventListener("click", evento => {
    if (evento.target === modal) modal.classList.remove("visible");
  });
});

/* PROGRESO Y VOLVER ARRIBA */
const progreso = $("#progreso");
const volverArriba = $("#volverArriba");

window.addEventListener("scroll", () => {
  const altura = document.documentElement.scrollHeight - window.innerHeight;
  const porcentaje = altura > 0 ? (window.scrollY / altura) * 100 : 0;
  progreso.style.width = porcentaje + "%";
  volverArriba.style.display = window.scrollY > 350 ? "block" : "none";
});

volverArriba.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

/* SECCIÓN ACTIVA */
const secciones = $$("main section[id]");
const enlacesNavegacion = $$(".navegacion a");

window.addEventListener("scroll", () => {
  let actual = "";
  secciones.forEach(seccion => {
    if (window.scrollY >= seccion.offsetTop - 150) actual = seccion.id;
  });
  enlacesNavegacion.forEach(enlace => {
    enlace.classList.toggle("activo", enlace.getAttribute("href") === "#" + actual);
  });
});

/* INICIO */
cargarTrabajadores();
