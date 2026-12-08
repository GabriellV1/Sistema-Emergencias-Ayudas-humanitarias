import {
  $,
  esc,
  n,
  search,
  options,
  badge,
  date,
  pageHead,
  newButton,
  footer,
  table,
  rowButton,
  empty,
  modal,
  keyValues,
  bindRows,
  hasText,
  confirm,
  cerrado,
  toast,
} from "../ui.js";
import { api, del, pathCode } from "../api.js";
import { emergencyForm, requestForm, closeCase } from "../forms.js";
import { mapa } from "../mapa.js";
export async function emergencyDetail(code, ctx) {
  const e = await api("/emergencias/" + pathCode(code));
  let map;
  const d = modal({
    title: e.tipo_desastre,
    subtitle: e.cod_emergencia,
    size: "wide",
    body: `${keyValues([
      ["Ubicación", esc(e.ubicacion)],
      ["Distrito", esc(e.distrito || "No registrado")],
      ["Fecha y hora", date(e.fecha_hora_ocurrencia)],
      ["Estado", badge(e.estado_atencion)],
    ])}<p class="responsive-detail">${esc(e.descripcion)}</p>${e.motivo_cierre ? `<div class="notice section-gap"><strong>Cierre · ${date(e.fecha_hora_cierre)}</strong><p>${esc(e.motivo_cierre)}</p></div>` : ""}<div class="detail-actions section-gap">${ctx.admin && !cerrado(e.estado_atencion) ? rowButton("edit", code, "Editar datos", "", "edit") + rowButton("close", code, "Cerrar emergencia", "", "check") + rowButton("request", code, "Crear solicitud", "primary", "plus") : ""}${ctx.admin && e.estado_atencion === "registrada" && Number(e.total_solicitudes) === 0 ? rowButton("delete", code, "Eliminar registro", "danger", "trash") : ""}</div>${e.latitud != null ? '<div class="map map-picker" data-map></div>' : '<div class="notice">Sin coordenadas guardadas. Edita la emergencia para ubicarla en el mapa.</div>'}<h3 style="margin:22px 0 12px">Solicitudes relacionadas (${n(e.total_solicitudes)})</h3>${e.solicitudes.length ? table(["Solicitud", "Necesidad", "Estado", ""], e.solicitudes.map((s) => `<tr><td><strong>${esc(s.cod_solicitud)}</strong><span class="sub">${date(s.fecha_hora_registro)}</span></td><td>${esc(s.descripcion_necesidad)}</td><td>${badge(s.estado_atencion)}</td><td><a class="btn small" href="#solicitudes?codigo=${encodeURIComponent(s.cod_solicitud)}" data-leave>Ver solicitud</a></td></tr>`).join("")) : empty("Sin solicitudes asociadas", "Puedes crear una solicitud para registrar la ayuda que necesita esta emergencia.")}`,
    onMount(el) {
      if (e.latitud != null) map = mapa($("[data-map]", el), { points: [e] });
      bindRows(el, {
        async edit() {
          if (await emergencyForm(e)) {
            d.close();
            await ctx.refresh();
          }
        },
        async close() {
          if (await closeCase("emergencias", code)) {
            d.close();
            await ctx.refresh();
          }
        },
        async request() {
          if (await requestForm({ cod_emergencia: code })) {
            d.close();
            await ctx.refresh();
          }
        },
        async delete() {
          if (await removeEmergency(e)) {
            d.close();
            await ctx.refresh();
          }
        },
      });
      el.addEventListener("click", (event) => {
        if (event.target.closest("[data-leave]")) d.close();
      });
    },
    onClose() {
      map?.destroy();
    },
  });
  return d.result;
}
async function removeEmergency(e) {
  return confirm({
    title: "¿Eliminar esta emergencia?",
    description: `Se eliminará ${e.cod_emergencia} · ${e.tipo_desastre} en ${e.ubicacion}. Esta acción solo está disponible para registros en estado registrada y sin solicitudes.`,
    submit: "Eliminar emergencia",
    danger: true,
    async onConfirm() {
      await del("/emergencias/" + pathCode(e.cod_emergencia));
      toast("Emergencia eliminada.");
      return true;
    },
  });
}
export default async function render(ctx) {
  const rows = await api("/emergencias/gestion"),
    { root } = ctx;
  let map;
  root.innerHTML =
    pageHead(
      "Emergencias",
      "Registra el suceso, relaciona sus solicitudes y sigue su atención.",
      ctx.admin ? newButton("Registrar emergencia") : "",
    ) +
    `<div class="card"><div class="filters">${search("Buscar código, tipo, distrito o ubicación…")}<select data-state data-filter aria-label="Filtrar estado">${options(
      ["activas", "registrada", "en atención", "atendida", "cancelada"].map(
        (s) => ({ s }),
      ),
      "s",
      (r) => (r.s === "activas" ? "Solo activas" : r.s),
      ctx.params.get("estado") || "",
      "Todos los estados",
    )}</select><button class="btn small" data-toggle-map>Ver mapa</button></div><div class="map" data-map hidden></div><div data-table></div></div>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      s = $("[data-state]", root).value;
    const data = rows.filter(
      (e) =>
        hasText(e, q, [
          "cod_emergencia",
          "tipo_desastre",
          "ubicacion",
          "distrito",
        ]) &&
        (!s ||
          (s === "activas"
            ? !cerrado(e.estado_atencion)
            : e.estado_atencion === s)),
    );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          [
            "Emergencia",
            "Ubicación",
            "Fecha",
            "Estado",
            "Solicitudes",
            "Acciones",
          ],
          data
            .map(
              (e) =>
                `<tr><td><strong>${esc(e.tipo_desastre)}</strong><span class="sub mono">${esc(e.cod_emergencia)}</span></td><td>${esc(e.ubicacion)}<span class="sub">${e.latitud == null ? "Sin coordenadas" : e.ubicacion_aproximada ? "Ubicación aproximada" : "Coordenadas registradas"}</span></td><td>${date(e.fecha_hora_ocurrencia)}</td><td>${badge(e.estado_atencion)}</td><td><strong>${n(e.total_solicitudes)}</strong><span class="sub">${n(e.solicitudes_abiertas)} abiertas</span></td><td class="actions-cell">${rowButton("view", e.cod_emergencia, "Ver detalle")}${ctx.admin && !cerrado(e.estado_atencion) ? rowButton("edit", e.cod_emergencia, "Editar") + rowButton("close", e.cod_emergencia, "Cerrar") : ""}${ctx.admin && e.estado_atencion === "registrada" && !Number(e.total_solicitudes) ? rowButton("delete", e.cod_emergencia, "Eliminar", "danger") : ""}</td></tr>`,
            )
            .join(""),
        ) +
        `<div class="table-count">${data.length} de ${rows.length} emergencias · Cada emergencia puede tener varias solicitudes.</div>`
      : empty(
          "Sin coincidencias",
          "Prueba con otro estado o una búsqueda diferente.",
        );
    map?.update(data);
  }
  $("[data-search]", root).addEventListener("input", filter);
  $("[data-state]", root).addEventListener("change", filter);
  filter();
  $("[data-toggle-map]", root).onclick = () => {
    const el = $("[data-map]", root);
    el.hidden = !el.hidden;
    if (!el.hidden) {
      map?.destroy();
      map = mapa(el, { points: rows });
      filter();
    } else {
      map?.destroy();
      map = null;
    }
  };
  if (ctx.admin)
    $("[data-new]", root).onclick = async () => {
      if (await emergencyForm()) ctx.refresh();
    };
  bindRows(root, {
    view: (code) => emergencyDetail(code, ctx),
    async edit(code) {
      if (await emergencyForm(rows.find((e) => e.cod_emergencia === code)))
        ctx.refresh();
    },
    async close(code) {
      if (await closeCase("emergencias", code)) ctx.refresh();
    },
    async delete(code) {
      if (await removeEmergency(rows.find((e) => e.cod_emergencia === code)))
        ctx.refresh();
    },
  });
  ctx.cleanup(() => map?.destroy());
  if (ctx.params.get("codigo"))
    await emergencyDetail(ctx.params.get("codigo"), ctx);
}
