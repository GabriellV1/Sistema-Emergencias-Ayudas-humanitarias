import {
  $,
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
} from "../ui.js";
import { api, post } from "../api.js";
export async function incomeForm() {
  const [almacenes, suministros] = await Promise.all([
    api("/inventario/almacenes"),
    api("/inventario/suministros"),
  ]);
  return modal({
    title: "Registrar ingreso de suministros",
    subtitle:
      "El ingreso y el aumento del stock se guardan en una sola operación.",
    submit: "Registrar ingreso",
    body: `<div class="form-grid"><label class="field">Código de ingreso<input name="cod_ingreso" required maxlength="20" value="${id("ING")}"></label><label class="field">Almacén de destino<select name="cod_almacen" required>${options(almacenes, "cod_almacen", "nombre")}</select></label><label class="field">Suministro<select name="cod_suministro" required>${options(suministros, "cod_suministro", (s) => `${s.nombre} · ${s.unidad_medida}`)}</select></label><label class="field">Cantidad ingresada<input name="cantidad_ingresada" type="number" min="0.001" max="999999999.999" step="0.001" required placeholder="0.000"><small>Hasta tres decimales, en la unidad del suministro.</small></label><label class="field span-2">Origen o donante<input name="origen" required maxlength="150" placeholder="Nombre de la institución o procedencia"></label><label class="field span-2">Referencia (opcional)<input name="referencia" maxlength="100" placeholder="Guía, acta o documento de referencia"></label><label class="field span-2">Observación (opcional)<textarea name="observacion" maxlength="500"></textarea></label></div>`,
    async onSubmit(v) {
      const r = await post("/inventario/ingresos", {
        ...v,
        cantidad_ingresada: Number(v.cantidad_ingresada),
      });
      const p = suministros.find((p) => p.cod_suministro === v.cod_suministro);
      toast(
        `Ingreso registrado. Stock resultante: ${n(r.stock_actual)} ${p.unidad_medida}.`,
      );
      return r;
    },
  }).result;
}
export default async function render(ctx) {
  const [stock, ingresos, almacenes, suministros] = await Promise.all([
    api("/inventario/stock"),
    api("/inventario/ingresos"),
    api("/inventario/almacenes"),
    api("/inventario/suministros"),
  ]);
  const { root } = ctx,
    tab = ctx.params.get("vista") === "ingresos" ? "ingresos" : "stock";
  root.innerHTML =
    pageHead(
      "Inventario y almacenes",
      "Consulta existencias por recurso y registra el ingreso de nueva ayuda.",
      newButton("Registrar ingreso"),
    ) +
    `<nav class="tabs"><a class="tab ${tab === "stock" ? "active" : ""}" href="#inventario">Stock disponible</a><a class="tab ${tab === "ingresos" ? "active" : ""}" href="#inventario?vista=ingresos">Historial de ingresos</a><a class="tab" href="#catalogos">Administrar catálogos ↗</a></nav><section class="card"><div class="filters">${search("Buscar almacén o suministro…")}<select data-warehouse aria-label="Almacén">${options(almacenes, "cod_almacen", "nombre", "", "Todos los almacenes")}</select><select data-supply aria-label="Suministro">${options(suministros, "cod_suministro", "nombre", "", "Todos los suministros")}</select></div><div data-table></div><div class="card-foot">Cada cantidad conserva su unidad. ${tab === "ingresos" ? "Se muestran hasta 500 ingresos recientes. Los movimientos no se eliminan." : "Un par almacén / suministro sin ingresos tiene stock cero y puede no aparecer en esta tabla."}</div></section>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      a = $("[data-warehouse]", root).value,
      s = $("[data-supply]", root).value,
      data = (tab === "stock" ? stock : ingresos).filter(
        (r) =>
          hasText(r, q, ["almacen", "suministro", "cod_ingreso", "origen"]) &&
          (!a || r.cod_almacen === a) &&
          (!s || r.cod_suministro === s),
      );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          tab === "stock"
            ? ["Almacén", "Suministro", "Unidad", "#Disponible"]
            : [
                "Ingreso / fecha",
                "Almacén",
                "Suministro",
                "#Cantidad",
                "Origen",
                "",
              ],
          data
            .map((r) =>
              tab === "stock"
                ? `<tr><td><strong>${esc(r.almacen)}</strong><span class="sub mono">${esc(r.cod_almacen)}</span></td><td><strong>${esc(r.suministro)}</strong><span class="sub mono">${esc(r.cod_suministro)}</span></td><td>${esc(r.unidad_medida)}</td><td class="numeric"><strong>${n(r.cantidad_disponible)}</strong></td></tr>`
                : `<tr><td><strong>${esc(r.cod_ingreso)}</strong><span class="sub">${date(r.fecha_hora_registro)}</span></td><td>${esc(r.almacen)}</td><td><strong>${esc(r.suministro)}</strong><span class="sub">${esc(r.unidad_medida)}</span></td><td class="numeric">${n(r.cantidad_ingresada)}</td><td>${esc(r.origen)}</td><td>${rowButton("view", r.cod_ingreso, "Detalle")}</td></tr>`,
            )
            .join(""),
        ) +
        `<div class="table-count">${data.length} registros · Las unidades no se suman entre productos.</div>`
      : empty(
          "No hay registros para estos filtros",
          tab === "stock"
            ? "Registra un ingreso para incorporar existencias."
            : "Los ingresos registrados aparecerán aquí.",
        );
  }
  for (const sel of ["[data-search]", "[data-warehouse]", "[data-supply]"])
    $(sel, root).addEventListener(
      sel === "[data-search]" ? "input" : "change",
      filter,
    );
  filter();
  $("[data-new]", root).onclick = async () => {
    if (await incomeForm()) ctx.refresh();
  };
  bindRows(root, {
    view(code) {
      const r = ingresos.find((r) => r.cod_ingreso === code);
      modal({
        title: "Detalle del ingreso",
        subtitle: code,
        body:
          keyValues([
            ["Fecha", date(r.fecha_hora_registro)],
            ["Almacén", esc(r.almacen)],
            ["Suministro", esc(r.suministro)],
            ["Cantidad", n(r.cantidad_ingresada) + " " + esc(r.unidad_medida)],
            ["Origen", esc(r.origen)],
            ["Referencia", esc(r.referencia || "—")],
          ]) +
          `<p class="responsive-detail">${esc(r.observacion || "Sin observaciones adicionales.")}</p>`,
        size: "narrow",
      });
    },
  });
}
