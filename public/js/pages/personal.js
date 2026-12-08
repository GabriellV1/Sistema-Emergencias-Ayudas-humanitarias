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
  date,
  confirm,
} from "../ui.js";
import { api, post, patch, pathCode } from "../api.js";
import { catalogForm } from "./catalogos.js";
import { localDate } from "../ui.js";
async function membershipForm() {
  const [personal, brigadas] = await Promise.all([
    api("/gestion/personal"),
    api("/brigadas"),
  ]);
  return modal({
    title: "Incorporar integrante a una brigada",
    subtitle:
      "La membresía registra la relación de una persona con un equipo y conserva su historial.",
    submit: "Incorporar integrante",
    body: `<div class="form-grid"><label class="field">Código de membresía<input name="cod_membresia" required maxlength="20" value="${id("ME")}"></label><label class="field">Fecha de ingreso<input name="fecha_ingreso" type="date" required max="${localDate().slice(0, 10)}" value="${localDate().slice(0, 10)}"></label><label class="field span-2">Persona<select name="cod_personal" required>${options(personal, "cod_personal", (p) => `${p.nombre_completo} · ${p.documento_identidad}`)}</select></label><label class="field span-2">Brigada<select name="cod_brigada" required>${options(brigadas, "cod_brigada", (b) => `${b.nombre} · ${b.especialidad}`)}</select></label></div><div class="notice section-gap">No se permiten dos membresías activas de la misma persona en la misma brigada durante fechas solapadas. Retira la membresía anterior antes de incorporarla nuevamente.</div>`,
    async onSubmit(v) {
      const r = await post("/gestion/membresias", v);
      toast(r.mensaje);
      return true;
    },
  }).result;
}
export default async function render(ctx) {
  const tab =
      ctx.params.get("vista") === "membresias" ? "membresias" : "personal",
    rows = await api("/gestion/" + tab),
    { root } = ctx;
  root.innerHTML =
    pageHead(
      "Personal y membresías",
      "Administra los integrantes y su pertenencia a las brigadas.",
      newButton(
        tab === "personal" ? "Registrar personal" : "Incorporar integrante",
      ),
    ) +
    `<nav class="tabs"><a class="tab ${tab === "personal" ? "active" : ""}" href="#personal">Personal registrado</a><a class="tab ${tab === "membresias" ? "active" : ""}" href="#personal?vista=membresias">Membresías e historial</a></nav><section class="card"><div class="filters">${search("Buscar nombre, código o especialidad…")}${tab === "membresias" ? '<select data-state aria-label="Vigencia"><option value="">Todas las membresías</option><option value="vigente">Vigentes</option><option value="retirada">No vigentes</option></select>' : ""}</div><div data-table></div><div class="card-foot">Los datos personales están reservados al administrador. El retiro conserva la fecha y la relación histórica con la brigada.</div></section>` +
    footer();
  function filter() {
    const q = $("[data-search]", root).value,
      state = $("[data-state]", root)?.value,
      data = rows.filter(
        (r) =>
          hasText(r, q, [
            "cod_personal",
            "cod_membresia",
            "nombre_completo",
            "documento_identidad",
            "especialidad",
            "brigada",
          ]) &&
          (!state || (state === "vigente" ? r.vigente : !r.vigente)),
      );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          tab === "personal"
            ? ["Persona", "Documento", "Teléfono", "Especialidad", ""]
            : [
                "Membresía",
                "Integrante",
                "Brigada",
                "Ingreso / salida",
                "Estado",
                "",
              ],
          data
            .map((r) =>
              tab === "personal"
                ? `<tr><td><strong>${esc(r.nombre_completo)}</strong><span class="sub mono">${esc(r.cod_personal)}</span></td><td>${esc(r.documento_identidad)}</td><td>${esc(r.telefono)}</td><td>${esc(r.especialidad)}</td><td>${rowButton("edit", r.cod_personal, "Editar", "", "edit")}</td></tr>`
                : `<tr><td class="mono">${esc(r.cod_membresia)}</td><td>${esc(r.nombre_completo)}</td><td>${esc(r.brigada)}</td><td>${date(r.fecha_ingreso, true)}<span class="sub">${r.fecha_salida ? "Salida " + date(r.fecha_salida, true) : "Sin fecha de salida"}</span></td><td><span class="pill ${r.vigente ? "green" : ""}">${r.vigente ? "Vigente" : "No vigente"}</span></td><td>${r.activa ? rowButton("retire", r.cod_membresia, "Retirar", "danger") : ""}</td></tr>`,
            )
            .join(""),
        ) + `<div class="table-count">${data.length} registros</div>`
      : empty(
          "No hay registros",
          "Registra personal e incorpóralo a una brigada.",
        );
  }
  filter();
  $("[data-search]", root).addEventListener("input", filter);
  $("[data-state]", root)?.addEventListener("change", filter);
  $("[data-new]", root).onclick = async () => {
    if (
      tab === "personal"
        ? await catalogForm("personal")
        : await membershipForm()
    )
      ctx.refresh();
  };
  bindRows(root, {
    async edit(code) {
      if (
        await catalogForm(
          "personal",
          rows.find((r) => r.cod_personal === code),
        )
      )
        ctx.refresh();
    },
    async retire(code) {
      if (
        await confirm({
          title: "Retirar integrante",
          description:
            "Se marcará la membresía como inactiva y se registrará la fecha de salida. No puedes retirar al último integrante vigente de una brigada con una asignación abierta.",
          submit: "Retirar integrante",
          danger: true,
          async onConfirm() {
            const r = await patch(
              "/gestion/membresias/" + pathCode(code) + "/retirar",
            );
            toast(r.mensaje);
            return true;
          },
        })
      )
        ctx.refresh();
    },
  });
}
