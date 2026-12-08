import {
  $,
  esc,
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
} from "../ui.js";
import { api, post, put, pathCode } from "../api.js";
const defs = {
  almacenes: {
    title: "Almacenes",
    singular: "almacén",
    key: "cod_almacen",
    prefix: "AL",
    fields: [
      ["nombre", "Nombre", 100],
      ["direccion", "Dirección", 250],
    ],
    description:
      "Registra y actualiza los puntos desde los que se distribuye la ayuda.",
  },
  suministros: {
    title: "Suministros",
    singular: "suministro",
    key: "cod_suministro",
    prefix: "SU",
    fields: [
      ["nombre", "Nombre", 120],
      ["unidad_medida", "Unidad de medida", 30],
      ["descripcion", "Descripción", 500, "textarea", true],
    ],
    description:
      "Define cada recurso y su unidad antes de registrar solicitudes o movimientos.",
  },
  personal: {
    title: "Personal",
    singular: "integrante del personal",
    key: "cod_personal",
    prefix: "PE",
    fields: [
      ["nombre_completo", "Nombre completo", 150],
      ["documento_identidad", "Documento de identidad", 20],
      ["telefono", "Teléfono", 25],
      ["especialidad", "Especialidad", 100],
    ],
    description: "Registra a las personas que pueden integrar las brigadas.",
  },
  brigadas: {
    title: "Brigadas",
    singular: "brigada",
    key: "cod_brigada",
    prefix: "BR",
    fields: [
      ["nombre", "Nombre", 100],
      ["especialidad", "Especialidad", 100],
      ["estado_operativo", "Estado operativo", 25, "state"],
    ],
    description: "Organiza equipos, integrantes y especialidades.",
  },
};
export async function catalogForm(kind, existing) {
  const conf = defs[kind],
    row = existing || {};
  return modal({
    title: existing ? "Editar " + conf.singular : "Registrar " + conf.singular,
    subtitle: "Los códigos y las operaciones históricas se conservan.",
    submit: existing ? "Guardar cambios" : "Guardar registro",
    body: `<div class="form-grid"><label class="field ${kind === "personal" ? "span-2" : ""}">Código<input name="${conf.key}" maxlength="20" required value="${esc(row[conf.key] || id(conf.prefix))}" ${existing ? "readonly" : ""}></label>${conf.fields
      .map(
        ([key, label, max, type, optional]) =>
          `<label class="field ${type === "textarea" ? "span-2" : ""}">${esc(label)}${
            type === "state"
              ? `<select name="${key}">${options(
                  ["operativa", "mantenimiento", "inactiva"].map((s) => ({
                    s,
                  })),
                  "s",
                  "s",
                  row[key] || "operativa",
                ).replace(
                  '<option value="">Selecciona una opción</option>',
                  "",
                )}</select>`
              : type === "textarea"
                ? `<textarea name="${key}" maxlength="${max}" ${optional ? "" : "required"}>${esc(row[key])}</textarea>`
                : `<input name="${key}" maxlength="${max}" ${optional ? "" : "required"} value="${esc(row[key])}" ${key === "unidad_medida" ? 'placeholder="Por ejemplo, botella, paquete, unidad"' : ""}>`
          }</label>`,
      )
      .join(
        "",
      )}</div>${kind === "suministros" ? '<div class="notice section-gap">La unidad de un suministro que ya tiene operaciones no puede cambiarse. Registra otro suministro si necesitas una unidad diferente.</div>' : ""}${kind === "brigadas" ? '<div class="notice section-gap">Para asignarla, una brigada debe estar operativa y tener al menos un integrante vigente. No puedes pasarla a mantenimiento o inactiva con una asignación abierta.</div>' : ""}`,
    async onSubmit(v) {
      const r = existing
        ? await put(`/gestion/${kind}/${pathCode(row[conf.key])}`, v)
        : await post("/gestion/" + kind, v);
      toast(r.mensaje);
      return r.registro;
    },
  }).result;
}
export default async function render(ctx) {
  const kind =
      ctx.params.get("tipo") === "suministros" ? "suministros" : "almacenes",
    conf = defs[kind],
    rows = await api("/gestion/" + kind),
    { root } = ctx;
  root.innerHTML =
    pageHead(
      "Catálogos de recursos",
      conf.description,
      newButton("Registrar " + conf.singular),
    ) +
    `<nav class="tabs"><a class="tab ${kind === "almacenes" ? "active" : ""}" href="#catalogos?tipo=almacenes">Almacenes</a><a class="tab ${kind === "suministros" ? "active" : ""}" href="#catalogos?tipo=suministros">Suministros</a></nav><section class="card"><div class="filters">${search("Buscar código o nombre…")}</div><div data-table></div><div class="card-foot">Los catálogos utilizados en operaciones se conservan. Puedes editar sus datos sin cambiar el código.</div></section>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      data = rows.filter((r) =>
        hasText(r, q, [conf.key, ...conf.fields.map((f) => f[0])]),
      );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          ["Código", ...conf.fields.map((f) => f[1]), "Acciones"],
          data
            .map(
              (r) =>
                `<tr><td class="mono">${esc(r[conf.key])}</td>${conf.fields.map(([f]) => `<td>${esc(r[f] || "—")}</td>`).join("")}<td>${rowButton("edit", r[conf.key], "Editar", "", "edit")}</td></tr>`,
            )
            .join(""),
        ) + `<div class="table-count">${data.length} registros</div>`
      : empty(
          "Catálogo sin coincidencias",
          "Registra un nuevo recurso o cambia la búsqueda.",
        );
  }
  $("[data-search]", root).addEventListener("input", filter);
  filter();
  $("[data-new]", root).onclick = async () => {
    if (await catalogForm(kind)) ctx.refresh();
  };
  bindRows(root, {
    async edit(code) {
      if (
        await catalogForm(
          kind,
          rows.find((r) => r[conf.key] === code),
        )
      )
        ctx.refresh();
    },
  });
}
