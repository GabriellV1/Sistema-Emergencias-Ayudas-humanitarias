import {
  $,
  $$,
  esc,
  n,
  search,
  options,
  id,
  modal,
  toast,
  pageHead,
  newButton,
  footer,
  table,
  rowButton,
  bindRows,
  hasText,
  empty,
  date,
  keyValues,
  quantities,
  icon,
  cerrado,
} from "../ui.js";
import { api, post, pathCode } from "../api.js";
export async function deliveryForm(preselected) {
  const [solicitudes, almacenes, stock] = await Promise.all([
    api("/solicitudes"),
    api("/inventario/almacenes"),
    api("/inventario/stock"),
  ]);
  let pendientes = [],
    version = 0;
  const d = modal({
    title: "Registrar entrega de ayuda",
    subtitle:
      "Comprueba la necesidad pendiente y el stock del almacén antes de confirmar.",
    size: "wide",
    submit: "Confirmar entrega",
    body: `<div class="step-track"><span><b>1</b>Solicitud</span>${icon("chevron")}<span><b>2</b>Almacén</span>${icon("chevron")}<span><b>3</b>Cantidades y receptor</span></div><div class="form-grid"><label class="field">Código de entrega<input name="cod_entrega" maxlength="20" required value="${id("EN")}"></label><label class="field">Solicitud<select name="cod_solicitud" required>${options(
      solicitudes.filter((s) => !cerrado(s.estado_atencion)),
      "cod_solicitud",
      (s) => `${s.cod_solicitud} · ${s.tipo_desastre} · ${s.ubicacion}`,
      preselected,
    )}</select></label><label class="field">Almacén de salida<select name="cod_almacen" required>${options(almacenes, "cod_almacen", "nombre")}</select></label><label class="field">Nombre del receptor<input name="nombre_receptor" required maxlength="150" placeholder="Persona que recibe los suministros" autocomplete="off"></label></div><section class="form-section"><h3>Cantidades a entregar</h3><p class="small muted" style="margin:7px 0 13px">Escribe solo las cantidades que entregarás ahora. Deja el resto en cero.</p><div data-quantities>${empty("Selecciona una solicitud", "Aquí verás cada suministro y su cantidad pendiente.")}</div></section><div class="notice section-gap">La entrega y el descuento de stock se guardan juntos. Si un suministro no tiene stock suficiente, no se guardará ninguna parte de la entrega. Atender por completo una solicitud requiere su cierre posterior.</div>`,
    onMount(el, form) {
      function render() {
        const almacen = form.elements.cod_almacen.value;
        const cont = $("[data-quantities]", el);
        cont.innerHTML = pendientes.length
          ? table(
              [
                "Suministro",
                "#Pendiente",
                "#Stock en almacén",
                "#Entregar ahora",
              ],
              pendientes
                .map((p) => {
                  const disponible = Number(
                      stock.find(
                        (s) =>
                          s.cod_almacen === almacen &&
                          s.cod_suministro === p.cod_suministro,
                      )?.cantidad_disponible || 0,
                    ),
                    pending = Number(p.cantidad_pendiente),
                    max = Math.min(disponible, pending);
                  return `<tr><td><strong>${esc(p.suministro)}</strong><span class="sub">${esc(p.unidad_medida)}</span></td><td class="numeric">${n(pending)}</td><td class="numeric">${almacen ? n(disponible) : "Selecciona almacén"}</td><td class="numeric"><label><span class="sr-only">Entregar ${esc(p.suministro)}</span><input class="delivery-input" type="number" data-quantity data-id="${esc(p.cod_suministro)}" min="0" max="${max}" step="0.001" value="0" ${!almacen || max <= 0 ? "disabled" : ""}></label><span class="unit-label">${esc(p.unidad_medida)}</span></td></tr>`;
                })
                .join(""),
            )
          : empty(
              "No hay suministros pendientes",
              "Esta solicitud no requiere suministros o ya recibió todas las cantidades.",
            );
      }
      async function select() {
        const code = form.elements.cod_solicitud.value,
          v = ++version;
        pendientes = [];
        $("[data-quantities]", el).innerHTML =
          '<div class="loading"><span class="spinner"></span>Consultando pendientes…</div>';
        if (!code) {
          $("[data-quantities]", el).innerHTML = empty(
            "Selecciona una solicitud",
          );
          return;
        }
        try {
          const data = await api("/entregas/pendientes/" + pathCode(code));
          if (v !== version) return;
          pendientes = data.filter((p) => Number(p.cantidad_pendiente) > 0);
          render();
        } catch (e) {
          if (v === version)
            $("[data-quantities]", el).innerHTML =
              `<div class="error-box">${esc(e.message)}</div>`;
        }
      }
      form.elements.cod_solicitud.addEventListener("change", select);
      form.elements.cod_almacen.addEventListener("change", render);
      if (preselected) select();
    },
    async onSubmit(v, form) {
      const detalles = $$("[data-quantity]", form)
        .filter((i) => Number(i.value) > 0)
        .map((i) => ({
          cod_suministro: i.dataset.id,
          cantidad_entregada: Number(i.value),
        }));
      if (!detalles.length)
        throw new Error(
          "Indica una cantidad mayor que cero para al menos un suministro con stock.",
        );
      const r = await post("/entregas", { ...v, detalles });
      toast(r.mensaje);
      return r;
    },
  });
  return d.result;
}
export default async function render(ctx) {
  const rows = await api("/entregas"),
    { root } = ctx;
  root.innerHTML =
    pageHead(
      "Entregas de ayuda",
      "Consulta la distribución de suministros y registra cada salida del almacén.",
      newButton("Registrar entrega"),
    ) +
    `<section class="card"><div class="filters">${search("Buscar entrega, solicitud, almacén o receptor…")}</div><div data-table></div><div class="card-foot">Hasta 500 entregas recientes. Las entregas conservan su historial y no se eliminan desde el sistema.</div></section>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      data = rows.filter((r) =>
        hasText(r, q, [
          "cod_entrega",
          "cod_solicitud",
          "almacen",
          "nombre_receptor",
        ]),
      );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          ["Entrega", "Solicitud", "Almacén", "Suministros", "Receptor", ""],
          data
            .map(
              (e) =>
                `<tr><td><strong>${esc(e.cod_entrega)}</strong><span class="sub">${date(e.fecha_hora)}</span></td><td><a class="link" href="#solicitudes?codigo=${encodeURIComponent(e.cod_solicitud)}">${esc(e.cod_solicitud)}</a></td><td>${esc(e.almacen)}</td><td>${quantities(e.detalles, "cantidad_entregada")}</td><td>${esc(e.nombre_receptor)}</td><td>${rowButton("view", e.cod_entrega, "Detalle")}</td></tr>`,
            )
            .join(""),
        ) + `<div class="table-count">${data.length} entregas</div>`
      : empty(
          "Sin entregas para mostrar",
          "Registra una entrega o cambia la búsqueda.",
        );
  }
  filter();
  $("[data-search]", root).addEventListener("input", filter);
  $("[data-new]", root).onclick = async () => {
    if (await deliveryForm()) ctx.refresh();
  };
  bindRows(root, {
    view(code) {
      const e = rows.find((e) => e.cod_entrega === code);
      modal({
        title: "Comprobante de entrega",
        subtitle: code,
        body:
          keyValues([
            ["Solicitud", esc(e.cod_solicitud)],
            ["Fecha", date(e.fecha_hora)],
            ["Almacén", esc(e.almacen)],
            ["Receptor", esc(e.nombre_receptor)],
          ]) +
          table(
            ["Suministro", "Unidad", "#Cantidad"],
            e.detalles
              .map(
                (p) =>
                  `<tr><td>${esc(p.nombre)}</td><td>${esc(p.unidad_medida)}</td><td class="numeric">${n(p.cantidad_entregada)}</td></tr>`,
              )
              .join(""),
          ),
        size: "narrow",
      });
    },
  });
  if (ctx.params.get("solicitud"))
    if (await deliveryForm(ctx.params.get("solicitud"))) ctx.go("entregas");
}
