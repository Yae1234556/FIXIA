(() => {
  const categories = [
    { name: "Electricidad", words: ["luz", "enchufe", "tomacorriente", "cable", "corto circuito", "interruptor", "electric", "foco"] },
    { name: "Gasfitería", words: ["agua", "tubería", "tuberia", "fuga", "caño", "grifo", "lavadero", "inodoro", "desagüe", "desague", "gas"] },
    { name: "Carpintería", words: ["mueble", "puerta", "mesa", "silla", "madera", "ropero", "carpinter"] },
    { name: "Computación", words: ["computadora", "laptop", "pc", "impresora", "virus", "teclado", "pantalla", "internet", "wifi", "comput"] },
    { name: "Limpieza", words: ["limpiar", "limpieza", "polvo", "lavar", "desinfectar"] },
    { name: "Albañilería", words: ["pared", "techo", "piso", "cemento", "ladrillo", "grieta", "construcción", "construccion", "albañil"] }
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const create = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function detectCategory(message) {
    const normalized = message.toLowerCase();
    const match = categories
      .map(category => ({
        name: category.name,
        score: category.words.reduce((total, word) => total + (normalized.includes(word) ? 1 : 0), 0)
      }))
      .sort((a, b) => b.score - a.score)[0];
    return match && match.score > 0 ? match.name : "";
  }

  function getWorkers() {
    return [...document.querySelectorAll("#listaTrabajadores .trabajador")].slice(0, 20).map(card => ({
      name: $("h3", card)?.textContent?.trim() || "",
      specialty: $(".especialidad", card)?.textContent?.trim() || card.dataset.categoria || "",
      location: $(".ubicacion", card)?.textContent?.replace(/^📍\s*/, "").trim() || "",
      description: $("p", card)?.textContent?.trim() || ""
    })).filter(worker => worker.name || worker.specialty);
  }

  function basicAnswer(message) {
    const category = detectCategory(message);
    const lower = message.toLowerCase();
    if (/olor a gas|fuga de gas|huele a gas/.test(lower)) {
      return "Por seguridad, no enciendas luces, interruptores ni llamas. Sal del lugar y comunícate con el servicio de emergencia o proveedor de gas. La categoría relacionada en FIXIA es Gasfitería, pero primero atiende el riesgo.";
    }
    if (/chispa|cable pelado|corto circuito|descarga eléctrica|descarga electrica/.test(lower)) {
      return "Puede ser peligroso. Aléjate del área y corta la energía solo si puedes hacerlo sin acercarte al riesgo. No manipules cables. Busca un electricista profesional.";
    }
    if (!category) {
      return "Cuéntame qué problema tienes y dónde ocurre (sin compartir tu dirección exacta). Te ayudaré a identificar la categoría de FIXIA: Electricidad, Gasfitería, Carpintería, Computación, Limpieza o Albañilería.";
    }
    const matches = getWorkers().filter(worker => worker.specialty.toLowerCase() === category.toLowerCase());
    const people = matches.length
      ? " En la página aparecen estos perfiles relacionados: " + matches.map(worker => worker.name + (worker.location ? " (" + worker.location + ")" : "")).join(", ") + ". Revisa sus detalles antes de elegir."
      : " Por ahora no veo perfiles publicados de esa especialidad en las tarjetas visibles.";
    return "Por lo que describes, la categoría más adecuada parece ser " + category + "." + people + " Esta sugerencia se basa en la descripción y no confirma la experiencia ni la verificación del trabajador.";
  }

  function init() {
    if ($("#fixiaAiLauncher")) return;

    const styleLink = document.createElement("link");
    styleLink.rel = "stylesheet";
    styleLink.href = "fixia-ai.css";
    document.head.appendChild(styleLink);

    const launcher = create("button", "fixia-ai-launcher", "✦");
    launcher.id = "fixiaAiLauncher";
    launcher.type = "button";
    launcher.setAttribute("aria-label", "Abrir asistente FIXIA AI");
    launcher.title = "FIXIA AI";

    const panel = create("section", "fixia-ai-panel");
    panel.id = "fixiaAiPanel";
    panel.hidden = true;
    panel.setAttribute("aria-label", "Asistente FIXIA AI");

    const header = create("div", "fixia-ai-header");
    const heading = create("div", "fixia-ai-heading");
    heading.append(create("strong", "", "FIXIA AI"), create("small", "", "Asistente para encontrar soluciones"));
    const close = create("button", "fixia-ai-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Cerrar asistente");
    header.append(heading, close);

    const notice = create("p", "fixia-ai-notice", "No compartas DNI, contraseñas, datos bancarios ni tu dirección exacta.");
    const messagesBox = create("div", "fixia-ai-messages");
    messagesBox.setAttribute("aria-live", "polite");
    const form = create("form", "fixia-ai-form");
    const input = create("textarea", "fixia-ai-input");
    input.rows = 2;
    input.maxLength = 1200;
    input.placeholder = "Ej. Tengo una fuga de agua en el lavadero...";
    input.required = true;
    input.setAttribute("aria-label", "Describe tu problema");
    const send = create("button", "fixia-ai-send", "Enviar");
    send.type = "submit";
    form.append(input, send);

    panel.append(header, notice, messagesBox, form);
    document.body.append(launcher, panel);

    const history = [];
    let busy = false;
    let lastRequestAt = 0;

    function addMessage(role, text) {
      const bubble = create("div", "fixia-ai-message " + (role === "user" ? "is-user" : "is-assistant"));
      bubble.textContent = text;
      messagesBox.appendChild(bubble);
      messagesBox.scrollTop = messagesBox.scrollHeight;
    }

    function openPanel() {
      panel.hidden = false;
      launcher.classList.add("is-hidden");
      if (!history.length) {
        const welcome = "¡Hola! Soy FIXIA AI. Cuéntame qué necesitas reparar y te ayudaré a identificar el servicio y revisar los perfiles disponibles.";
        history.push({ role: "assistant", content: welcome });
        addMessage("assistant", welcome);
      }
      input.focus();
    }

    function closePanel() {
      panel.hidden = true;
      launcher.classList.remove("is-hidden");
    }

    launcher.addEventListener("click", openPanel);
    close.addEventListener("click", closePanel);

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const message = input.value.trim();
      if (!message || busy) return;

      const now = Date.now();
      if (now - lastRequestAt < 1200) return;
      lastRequestAt = now;
      busy = true;
      send.disabled = true;
      input.disabled = true;
      input.value = "";
      history.push({ role: "user", content: message });
      addMessage("user", message);
      const pending = create("div", "fixia-ai-message is-assistant is-pending", "Estoy revisando tu consulta...");
      messagesBox.appendChild(pending);
      messagesBox.scrollTop = messagesBox.scrollHeight;

      let answer = "";
      try {
        const response = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: history.slice(-8),
            workers: getWorkers().map(worker => ({ specialty: worker.specialty }))
          })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "El asistente no está disponible.");
        answer = data.answer;
      } catch (error) {
        answer = basicAnswer(message) + "\n\n(Estoy usando el modo básico de FIXIA porque la IA conversacional no está disponible en este momento.)";
      }

      pending.remove();
      history.push({ role: "assistant", content: answer });
      addMessage("assistant", answer);
      busy = false;
      send.disabled = false;
      input.disabled = false;
      input.focus();
    });

    addMessage("assistant", "¡Hola! Soy FIXIA AI. Cuéntame qué necesitas reparar y te ayudaré a identificar el servicio y revisar los perfiles disponibles.");
    history.push({ role: "assistant", content: "¡Hola! Soy FIXIA AI. Cuéntame qué necesitas reparar y te ayudaré a identificar el servicio y revisar los perfiles disponibles." });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
