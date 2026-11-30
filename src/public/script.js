const seccionNoticias = document.querySelector("#seccionNoticias");
const textoBuscadoInput = document.querySelector("#textoBuscado");
const periodicoButtons = document.querySelectorAll(".periodico-btn");
const sentinel = document.querySelector("#sentinel");
const loader = document.querySelector("#loader");

const state = {
  page: 2,
  limit: 50,
  loading: false,
  hasNextPage: true,
  periodicosIds: Array.from(periodicoButtons).map(
    (button) => button.dataset.id,
  ),
  textoBuscado: "",
};

for (const button of periodicoButtons) {
  button.classList.add("is-selected");
}

const escapeHtml = (value) => {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
};

const formatDate = (value) => {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const renderNoticia = (noticia) => {
  const periodico = noticia.periodico ?? {};
  const hasImage = Boolean(noticia.image);

  const link = document.createElement("a");
  link.className = "noticia-link";
  link.href = noticia.link;
  link.target = "_blank";
  link.rel = "noopener noreferrer";

  link.innerHTML = `
    <article class="noticia${hasImage ? " has-image" : ""}">
      ${
        hasImage
          ? `<img
              class="noticia-bg"
              src="${escapeHtml(noticia.image)}"
              alt=""
              loading="lazy"
              onerror="this.closest('article').classList.remove('has-image'); this.remove();"
            >`
          : ""
      }
      <div class="noticia-header">
        <img src="${escapeHtml(periodico.logo)}" alt="${escapeHtml(periodico.nombre)}">
        <div>
          <h3>${escapeHtml(periodico.nombre)}</h3>
          <p>
            <small class="fecha-relativa" data-date="${escapeHtml(noticia.isoDate)}">
              ${escapeHtml(formatRelativeTime(noticia.isoDate))}
            </small>
          </p>
        </div>
      </div>

      <h2>${escapeHtml(noticia.title)}</h2>
    </article>
  `;

  return link;
};

const setLoaderVisible = (visible) => {
  if (!loader) {
    return;
  }

  loader.style.display = visible ? "block" : "none";
};

const cargarNoticias = async ({ reset = false } = {}) => {
  if (state.loading || !state.hasNextPage) {
    return;
  }

  state.loading = true;
  setLoaderVisible(true);

  try {
    const response = await fetch("/noticias/buscar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        page: state.page,
        limit: state.limit,
        periodicosIds:
          state.periodicosIds.length > 0 ? state.periodicosIds : null,
        textoBuscado: state.textoBuscado,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json();

    if (reset) {
      seccionNoticias.innerHTML = "";
    }

    for (const noticia of result.data) {
      seccionNoticias.appendChild(renderNoticia(noticia));
    }

    state.hasNextPage = result.pagination.hasNextPage;
    state.page += 1;
  } catch (error) {
    console.error("Error cargando noticias:", error);
  } finally {
    state.loading = false;
    setLoaderVisible(false);
  }
};

const resetAndLoad = async () => {
  state.page = 1;
  state.hasNextPage = true;
  seccionNoticias.innerHTML = "";

  await cargarNoticias({ reset: true });
};

const getAllPeriodicoIds = () => {
  return Array.from(periodicoButtons)
    .map((button) => button.dataset.id)
    .filter(Boolean);
};

const areAllPeriodicosSelected = () => {
  return state.periodicosIds.length === getAllPeriodicoIds().length;
};

const syncPeriodicoButtons = () => {
  for (const button of periodicoButtons) {
    const id = button.dataset.id;
    button.classList.toggle("is-selected", state.periodicosIds.includes(id));
  }
};

for (const button of periodicoButtons) {
  button.addEventListener("click", async () => {
    const id = button.dataset.id;

    if (!id) {
      return;
    }

    const isSelected = state.periodicosIds.includes(id);
    const allSelected = areAllPeriodicosSelected();

    if (allSelected) {
      // Si estaban todos seleccionados, al pulsar uno se queda solo ese
      state.periodicosIds = [id];
    } else if (isSelected) {
      // Si ya estaba seleccionado, lo quitamos
      state.periodicosIds = state.periodicosIds.filter(
        (currentId) => currentId !== id,
      );

      // Opcional: si no queda ninguno, volver a seleccionar todos
      if (state.periodicosIds.length === 0) {
        state.periodicosIds = getAllPeriodicoIds();
      }
    } else {
      // Si no estaba seleccionado, lo añadimos
      state.periodicosIds.push(id);
    }

    syncPeriodicoButtons();

    await resetAndLoad();
  });
}

let searchTimeout = null;

textoBuscadoInput.addEventListener("input", () => {
  clearTimeout(searchTimeout);

  searchTimeout = setTimeout(async () => {
    state.textoBuscado = textoBuscadoInput.value.trim();
    await resetAndLoad();
  }, 350);
});

const observer = new IntersectionObserver(
  async (entries) => {
    const [entry] = entries;

    if (entry.isIntersecting) {
      await cargarNoticias();
    }
  },
  {
    root: null,
    rootMargin: "300px",
    threshold: 0,
  },
);

const relativeTimeFormatter = new Intl.RelativeTimeFormat("es", {
  numeric: "auto",
});

const formatRelativeTime = (value) => {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const diffMs = date.getTime() - Date.now();
  const diffSeconds = Math.round(diffMs / 1000);
  const diffMinutes = Math.round(diffSeconds / 60);
  const diffHours = Math.round(diffMinutes / 60);
  const diffDays = Math.round(diffHours / 24);
  const diffWeeks = Math.round(diffDays / 7);
  const diffMonths = Math.round(diffDays / 30);
  const diffYears = Math.round(diffDays / 365);

  if (Math.abs(diffSeconds) < 60) {
    return relativeTimeFormatter.format(diffSeconds, "second");
  }

  if (Math.abs(diffMinutes) < 60) {
    return relativeTimeFormatter.format(diffMinutes, "minute");
  }

  if (Math.abs(diffHours) < 24) {
    return relativeTimeFormatter.format(diffHours, "hour");
  }

  if (Math.abs(diffDays) < 7) {
    return relativeTimeFormatter.format(diffDays, "day");
  }

  if (Math.abs(diffWeeks) < 5) {
    return relativeTimeFormatter.format(diffWeeks, "week");
  }

  if (Math.abs(diffMonths) < 12) {
    return relativeTimeFormatter.format(diffMonths, "month");
  }

  return relativeTimeFormatter.format(diffYears, "year");
};

const actualizarFechasRelativas = () => {
  const fechas = document.querySelectorAll(".fecha-relativa");

  for (const fecha of fechas) {
    const value = fecha.dataset.date;
    fecha.textContent = formatRelativeTime(value);
  }
};

actualizarFechasRelativas();

setInterval(actualizarFechasRelativas, 60_000);

observer.observe(sentinel);



const cumpleFiltrosActivos = (noticia) => {
  const periodicoId = String(noticia.periodicoId ?? noticia.periodico?._id ?? "");

  if (
    state.periodicosIds.length > 0 &&
    periodicoId &&
    !state.periodicosIds.includes(periodicoId)
  ) {
    return false;
  }

  if (state.textoBuscado) {
    const titulo = String(noticia.title ?? "").toLowerCase();
    const busqueda = state.textoBuscado.toLowerCase();
    if (!titulo.includes(busqueda)) {
      return false;
    }
  }

  return true;
};

const eventSource = new EventSource("/noticias/stream");

eventSource.onmessage = (event) => {
  try {
    const noticia = JSON.parse(event.data);

    if (!cumpleFiltrosActivos(noticia)) {
      return;
    }

    // Evitar duplicados si la noticia ya estaba renderizada
    if (seccionNoticias.querySelector(`a[href="${CSS.escape(noticia.link)}"]`)) {
      return;
    }

    const card = renderNoticia(noticia);
    card.classList.add("noticia-nueva");
    seccionNoticias.prepend(card);
  } catch (error) {
    console.error("Error procesando evento SSE:", error);
  }
};