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
  quantities,
  bindRows,
  hasText,
  confirm,
  cerrado,
  toast,
} from "../ui.js";
import { api, del, patch, pathCode } from "../api.js";
import { requestForm, closeCase, assignForm } from "../forms.js";
export async function finishAssignment(code) {
  return confirm({
    title: "Finalizar asignación",
    description: `Confirma que el trabajo de la asignación ${code} terminó. Se registrará la fecha de finalización y la brigada quedará disponible si sigue operativa y tiene integrantes vigentes. La solicitud permanecerá abierta hasta su cierre.`,
    submit: "Finalizar asignación",
    async onConfirm() {
      const r = await patch(
        "/brigadas/asignaciones/" + pathCode(code) + "/finalizar",
      );
      toast(r.mensaje);
      return true;
    },
  });
}
async function removeRequest(s) {
  return confirm({
    title: "¿Eliminar esta solicitud?",
    description: `Se eliminará ${s.cod_solicitud} y sus suministros solicitados. Solo se permite si está pendiente y no tiene entregas ni asignaciones, incluso finalizadas. Para conservar un caso que no continuará, usa Cancelar.`,
    submit: "Eliminar solicitud",
    danger: true,
    async onConfirm() {
      const r = await del("/solicitudes/" + pathCode(s.cod_solicitud));
      toast(r.mensaje);
      return true;
    },
  });
}
export async function requestDetail(code, ctx) {
  const s = await api("/solicitudes/" + pathCode(code));
  const editable = s.estado_atencion === "pendiente" && !s.tiene_movimientos,
    open = !cerrado(s.estado_atencion);
  const d = modal({
    title: "Detalle de la solicitud",
    subtitle: code,
    size: "wide",
    body: `${keyValues([
      [
        "Emergencia",
        `<a class="link" data-leave href="#emergencias?codigo=${encodeURIComponent(s.cod_emergencia)}">${esc(s.tipo_desastre)} · ${esc(s.cod_emergencia)}</a>`,
      ],
      ["Ubicación", esc(s.ubicacion)],
      ["Registro", date(s.fecha_hora_registro)],
      ["Seguimiento", badge(s.estado_atencion) + " " + badge(s.prioridad)],
    ])}<p class="responsive-detail">${esc(s.descripcion_necesidad)}</p>${s.motivo_cierre ? `<div class="notice section-gap"><strong>Cierre · ${date(s.fecha_hora_cierre)}</strong><p>${esc(s.motivo_cierre)}</p></div>` : ""}
 <div class="detail-actions section-gap">${ctx.admin && editable ? rowButton("edit", code, "Editar", "", "edit") + rowButton("delete", code, "Eliminar", "danger", "trash") : ""}${ctx.admin && open ? `<a class="btn small primary" data-leave href="#entregas?solicitud=${encodeURIComponent(code)}">Registrar entrega</a>` + rowButton("assign", code, "Asignar brigada", "", "users") + rowButton("close", code, "Cerrar / cancelar", "", "check") : ""}${ctx.admin ? `<a class="btn small" data-leave href="#expedientes?codigo=${encodeURIComponent(code)}">Ver expediente</a>` : ""}</div>
 <h3 style="margin:18px 0 12px">Ayuda solicitada y entregada</h3>${
   s.detalles.length
     ? table(
         ["Suministro", "#Solicitado", "#Entregado", "#Pendiente", "Avance"],
         s.detalles
           .map((p) => {
             const avance = Math.min(
               100,
               (Number(p.cantidad_entregada) / Number(p.cantidad_solicitada)) *
                 100,
             );
             return `<tr><td><strong>${esc(p.nombre)}</strong><span class="sub">${esc(p.unidad_medida)}</span></td><td class="numeric">${n(p.cantidad_solicitada)}</td><td class="numeric">${n(p.cantidad_entregada)}</td><td class="numeric"><strong>${n(Number(p.cantidad_solicitada) - Number(p.cantidad_entregada))}</strong></td><td><div class="progress"><span style="width:${avance}%"></span></div><small class="muted">${n(avance)} %</small></td></tr>`;
           })
           .join(""),
       )
     : '<div class="notice">Esta solicitud requiere apoyo de brigada sin suministros. Su atención se acredita con una asignación finalizada.</div>'
 }
 <h3 style="margin:25px 0 12px">Asignaciones (${s.asignaciones.length})</h3>${s.asignaciones.length ? table(["Brigada", "Asignación", "Estado", ""], s.asignaciones.map((a) => `<tr><td><strong>${esc(a.brigada)}</strong><span class="sub">${esc(a.cod_asignacion)}</span></td><td>${date(a.fecha_hora_asignacion)}<span class="sub">${a.fecha_hora_finalizacion ? "Finalizó " + date(a.fecha_hora_finalizacion) : "Sin finalizar"}</span></td><td>${badge(a.estado_atencion)}</td><td>${ctx.admin && !a.fecha_hora_finalizacion ? rowButton("finish", a.cod_asignacion, "Finalizar", "", "check") : ""}</td></tr>`).join("")) : empty("Sin brigadas asignadas", "Las asignaciones aparecerán aquí.")}
 <h3 style="margin:25px 0 12px">Entregas (${s.entregas.length})</h3>${s.entregas.length ? table(["Entrega", "Almacén", "Suministros", ...(ctx.admin ? ["Receptor"] : [])], s.entregas.map((e) => `<tr><td><strong>${esc(e.cod_entrega)}</strong><span class="sub">${date(e.fecha_hora)}</span></td><td>${esc(e.almacen)}</td><td>${quantities(e.detalles, "cantidad_entregada")}</td>${ctx.admin ? `<td>${esc(e.nombre_receptor)}</td>` : ""}</tr>`).join("")) : empty("Sin entregas registradas", "Las cantidades se actualizarán al registrar una entrega.")}`,
    onMount(el) {
      const refresh = async () => {
        d.close();
        await ctx.refresh();
      };
      bindRows(el, {
        async edit() {
          if (await requestForm(s)) await refresh();
        },
        async delete() {
          if (await removeRequest(s)) await refresh();
        },
        async close() {
          if (await closeCase("solicitudes", code)) await refresh();
        },
        async assign() {
          if (await assignForm(code)) await refresh();
        },
        async finish(a) {
          if (await finishAssignment(a)) await refresh();
        },
      });
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-leave]")) d.close();
      });
    },
  });
  return d.result;
}
export default async function render(ctx) {
  const initialQuery = new URLSearchParams(
    [...ctx.params].filter(
      ([key, value]) =>
        ["emergencia", "estado", "q"].includes(key) && value.trim(),
    ),
  );
  let [rows, ems] = await Promise.all([
    api("/solicitudes?" + initialQuery),
    api("/emergencias/gestion"),
  ]);
  const { root } = ctx;
  root.innerHTML =
    pageHead(
      "Solicitudes de ayuda",
      "Gestiona las necesidades, los recursos asignados y el resultado de cada atención.",
      ctx.admin ? newButton("Nueva solicitud") : "",
    ) +
    `<section class="card"><div class="filters">${search("Buscar código, necesidad o ubicación…", ctx.params.get("q") || "")}<select data-state aria-label="Estado">${options(
      ["pendiente", "en atención", "atendida", "cancelada"].map((s) => ({ s })),
      "s",
      "s",
      ctx.params.get("estado") || "",
      "Todos los estados",
    )}</select><select data-emergency aria-label="Emergencia">${options(ems, "cod_emergencia", (e) => `${e.cod_emergencia} · ${e.tipo_desastre}`, ctx.params.get("emergencia") || "", "Todas las emergencias")}</select></div><div data-table></div><div class="card-foot">Edición y eliminación: solicitudes pendientes sin movimientos. El cierre conserva el historial. Se muestran hasta 500 registros recientes por consulta.</div></section>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      s = $("[data-state]", root).value,
      em = $("[data-emergency]", root).value;
    const data = rows.filter(
      (r) =>
        hasText(r, q, [
          "cod_solicitud",
          "descripcion_necesidad",
          "ubicacion",
          "tipo_desastre",
        ]) &&
        (!s || r.estado_atencion === s) &&
        (!em || r.cod_emergencia === em),
    );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          [
            "Solicitud",
            "Emergencia / ubicación",
            "Necesidad",
            "Prioridad",
            "Estado",
            "Acciones",
          ],
          data
            .map(
              (r) =>
                `<tr><td><strong>${esc(r.cod_solicitud)}</strong><span class="sub">${date(r.fecha_hora_registro)}</span></td><td><strong>${esc(r.tipo_desastre)}</strong><span class="sub">${esc(r.ubicacion)}</span></td><td>${esc(r.descripcion_necesidad)}<span class="sub">${quantities(r.detalles)}</span></td><td>${badge(r.prioridad)}</td><td>${badge(r.estado_atencion)}</td><td class="actions-cell">${rowButton("view", r.cod_solicitud, "Detalle")}${ctx.admin && r.estado_atencion === "pendiente" && !r.tiene_movimientos ? rowButton("edit", r.cod_solicitud, "Editar") + rowButton("delete", r.cod_solicitud, "Eliminar", "danger") : ""}${ctx.admin && !cerrado(r.estado_atencion) ? rowButton("close", r.cod_solicitud, "Cerrar") : ""}</td></tr>`,
            )
            .join(""),
        ) +
        `<div class="table-count">${data.length} solicitudes en esta lista</div>`
      : empty(
          "No hay solicitudes para estos filtros",
          "Puedes registrar una nueva solicitud o cambiar los filtros.",
        );
  }
  let timer,
    version = 0;
  async function loadFiltered() {
    const q = $("[data-search]", root).value.trim(),
      state = $("[data-state]", root).value,
      em = $("[data-emergency]", root).value,
      params = new URLSearchParams(),
      v = ++version;
    if (q) params.set("q", q);
    if (state) params.set("estado", state);
    if (em) params.set("emergencia", em);
    try {
      const result = await api("/solicitudes?" + params);
      if (v !== version || !ctx.active()) return;
      rows = result;
      history.replaceState(
        null,
        "",
        "#solicitudes" + (params.size ? "?" + params : ""),
      );
      filter();
    } catch (e) {
      if (v === version) toast(e.message, true);
    }
  }
  $("[data-search]", root).addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(loadFiltered, 240);
  });
  for (const selector of ["[data-state]", "[data-emergency]"])
    $(selector, root).addEventListener("change", loadFiltered);
  ctx.cleanup(() => {
    clearTimeout(timer);
    version++;
  });
  filter();
  if (ctx.admin)
    $("[data-new]", root).onclick = async () => {
      if (await requestForm()) ctx.refresh();
    };
  bindRows(root, {
    view: (code) => requestDetail(code, ctx),
    async edit(code) {
      if (await requestForm(rows.find((r) => r.cod_solicitud === code)))
        ctx.refresh();
    },
    async delete(code) {
      if (await removeRequest(rows.find((r) => r.cod_solicitud === code)))
        ctx.refresh();
    },
    async close(code) {
      if (await closeCase("solicitudes", code)) ctx.refresh();
    },
  });
  if (ctx.params.get("codigo"))
    await requestDetail(ctx.params.get("codigo"), ctx);
}
