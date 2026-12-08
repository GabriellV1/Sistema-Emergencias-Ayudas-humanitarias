export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  cross: "M12 4v16M4 12h16",
  arrow: "M5 12h14m-5-5 5 5-5 5",
  chevron: "m9 5 7 7-7 7",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M6 18 18 6",
  refresh:
    "M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1",
  search: "M21 21l-4.6-4.6M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  alert: "m12 3 10 18H2L12 3zM12 9v5M12 17v.1",
  file: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  box: "m12 3 9 5v9l-9 5-9-5V8l9-5zM3 8l9 5 9-5M12 13v9M8 5l9 5",
  truck:
    "M1 4h13v13H1zM14 9h5l4 4v4h-9M7 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0M21 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  chart: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  folder: "M3 7V4h6l2 3h10v13H3zM3 10h18",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  plus: "M12 5v14M5 12h14",
  edit: "m16 3 5 5-12 12-6 1 1-6L16 3zM13 6l5 5",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
  check: "m5 12 4 4L19 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  eye: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  shield: "m12 2 9 4v7c0 6-9 9-9 9s-9-3-9-9V6l9-4zM8 12l3 3 5-6",
  logout: "M9 4H3v16h6M12 12h10m-4-4 4 4-4 4",
  database:
    "M20 5c0 2-4 3-8 3s-8-1-8-3 4-3 8-3 8 1 8 3M4 5v14c0 2 4 3 8 3s8-1 8-3V5M4 12c0 2 4 3 8 3s8-1 8-3",
  home: "m3 11 9-8 9 8M5 10v11h14V10M9 21v-8h6v8",
  info: "M12 11v6M12 7v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
};
export const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.file}"/></svg>`;
export function icons(root = document) {
  $$("[data-icon]", root).forEach(
    (el) => (el.innerHTML = icon(el.dataset.icon)),
  );
}
export const n = (v) =>
  new Intl.NumberFormat("es-PE", { maximumFractionDigits: 3 }).format(
    Number(v) || 0,
  );
export function date(v, solo = false) {
  if (!v) return "—";
  const d = new Date(
    solo && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
      ? v + "T12:00:00-05:00"
      : v,
  );
  if (!Number.isFinite(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "short",
    ...(solo ? {} : { timeStyle: "short" }),
  }).format(d);
}
export function localDate(v = new Date()) {
  const d = new Date(v);
  const partes = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return partes.replace(" ", "T");
}
export const id = (prefijo) =>
  prefijo +
  Date.now().toString(36).toUpperCase() +
  Math.random().toString(36).slice(2, 6).toUpperCase();
export const cerrado = (s) => ["atendida", "cancelada"].includes(s);
export function badge(v) {
  const color =
    {
      atendida: "green",
      finalizada: "green",
      operativa: "green",
      disponible: "green",
      alta: "red",
      cancelada: "red",
      inactiva: "red",
      "en atención": "amber",
      "en ejecución": "amber",
      media: "amber",
      mantenimiento: "amber",
      asignada: "blue",
      pendiente: "blue",
      registrada: "blue",
      baja: "",
    }[v] || "";
  return `<span class="pill ${color}">${esc(v)}</span>`;
}
export const search = (placeholder = "Buscar…", value = "") =>
  `<label class="search-field">${icon("search")}<input type="search" data-search placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(value)}" maxlength="150"></label>`;
export const options = (
  rows,
  key,
  label,
  selected = "",
  placeholder = "Selecciona una opción",
) =>
  `<option value="">${esc(placeholder)}</option>` +
  rows
    .map(
      (r) =>
        `<option value="${esc(r[key])}" ${r[key] === selected ? "selected" : ""}>${esc(typeof label === "function" ? label(r) : r[label])}</option>`,
    )
    .join("");
export const stateOptions = (selected = "") =>
  options(
    ["registrada", "pendiente", "en atención", "atendida", "cancelada"].map(
      (s) => ({ s }),
    ),
    "s",
    "s",
    selected,
    "Todos los estados",
  );
export const empty = (
  title = "No hay registros",
  message = "Los registros aparecerán aquí cuando se guarden.",
  action = "",
) =>
  `<div class="empty">${icon("folder")}<h3>${esc(title)}</h3><p>${esc(message)}</p>${action}</div>`;
export const loading = () =>
  `<div class="loading"><span class="spinner"></span>Consultando la información…</div>`;
export function toast(message, error = false) {
  let stack = $("#toasts");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toasts";
    stack.className = "toast-stack";
    stack.setAttribute("role", "status");
    document.body.append(stack);
  }
  const el = document.createElement("div");
  el.className = "toast" + (error ? " error" : "");
  el.innerHTML =
    icon(error ? "alert" : "check") + `<span>${esc(message)}</span>`;
  stack.append(el);
  setTimeout(() => el.remove(), 7000);
}
export function pageHead(title, description, buttons = "") {
  return `<div class="demo-tag"><span class="dot"></span>PROYECTO ACADÉMICO · DATOS DE DEMOSTRACIÓN</div><header class="page-head"><div><p class="eyebrow">Emergencias y ayuda humanitaria</p><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="actions">${buttons}<button class="btn" data-refresh>${icon("refresh")}Actualizar</button></div></header>`;
}
export const newButton = (label = "Nuevo registro") =>
  `<button class="btn primary" data-new>${icon("plus")}${esc(label)}</button>`;
export const footer = () =>
  `<footer class="page-footer"><span>Sistema de Emergencias y Ayuda Humanitaria · Arequipa</span><span>Hora de Arequipa (UTC−5) · Actualizado ${date(new Date())}</span></footer>`;
