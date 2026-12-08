import {
  $,
  esc,
  n,
  options,
  pageHead,
  footer,
  table,
  empty,
  exportJSON,
  icon,
  toast,
} from "../ui.js";
import { api } from "../api.js";
export default async function render(ctx) {
  const ems = await api("/emergencias/gestion"),
    { root } = ctx;
  let data = [],
    version = 0,
    supplies = [];
  const initial = await api("/reportes/necesidades");
  supplies = [
    ...new Map(
      initial.map((r) => [
        r.cod_suministro,
        { codigo: r.cod_suministro, nombre: r.suministro },
      ]),
    ).values(),
  ];
  root.innerHTML =
    pageHead(
      "Necesidades pendientes",
      "Cantidades solicitadas, entregadas y pendientes por emergencia y suministro.",
    ) +
    `<section class="card"><header class="card-head"><div><h2>Reporte de necesidades</h2><p>Solo solicitudes abiertas con suministros pendientes</p></div><div class="actions"><a class="btn primary small" data-csv download>${icon("download")}CSV</a><button class="btn small" data-json>${icon("download")}JSON</button><button class="btn small ghost" data-print aria-label="Imprimir reporte">Imprimir</button></div></header><div class="filters"><select data-emergency aria-label="Emergencia">${options(ems, "cod_emergencia", (e) => `${e.cod_emergencia} · ${e.tipo_desastre}`, ctx.params.get("emergencia") || "", "Todas las emergencias")}</select><select data-supply aria-label="Suministro">${options(supplies, "codigo", "nombre", "", "Todos los suministros")}</select><span class="spacer"></span><span class="small muted" data-count></span></div><div data-table></div><div class="card-foot">Cada fila representa una combinación de emergencia y suministro. No se mezclan unidades ni se incluyen solicitudes atendidas o canceladas.</div></section><div class="notice">Los archivos descargados respetan los filtros seleccionados. Usa el detalle de cada emergencia para consultar las solicitudes que originan estas necesidades.</div>` +
    footer();
  async function filter() {
    const q = new URLSearchParams(),
      em = $("[data-emergency]", root).value,
      s = $("[data-supply]", root).value;
    if (em) q.set("emergencia", em);
    if (s) q.set("suministro", s);
    $("[data-csv]", root).href =
      "/api/reportes/necesidades?" + q + "&formato=csv";
    const v = ++version;
    try {
      const result = await api("/reportes/necesidades?" + q);
      if (v !== version) return;
      data = result;
      $("[data-count]", root).textContent =
        data.length + " combinaciones pendientes";
      $("[data-table]", root).innerHTML = data.length
        ? table(
            [
              "Emergencia",
              "Ubicación",
              "Suministro / unidad",
              "#Solicitudes",
              "#Solicitado",
              "#Entregado",
              "#Pendiente",
              "",
            ],
            data
              .map(
                (r) =>
                  `<tr><td><a class="link" href="#emergencias?codigo=${encodeURIComponent(r.cod_emergencia)}"><strong>${esc(r.cod_emergencia)}</strong></a><span class="sub">${esc(r.tipo_desastre)}</span></td><td>${esc(r.ubicacion)}</td><td><strong>${esc(r.suministro)}</strong><span class="sub">${esc(r.unidad_medida)}</span></td><td class="numeric">${n(r.total_solicitudes)}</td><td class="numeric">${n(r.cantidad_solicitada)}</td><td class="numeric">${n(r.cantidad_entregada)}</td><td class="numeric"><strong>${n(r.cantidad_pendiente)}</strong></td><td><a class="btn small ghost" href="#solicitudes?emergencia=${encodeURIComponent(r.cod_emergencia)}">Solicitudes</a></td></tr>`,
              )
              .join(""),
          )
        : empty(
            "Sin necesidades pendientes",
            "No hay cantidades pendientes para estos filtros.",
          );
    } catch (e) {
      toast(e.message, true);
    }
  }
  $("[data-emergency]", root).addEventListener("change", filter);
  $("[data-supply]", root).addEventListener("change", filter);
  $("[data-json]", root).onclick = () =>
    exportJSON("reporte_necesidades.json", data);
  $("[data-print]", root).onclick = () => window.print();
  await filter();
}
