import {
  $,
  esc,
  n,
  icon,
  pageHead,
  footer,
  table,
  badge,
  date,
  quantities,
  empty,
  cerrado,
} from "../ui.js";
import { api } from "../api.js";
import { mapa } from "../mapa.js";
export default async function render(ctx) {
  const [r, ems, sols] = await Promise.all([
    api("/resumen"),
    api("/emergencias/gestion"),
    api("/solicitudes"),
  ]);
  const { root } = ctx;
  const stat = (value, label, note, href, ic, lead = false) =>
    `<a class="stat ${lead ? "lead" : ""}" href="${href}"><div class="stat-label">${esc(label)}${icon(ic)}</div><div class="stat-value">${n(value)}</div><small>${esc(note)}</small></a>`;
  const active = ems.filter((e) => !cerrado(e.estado_atencion));
  root.innerHTML =
    pageHead(
      "Una respuesta mejor coordinada.",
      "El estado de las emergencias, la ayuda pendiente y los equipos disponibles.",
    ) +
    `<div class="stats-grid">${stat(r.emergencias_activas, "Emergencias activas", `${r.emergencias_total} registradas en total`, "#emergencias?estado=activas", "alert", true)}${stat(r.solicitudes_pendientes + r.solicitudes_en_atencion, "Solicitudes abiertas", `${r.solicitudes_pendientes} pendientes · ${r.solicitudes_en_atencion} en atención`, "#solicitudes", "file")}${stat(r.brigadas_disponibles, "Brigadas disponibles", `${r.brigadas_ocupadas} ocupadas · ${r.brigadas_total} registradas`, "#brigadas?disponibilidad=disponible", "users")}${stat(r.necesidades_pendientes, "Necesidades pendientes", "Combinaciones de emergencia y suministro", "#reportes", "box")}</div>
 <div class="grid-2"><section class="card"><header class="card-head"><div><h2>Situación en Arequipa</h2><p>Emergencias activas con coordenadas registradas</p></div><a href="#emergencias" class="btn small ghost">Ver todas ${icon("arrow")}</a></header><div class="map" data-map aria-label="Mapa de emergencias activas"></div><div class="card-foot">${n(active.filter((e) => e.latitud == null).length)} activas sin coordenadas · No se asignan marcadores por el nombre del distrito.</div></section><section class="card"><header class="card-head"><div><h2>Seguimiento de la atención</h2><p>Estados de solicitudes y últimas entregas</p></div>${icon("clock")}</header><div class="card-body"><a class="metric-pair" href="#solicitudes?estado=pendiente"><span>Pendientes</span><strong>${n(r.solicitudes_pendientes)}</strong></a><a class="metric-pair" href="#solicitudes?estado=en%20atenci%C3%B3n"><span>En atención</span><strong>${n(r.solicitudes_en_atencion)}</strong></a><a class="metric-pair" href="#solicitudes?estado=atendida"><span>Atendidas</span><strong>${n(r.solicitudes_atendidas)}</strong></a><h3 style="margin:25px 0 18px">Últimas entregas</h3><div class="timeline">${
   r.ultimas_entregas
     .slice(0, 3)
     .map(
       (e) =>
         `<a class="timeline-item" href="#solicitudes?codigo=${encodeURIComponent(e.cod_solicitud)}"><strong>${esc(e.cod_solicitud)} · ${esc(e.almacen)}</strong><small>${quantities(e.detalles, "cantidad_entregada")}</small><small>${date(e.fecha_hora)}</small></a>`,
     )
     .join("") || '<p class="small muted">Aún no hay entregas registradas.</p>'
 }</div></div></section></div>
 <section class="card"><header class="card-head"><div><h2>Emergencias activas</h2><p>Una emergencia puede tener ninguna, una o varias solicitudes.</p></div><a href="#emergencias" class="btn small ghost">Gestionar ${icon("arrow")}</a></header><div class="card-body">${
   active.length
     ? `<div class="em-cards">${active
         .slice(0, 6)
         .map(
           (e) =>
             `<a class="em-card" href="#emergencias?codigo=${encodeURIComponent(e.cod_emergencia)}"><span class="mono">${esc(e.cod_emergencia)}</span><h3>${esc(e.tipo_desastre)}</h3><p>${esc(e.ubicacion)}</p><div class="actions">${badge(e.estado_atencion)}<small class="muted">${n(e.total_solicitudes)} solicitudes</small></div></a>`,
         )
         .join("")}</div>`
     : empty(
         "No hay emergencias activas",
         "Los casos cerrados siguen disponibles en Emergencias.",
       )
 }</div></section>
 <section class="card"><header class="card-head"><div><h2>Solicitudes recientes</h2><p>Los cinco últimos registros</p></div><a href="#solicitudes" class="btn small ghost">Ver solicitudes ${icon("arrow")}</a></header>${
   sols.length
     ? table(
         ["Solicitud", "Emergencia", "Necesidad", "Prioridad", "Estado", ""],
         sols
           .slice(0, 5)
           .map(
             (s) =>
               `<tr><td><strong>${esc(s.cod_solicitud)}</strong><span class="sub">${date(s.fecha_hora_registro)}</span></td><td><strong>${esc(s.tipo_desastre)}</strong><span class="sub">${esc(s.ubicacion)}</span></td><td>${esc(s.descripcion_necesidad)}</td><td>${badge(s.prioridad)}</td><td>${badge(s.estado_atencion)}</td><td><a href="#solicitudes?codigo=${encodeURIComponent(s.cod_solicitud)}" class="btn small ghost">Detalle</a></td></tr>`,
           )
           .join(""),
       )
     : empty(
         "Sin solicitudes",
         "Registra una solicitud para iniciar la atención.",
       )
 }</section><div class="notice">Los indicadores cuentan registros diferentes. Las cantidades se consultan por suministro y unidad; no se suman botellas, frazadas y carpas en un único total.</div>` +
    footer();
  const map = mapa($("[data-map]", root), { points: active });
  ctx.cleanup(() => map.destroy());
}
