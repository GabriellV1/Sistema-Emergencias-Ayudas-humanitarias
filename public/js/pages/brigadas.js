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
} from "../ui.js";
import { api } from "../api.js";
import { assignForm } from "../forms.js";
import { catalogForm } from "./catalogos.js";
import { finishAssignment } from "./solicitudes.js";
export default async function render(ctx) {
  const [brigadas, asignaciones, miembros] = await Promise.all([
      api("/brigadas"),
      api("/brigadas/asignaciones"),
      api("/brigadas/integrantes"),
    ]),
    { root } = ctx,
    tab =
      ctx.params.get("vista") === "asignaciones" ? "asignaciones" : "brigadas";
  root.innerHTML =
    pageHead(
      "Brigadas y asignaciones",
      "Coordina equipos disponibles y registra el inicio y el fin de cada intervención.",
      ctx.admin
        ? newButton(tab === "brigadas" ? "Crear brigada" : "Asignar brigada")
        : "",
    ) +
    `<nav class="tabs"><a class="tab ${tab === "brigadas" ? "active" : ""}" href="#brigadas">Brigadas</a><a class="tab ${tab === "asignaciones" ? "active" : ""}" href="#brigadas?vista=asignaciones">Asignaciones</a>${ctx.admin ? '<a class="tab" href="#personal?vista=membresias">Administrar integrantes ↗</a>' : ""}</nav><section class="card"><div class="filters">${search(tab === "brigadas" ? "Buscar brigada o especialidad…" : "Buscar asignación, brigada o solicitud…")}<select data-filter-state aria-label="Disponibilidad o estado">${
      tab === "brigadas"
        ? options(
            [
              "disponible",
              "ocupada",
              "sin integrantes",
              "mantenimiento",
              "inactiva",
            ].map((v) => ({ v })),
            "v",
            "v",
            ctx.params.get("disponibilidad") || "",
            "Todas las brigadas",
          )
        : options(
            ["abierta", "finalizada"].map((v) => ({ v })),
            "v",
            "v",
            "",
            "Todas las asignaciones",
          )
    }</select></div><div data-table></div><div class="card-foot">${tab === "brigadas" ? "Disponible = operativa + integrantes vigentes + sin asignación abierta." : "Hasta 500 asignaciones recientes. Finalizar una asignación libera al equipo; la solicitud se cierra por separado."}</div></section>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      s = $("[data-filter-state]", root).value;
    let data = (tab === "brigadas" ? brigadas : asignaciones).filter((r) =>
      hasText(
        r,
        q,
        tab === "brigadas"
          ? ["cod_brigada", "nombre", "especialidad"]
          : ["cod_asignacion", "cod_solicitud", "brigada", "ubicacion"],
      ),
    );
    if (s)
      data = data.filter((r) =>
        tab === "brigadas"
          ? s === "disponible"
            ? r.disponible
            : s === "ocupada"
              ? r.tiene_asignacion_abierta
              : s === "sin integrantes"
                ? Number(r.integrantes_activos) === 0
                : r.estado_operativo === s
          : s === "abierta"
            ? !r.fecha_hora_finalizacion
            : Boolean(r.fecha_hora_finalizacion),
      );
    $("[data-table]", root).innerHTML = data.length
      ? (tab === "brigadas"
          ? table(
              [
                "Brigada",
                "Especialidad",
                "Estado",
                "Integrantes",
                "Disponibilidad",
                "Acciones",
              ],
              data
                .map(
                  (b) =>
                    `<tr><td><strong>${esc(b.nombre)}</strong><span class="sub mono">${esc(b.cod_brigada)}</span></td><td>${esc(b.especialidad)}</td><td>${badge(b.estado_operativo)}</td><td>${n(b.integrantes_activos)} vigentes</td><td>${b.disponible ? badge("disponible") : b.tiene_asignacion_abierta ? '<span class="pill amber">Ocupada</span>' : '<span class="pill">No disponible</span>'}</td><td class="actions-cell">${rowButton("view", b.cod_brigada, "Detalle")}${ctx.admin ? rowButton("edit", b.cod_brigada, "Editar") : ""}${ctx.admin && b.disponible ? rowButton("assign", b.cod_brigada, "Asignar", "primary") : ""}</td></tr>`,
                )
                .join(""),
            )
          : table(
              [
                "Asignación",
                "Brigada",
                "Solicitud",
                "Estado",
                "Finalización",
                "Acciones",
              ],
              data
                .map(
                  (a) =>
                    `<tr><td><strong>${esc(a.cod_asignacion)}</strong><span class="sub">${date(a.fecha_hora_asignacion)}</span></td><td>${esc(a.brigada)}</td><td><a class="link" href="#solicitudes?codigo=${encodeURIComponent(a.cod_solicitud)}">${esc(a.cod_solicitud)}</a><span class="sub">${esc(a.ubicacion)}</span></td><td>${badge(a.estado_atencion)}</td><td>${date(a.fecha_hora_finalizacion)}</td><td>${ctx.admin && !a.fecha_hora_finalizacion ? rowButton("finish", a.cod_asignacion, "Finalizar", "", "check") : ""}</td></tr>`,
                )
                .join(""),
            )) + `<div class="table-count">${data.length} registros</div>`
      : empty(
          "No hay coincidencias",
          "Cambia la búsqueda o el filtro de disponibilidad.",
        );
  }
  filter();
  $("[data-search]", root).addEventListener("input", filter);
  $("[data-filter-state]", root).addEventListener("change", filter);
  if (ctx.admin)
    $("[data-new]", root).onclick = async () => {
      const r =
        tab === "brigadas" ? await catalogForm("brigadas") : await assignForm();
      if (r) ctx.refresh();
    };
  bindRows(root, {
    async assign(code) {
      if (await assignForm(undefined, code)) ctx.refresh();
    },
    async edit(code) {
      if (
        await catalogForm(
          "brigadas",
          brigadas.find((b) => b.cod_brigada === code),
        )
      )
        ctx.refresh();
    },
    async finish(code) {
      if (await finishAssignment(code)) ctx.refresh();
    },
    view(code) {
      const b = brigadas.find((b) => b.cod_brigada === code),
        members = miembros.filter((m) => m.cod_brigada === code),
        hist = asignaciones.filter((a) => a.cod_brigada === code);
      modal({
        title: b.nombre,
        subtitle: code,
        size: "wide",
        body:
          keyValues([
            ["Especialidad", esc(b.especialidad)],
            ["Estado operativo", badge(b.estado_operativo)],
            ["Integrantes vigentes", n(b.integrantes_activos)],
            [
              "Disponibilidad",
              b.disponible
                ? "Disponible"
                : b.tiene_asignacion_abierta
                  ? "Ocupada"
                  : "No disponible",
            ],
          ]) +
          `<h3 style="margin:22px 0 12px">Integrantes e historial de membresías</h3>${members.length ? table(["Integrante", "Especialidad", "Ingreso / salida", "Estado"], members.map((m) => `<tr><td>${esc(m.nombre_completo)}</td><td>${esc(m.especialidad)}</td><td>${date(m.fecha_ingreso, true)}<span class="sub">${m.fecha_salida ? "Salida: " + date(m.fecha_salida, true) : "Sin fecha de salida"}</span></td><td>${m.vigente ? badge("operativa") : '<span class="pill">No vigente</span>'}</td></tr>`).join("")) : empty("Sin integrantes", "Un administrador puede incorporar personal desde Membresías.")}<h3 style="margin:22px 0 12px">Asignaciones recientes</h3>${hist.length ? table(["Asignación", "Solicitud", "Inicio", "Estado"], hist.map((a) => `<tr><td>${esc(a.cod_asignacion)}</td><td>${esc(a.cod_solicitud)}</td><td>${date(a.fecha_hora_asignacion)}</td><td>${badge(a.estado_atencion)}</td></tr>`).join("")) : empty("Sin asignaciones", "Las intervenciones aparecerán aquí.")}`,
      });
    },
  });
}