export function table(headers, rows) {
  const labeled = rows.replace(/<tr>([\s\S]*?)<\/tr>/g, (_, cells) => {
    let index = 0;
    return (
      "<tr>" +
      cells.replace(
        /<td(\s[^>]*)?>/g,
        (_tag, attrs = "") =>
          `<td${attrs} data-label="${esc((headers[index++] || "").replace(/^#/, ""))}">`,
      ) +
      "</tr>"
    );
  });
  return `<div class="table-wrap"><table data-responsive><thead><tr>${headers.map((h) => `<th ${h.startsWith("#") ? 'class="numeric"' : ""}>${esc(h.replace(/^#/, ""))}</th>`).join("")}</tr></thead><tbody>${labeled}</tbody></table></div>`;
}
export const rowButton = (action, code, label, style = "ghost", ic = "") =>
  `<button class="btn small ${style}" data-action="${esc(action)}" data-id="${esc(code)}">${ic ? icon(ic) : ""}${esc(label)}</button>`;
export const quantities = (details, field = "cantidad_solicitada") =>
  (details || [])
    .map(
      (d) =>
        `${esc(d.nombre || d.suministro)} <span class="muted">${n(d[field])} ${esc(d.unidad_medida)}</span>`,
    )
    .join("<br>") || '<span class="muted">Apoyo sin suministros</span>';
export const keyValues = (rows) =>
  `<dl class="key-values">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
export function modal({
  title,
  subtitle = "",
  body,
  submit = "",
  danger = false,
  size = "",
  onSubmit,
  onMount,
  onClose,
}) {
  const el = document.createElement("dialog");
  el.className = "modal " + size;
  const heading = "modal-" + id("");
  el.setAttribute("aria-labelledby", heading);
  el.innerHTML = `<form><header class="modal-head"><div><h2 id="${heading}">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div><button class="btn icon-only ghost" type="button" data-cancel aria-label="Cerrar ventana">${icon("close")}</button></header><div class="modal-body"><div class="error-box" role="alert" data-error hidden></div>${body}</div><footer class="modal-foot"><button class="btn" type="button" data-cancel>${submit ? "Cancelar" : "Cerrar"}</button>${submit ? `<button class="btn ${danger ? "danger" : "primary"}" type="submit">${esc(submit)}</button>` : ""}</footer></form>`;
  document.body.append(el);
  $$("label", el).forEach((label, index) => {
    const field = label.querySelector("input,select,textarea");
    if (!field) return;
    const title =
      [...label.childNodes]
        .filter((node) => node.nodeType === 3)
        .map((node) => node.textContent.trim())
        .join(" ")
        .trim() || label.querySelector(".sr-only")?.textContent;
    if (title && !field.hasAttribute("aria-label"))
      field.setAttribute("aria-label", title);
    const help = label.querySelector("small");
    if (help) {
      help.id = heading + "-help-" + index;
      field.setAttribute("aria-describedby", help.id);
    }
  });
  let resolve,
    busy = false,
    done = false;
  const result = new Promise((r) => (resolve = r));
  const form = $("form", el);
  function close(value) {
    if (done) return;
    done = true;
    onClose?.();
    el.close();
    el.remove();
    resolve(value);
  }
  $$("[data-cancel]", el).forEach((b) =>
    b.addEventListener("click", () => {
      if (!busy) close();
    }),
  );
  el.addEventListener("cancel", (e) => {
    e.preventDefault();
    if (!busy) close();
  });
  el.addEventListener("click", (e) => {
    if (e.target === el && !busy) {
      const b = el.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        close();
    }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!onSubmit || busy) return;
    const error = $("[data-error]", el);
    error.hidden = true;
    busy = true;
    el.setAttribute("aria-busy", "true");
    const buttons = $$(".modal-foot button,.modal-head button", el);
    buttons.forEach((b) => (b.disabled = true));
    const button = $('[type="submit"]', el),
      original = button.innerHTML;
    button.innerHTML = '<span class="spinner"></span>Guardando…';
    try {
      const value = await onSubmit(
        Object.fromEntries(new FormData(form)),
        form,
        el,
      );
      if (value !== false) close(value ?? true);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      error.scrollIntoView({ block: "nearest" });
    } finally {
      busy = false;
      el.removeAttribute("aria-busy");
      buttons.forEach((b) => (b.disabled = false));
      button.innerHTML = original;
    }
  });
  el.showModal();
  onMount?.(el, form);
  return { el, form, result, close };
}
export async function confirm({
  title,
  description,
  submit = "Confirmar",
  danger = false,
  onConfirm,
}) {
  return modal({
    title,
    body: `<p class="responsive-detail">${esc(description)}</p>`,
    submit,
    danger,
    size: "narrow",
    onSubmit: onConfirm,
  }).result;
}
export function bindRows(root, handlers) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (b && root.contains(b)) {
      const f = handlers[b.dataset.action];
      if (f)
        Promise.resolve(f(b.dataset.id, b)).catch((err) =>
          toast(err.message, true),
        );
    }
  });
}
export function listenFilters(root, fn) {
  $$("input[type=search],select[data-filter]", root).forEach((el) =>
    el.addEventListener(el.tagName === "SELECT" ? "change" : "input", fn),
  );
}
export function exportJSON(filename, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function hasText(row, q, keys) {
  return keys
    .map((k) => String(row[k] ?? ""))
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .includes(
      q
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase(),
    );
}
