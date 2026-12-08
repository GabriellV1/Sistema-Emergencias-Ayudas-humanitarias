import {
  $,
  icons,
  esc,
  search,
  options,
  badge,
  date,
  empty,
  modal,
  keyValues,
  hasText,
} from "./ui.js";
import { api } from "./api.js";
import { mapa } from "./mapa.js";
icons();
let rows = [],
  map;
$("#public-filters").innerHTML =
  search("Buscar por código, distrito o ubicación…") +
  '<select data-type aria-label="Tipo de desastre"></select><select data-state aria-label="Estado"></select>';
function detalle(e) {
  modal({
    title: e.tipo_desastre,
    subtitle: e.cod_emergencia,
    body:
      keyValues([
        ["Ubicación", esc(e.ubicacion)],
        ["Distrito", esc(e.distrito || "No registrado")],
        ["Fecha y hora", date(e.fecha_hora_ocurrencia)],
        ["Estado", badge(e.estado_atencion)],
      ]) +
      `<p class="responsive-detail">${esc(e.descripcion)}</p><div class="notice section-gap">${e.latitud == null ? "Sin coordenadas registradas. Este registro no tiene un marcador en el mapa." : `${e.ubicacion_aproximada ? "Ubicación aproximada" : "Coordenadas registradas"}: ${esc(e.latitud)}, ${esc(e.longitud)}.`}</div>`,
    size: "narrow",
  });
}
function render() {
  const q = $("[data-search]").value,
    t = $("[data-type]").value,
    s = $("[data-state]").value;
  const filtered = rows.filter(
    (e) =>
      hasText(e, q, [
        "cod_emergencia",
        "ubicacion",
        "distrito",
        "tipo_desastre",
      ]) &&
      (!t || e.tipo_desastre === t) &&
      (!s || e.estado_atencion === s),
  );
  const ubicadas = filtered.filter((e) => e.latitud != null);
  $("#list-caption").textContent =
    `${filtered.length} registros · ${ubicadas.length} en el mapa`;
  $("#map-caption").textContent =
    `${filtered.length - ubicadas.length} sin coordenadas · Las ubicaciones aproximadas se indican en el detalle`;
  $("#public-list").innerHTML =
    filtered
      .map(
        (e) =>
          `<button class="public-item" data-id="${esc(e.cod_emergencia)}"><span class="row"><h3>${esc(e.tipo_desastre)}</h3>${badge(e.estado_atencion)}</span><p>${esc(e.ubicacion)}</p><small>${esc(e.cod_emergencia)} · ${date(e.fecha_hora_ocurrencia)}${e.latitud == null ? " · Sin ubicar" : ""}</small></button>`,
      )
      .join("") || empty("Sin coincidencias", "Prueba con otros filtros.");
  map?.update(filtered);
}
async function load() {
  const b = $("#public-refresh");
  b.disabled = true;
  try {
    rows = await api("/emergencias");
    const t = $("[data-type]").value,
      s = $("[data-state]").value;
    $("[data-type]").innerHTML = options(
      [...new Set(rows.map((r) => r.tipo_desastre))].sort().map((v) => ({ v })),
      "v",
      "v",
      t,
      "Todos los tipos",
    );
    $("[data-state]").innerHTML = options(
      ["registrada", "en atención", "atendida", "cancelada"].map((v) => ({
        v,
      })),
      "v",
      "v",
      s,
      "Todos los estados",
    );
    $("#public-total").textContent = rows.filter(
      (e) => !["atendida", "cancelada"].includes(e.estado_atencion),
    ).length;
    if (!map) map = mapa($("#public-map"));
    render();
    $("#public-updated").textContent =
      "Actualizado " + date(new Date()) + " · Hora de Arequipa";
  } catch (e) {
    $("#public-list").innerHTML = empty(
      "No pudimos cargar los registros",
      e.message,
    );
    $("#list-caption").textContent = "Conexión pendiente";
  } finally {
    b.disabled = false;
  }
}
$("#public-filters").addEventListener("input", render);
$("#public-filters").addEventListener("change", render);
$("#public-refresh").addEventListener("click", load);
$("#public-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-id]");
  if (b) detalle(rows.find((r) => r.cod_emergencia === b.dataset.id));
});
await load();
