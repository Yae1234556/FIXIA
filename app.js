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
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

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

contenidoGeneral.addEventListener("click", async evento => {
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

function abrirAcceso() {
  modalAcceso.classList.add("visible");
  seleccionRol.classList.remove("oculto");
  formularioCuenta.classList.add("oculto");
  formCuenta.reset();
  $("#mensajeCuenta").textContent = "";
  rolSeleccionado = "";
}

$("#abrirAcceso").addEventListener("click", abrirAcceso);
$("#abrirRegistro").addEventListener("click", abrirAcceso);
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
  const botonesAcceso = [$("#abrirAcceso"), $("#abrirRegistro")];

  if (user && perfil) {
    $("#abrirAcceso").textContent = perfil.nombre || user.displayName || "Mi cuenta";
    $("#abrirAcceso").onclick = () => mostrarGeneral(`
      <span class="etiqueta">MI CUENTA</span>
      <h2>${escaparHTML(perfil.nombre || "Usuario")}</h2>
      <p><strong>Correo:</strong> ${escaparHTML(user.email || "")}</p>
      <p><strong>Tipo:</strong> ${escaparHTML(perfil.rol || "")}</p>
      <button class="btn-enviar" id="cerrarSesion">Cerrar sesión</button>
    `);
    $("#abrirRegistro").classList.add("oculto");
  } else {
    $("#abrirAcceso").textContent = "Ingresar";
    $("#abrirAcceso").onclick = abrirAcceso;
    $("#abrirRegistro").classList.remove("oculto");
    $("#abrirRegistro").onclick = abrirAcceso;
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
    actualizarNavegacion(user, perfilActual);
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
          abrirAcceso();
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
    filtrarServicios(seleccion);
    $("#trabajadores").scrollIntoView({ behavior: "smooth" });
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
      abrirAcceso();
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
