import { $, $$, esc, icon, icons, loading, toast } from "./ui.js";
import { api, post } from "./api.js";
import resumen from "./pages/resumen.js";
import emergencias from "./pages/emergencias.js";
import solicitudes from "./pages/solicitudes.js";
import inventario from "./pages/inventario.js";
import entregas from "./pages/entregas.js";
import brigadas from "./pages/brigadas.js";
import personal from "./pages/personal.js";
import catalogos from "./pages/catalogos.js";
import reportes from "./pages/reportes.js";
import expedientes from "./pages/expedientes.js";
icons();
window.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  toast(event.reason?.message || "No se pudo completar la operación.", true);
});
const session = await api("/auth/sesion").catch((err) => {
  document.querySelector("#content").innerHTML =
    `<div class="page-error"><div><h2>No se pudo verificar tu sesión</h2><p>${esc(err.message)}</p><a class="btn" href="/login.html">Ir al acceso interno</a></div></div>`;
  return null;
});
if (session && !session.usuario) location.replace("/login.html");
if (session?.usuario) {
  const usuario = session.usuario,
    admin = usuario.rol === "administrador";
  let generation = 0,
    cleanup = [];
  const routes = {
    resumen: { title: "Resumen", icon: "grid", render: resumen },
    emergencias: { title: "Emergencias", icon: "alert", render: emergencias },
    solicitudes: { title: "Solicitudes", icon: "file", render: solicitudes },
    inventario: {
      title: "Inventario",
      icon: "box",
      render: inventario,
      admin: true,
    },
    entregas: {
      title: "Entregas",
      icon: "truck",
      render: entregas,
      admin: true,
    },
    brigadas: { title: "Brigadas", icon: "users", render: brigadas },
    personal: {
      title: "Personal y membresías",
      icon: "shield",
      render: personal,
      admin: true,
    },
    catalogos: {
      title: "Catálogos",
      icon: "database",
      render: catalogos,
      admin: true,
    },
    reportes: { title: "Reportes", icon: "chart", render: reportes },
    expedientes: {
      title: "Expedientes",
      icon: "folder",
      render: expedientes,
      admin: true,
    },
  };
  const groups = [
    ["Gestión general", ["resumen", "emergencias", "solicitudes"]],
    [
      "Recursos y equipos",
      ["inventario", "entregas", "brigadas", "personal", "catalogos"],
    ],
    ["Seguimiento", ["reportes", "expedientes"]],
  ];
  $("#navigation").innerHTML = groups
    .map(
      ([title, items]) =>
        `<div class="nav-group-title">${title}</div>${items
          .filter((k) => !routes[k].admin || admin)
          .map(
            (k) =>
              `<a class="nav-link" href="#${k}" data-route="${k}">${icon(routes[k].icon)}${routes[k].title}</a>`,
          )
          .join("")}`,
    )
    .join("");
  $("#user-chip").innerHTML =
    `<span class="avatar" aria-hidden="true">${esc(usuario.nombre_completo.slice(0, 2).toUpperCase())}</span><span class="user-name">${esc(usuario.nombre_usuario)}<small>${admin ? "Administrador" : "Consulta interna · solo lectura"}</small></span>`;
  $("#logout").onclick = async () => {
    const b = $("#logout");
    b.disabled = true;
    try {
      await post("/auth/logout", {});
      location.replace("/login.html");
    } catch (e) {
      toast(e.message, true);
      b.disabled = false;
    }
  };
  const toggle = (open) => $("#app").classList.toggle("menu-open", open);
  $("#open-menu").onclick = () => toggle(true);
  $("#menu-overlay").onclick = () => toggle(false);
  $("#navigation").addEventListener("click", () => toggle(false));
  async function render() {
    const number = ++generation;
    for (const fn of cleanup) fn();
    cleanup = [];
    const [key, query = ""] = (location.hash.slice(1) || "resumen").split("?"),
      route = routes[key] || routes.resumen;
    $$(".nav-link").forEach((a) => {
      const active = a.dataset.route === (routes[key] ? key : "resumen");
      a.classList.toggle("active", active);
      active
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current");
    });
    $("#breadcrumb").textContent = route.title;
    document.title = route.title + " · Centro de operaciones";
    const container = $("#content");
    container.innerHTML = "";
    const root = document.createElement("div");
    root.innerHTML = loading();
    container.append(root);
    const ctx = {
      root,
      admin,
      usuario,
      params: new URLSearchParams(query),
      refresh: render,
      go(hash) {
        if (location.hash.slice(1) === hash) render();
        else location.hash = hash;
      },
      active: () => number === generation,
      cleanup(fn) {
        if (number === generation) cleanup.push(fn);
        else fn();
      },
    };
    if (route.admin && !admin) {
      root.innerHTML = `<div class="page-error"><div>${icon("shield")}<h2>Acceso reservado al administrador</h2><p>Tu cuenta permite consultar emergencias, solicitudes, brigadas y reportes.</p><a class="btn" href="#resumen">Volver al resumen</a></div></div>`;
      return;
    }
    try {
      await route.render(ctx);
      if (number !== generation) return;
      $$("[data-refresh]", root).forEach((b) => (b.onclick = render));
    } catch (e) {
      if (number !== generation) return;
      root.innerHTML = `<div class="page-error"><div>${icon("alert")}<h2>No pudimos cargar esta sección</h2><p>${esc(e.message)}</p><button class="btn" data-retry>Volver a intentar</button></div></div>`;
      $("[data-retry]", root).onclick = render;
    }
  }
  window.addEventListener("hashchange", render);
  await render();
}
