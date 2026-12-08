import {
  $,
  $$,
  esc,
  options,
  id,
  localDate,
  modal,
  n,
  toast,
  icon,
} from "./ui.js";
import { api, post, put, patch, pathCode } from "./api.js";
import { mapa } from "./mapa.js";
export async function emergencyForm(existing) {
  let map;
  const e = existing || {};
  const d = modal({
    title: existing ? "Editar emergencia" : "Registrar emergencia",
    subtitle:
      "La emergencia identifica qué ocurrió, dónde y cuándo. La solicitud registrará la ayuda necesaria.",
    size: "wide",
    submit: existing ? "Guardar cambios" : "Registrar emergencia",
    body: `<div class="form-grid">
 <label class="field">Código de emergencia<input name="cod_emergencia" required maxlength="20" value="${esc(e.cod_emergencia || id("EM"))}" ${existing ? "readonly" : ""}><small>Identificador único. Hasta 20 caracteres.</small></label>
 <label class="field">Tipo de desastre<input name="tipo_desastre" required maxlength="60" list="tipos-desastre" placeholder="Por ejemplo, incendio" value="${esc(e.tipo_desastre)}"><datalist id="tipos-desastre">${["Sismo", "Inundación", "Deslizamiento", "Incendio", "Vientos fuertes", "Otro"].map((t) => `<option value="${t}">`).join("")}</datalist><small>Selecciona una sugerencia o escribe otro tipo.</small></label>
 <label class="field">Distrito<input name="distrito" list="distritos" maxlength="100" placeholder="Por ejemplo, Alto Selva Alegre" value="${esc(e.distrito)}"><datalist id="distritos">${["Arequipa", "Alto Selva Alegre", "Cayma", "Cerro Colorado", "Characato", "Jacobo Hunter", "José Luis Bustamante y Rivero", "Mariano Melgar", "Miraflores", "Paucarpata", "Sabandía", "Sachaca", "Socabaya", "Tiabaya", "Yanahuara", "Yura"].map((t) => `<option value="${t}">`).join("")}</datalist></label>
 <label class="field">Fecha y hora del suceso · Arequipa<input name="fecha_hora_ocurrencia" type="datetime-local" required max="${localDate()}" value="${esc(existing ? localDate(e.fecha_hora_ocurrencia) : localDate())}"></label>
 <label class="field span-2">Sector, dirección o referencia<input name="ubicacion" required maxlength="250" placeholder="Distrito, sector y referencia del lugar" value="${esc(e.ubicacion)}"></label>
 <label class="field span-2">Descripción pública<textarea name="descripcion" required maxlength="1000" placeholder="Explica el suceso. Evita datos personales o sensibles.">${esc(e.descripcion)}</textarea><small>Esta descripción se mostrará en la consulta pública.</small></label></div>
 <section class="form-section"><h3>Ubicación en el mapa</h3><p class="small muted" style="margin:7px 0 12px">Pulsa el punto del suceso o escribe sus coordenadas. No se asigna una ubicación automáticamente por el distrito.</p><div class="map map-picker" data-picker aria-label="Seleccionar ubicación de la emergencia"></div><div class="form-grid"><label class="field">Latitud<input type="number" name="latitud" min="-90" max="90" step="any" placeholder="-16.400000" value="${esc(e.latitud)}"></label><label class="field">Longitud<input type="number" name="longitud" min="-180" max="180" step="any" placeholder="-71.530000" value="${esc(e.longitud)}"></label></div><div class="actions" style="margin-top:14px"><label class="check"><input type="checkbox" name="ubicacion_aproximada" ${e.ubicacion_aproximada !== false ? "checked" : ""}>La ubicación es aproximada</label><span class="spacer"></span><button class="btn small ghost" type="button" data-clear>Quitar coordenadas</button></div><p class="small muted" style="margin-top:9px">Puedes guardar sin coordenadas. En ese caso, el registro aparecerá en la lista y quedará sin marcador.</p></section>`,
    onMount(el, form) {
      map = mapa($("[data-picker]", el), {
        initial: e,
        onPick(lat, lon) {
          form.elements.latitud.value = lat.toFixed(6);
          form.elements.longitud.value = lon.toFixed(6);
        },
      });
      $("[data-clear]", el).onclick = () => {
        form.elements.latitud.value = "";
        form.elements.longitud.value = "";
        map.locate(null, null);
      };
      for (const key of ["latitud", "longitud"])
        form.elements[key].addEventListener("change", () => {
          const a = form.elements.latitud.value,
            b = form.elements.longitud.value;
          if (
            a !== "" &&
            b !== "" &&
            form.elements.latitud.validity.valid &&
            form.elements.longitud.validity.valid
          )
            map.locate(Number(a), Number(b));
        });
    },
    onClose() {
      map?.destroy();
    },
    async onSubmit(v, form) {
      if ((v.latitud === "") !== (v.longitud === ""))
        throw new Error("Completa ambas coordenadas o deja ambas vacías.");
      const b = {
        ...v,
        latitud: v.latitud === "" ? null : Number(v.latitud),
        longitud: v.longitud === "" ? null : Number(v.longitud),
        ubicacion_aproximada: form.elements.ubicacion_aproximada.checked,
      };
      const r = existing
        ? await put("/emergencias/" + pathCode(e.cod_emergencia), b)
        : await post("/emergencias", b);
      toast(r.mensaje);
      return r.emergencia;
    },
  });
  return d.result;
}
export async function requestForm(existing) {
  const [emergencias, suministros] = await Promise.all([
    api("/emergencias/gestion"),
    api("/gestion/suministros"),
  ]);
  const s = existing || {};
  const editing = Boolean(s.cod_solicitud);
  const abiertas = () =>
    emergencias.filter(
      (e) => !["atendida", "cancelada"].includes(e.estado_atencion),
    );
  function supplyLine(d = {}) {
    return `<div class="supply-line"><label class="field"><span class="sr-only">Suministro</span><select required data-supply>${options(suministros, "cod_suministro", (r) => `${r.nombre} · ${r.unidad_medida}`, d.cod_suministro, "Selecciona un suministro")}</select><span class="unit" data-unit></span></label><label class="field"><span class="sr-only">Cantidad solicitada</span><input type="number" required min="0.001" max="999999999.999" step="0.001" data-qty placeholder="Cantidad" value="${d.cantidad_solicitada !== undefined ? esc(d.cantidad_solicitada) : ""}"></label><button type="button" class="btn icon-only ghost" data-remove aria-label="Quitar suministro">${icon("trash")}</button></div>`;
  }
  const d = modal({
    title: editing ? "Editar solicitud" : "Nueva solicitud de ayuda",
    subtitle:
      "Relaciona la ayuda necesaria con una emergencia. Se conserva el historial de las operaciones.",
    submit: editing ? "Guardar cambios" : "Guardar solicitud",
    body: `<div class="form-grid"><label class="field">Código de solicitud<input name="cod_solicitud" required maxlength="20" value="${esc(s.cod_solicitud || id("SOL"))}" ${editing ? "readonly" : ""}></label><label class="field">Emergencia<select name="cod_emergencia" required>${options(abiertas(), "cod_emergencia", (e) => `${e.cod_emergencia} · ${e.tipo_desastre} · ${e.ubicacion}`, s.cod_emergencia, "Selecciona una emergencia")}</select><span class="inline-new"><button type="button" data-new-em>${icon("plus")} Registrar otra emergencia</button></span></label><label class="field">Prioridad<select name="prioridad">${options(
      ["baja", "media", "alta"].map((p) => ({ p })),
      "p",
      (r) => r.p[0].toUpperCase() + r.p.slice(1),
      s.prioridad || "media",
    ).replace(
      '<option value="">Selecciona una opción</option>',
      "",
    )}</select></label><label class="field span-2">Descripción de la necesidad<textarea name="descripcion_necesidad" required maxlength="1000" placeholder="Describe qué ayuda se necesita y a quiénes está dirigida.">${esc(s.descripcion_necesidad)}</textarea></label></div><section class="form-section"><div class="actions"><h3>Suministros solicitados</h3><span class="spacer"></span><button type="button" class="btn small" data-add>${icon("plus")}Agregar suministro</button></div><p class="small muted">Indica la cantidad según la unidad del catálogo. Puedes dejar la lista vacía si solo se necesita rescate o apoyo de una brigada.</p><div data-lines>${(s.detalles || []).map(supplyLine).join("")}</div></section>`,
    onMount(el, form) {
      const lines = $("[data-lines]", el);
      const units = () =>
        $$(".supply-line", lines).forEach((row) => {
          const p = suministros.find(
            (p) => p.cod_suministro === $("[data-supply]", row).value,
          );
          $("[data-unit]", row).textContent = p
            ? "Unidad: " + p.unidad_medida
            : "";
        });
      units();
      $("[data-add]", el).onclick = () => {
        lines.insertAdjacentHTML("beforeend", supplyLine());
        $("[data-supply]", lines.lastElementChild).focus();
      };
      lines.addEventListener("change", units);
      lines.addEventListener("click", (e) => {
        if (e.target.closest("[data-remove]"))
          e.target.closest(".supply-line").remove();
      });
      $("[data-new-em]", el).onclick = async () => {
        try {
          const nueva = await emergencyForm();
          if (nueva) {
            emergencias.unshift(nueva);
            form.elements.cod_emergencia.innerHTML = options(
              abiertas(),
              "cod_emergencia",
              (e) =>
                `${e.cod_emergencia} · ${e.tipo_desastre} · ${e.ubicacion}`,
              nueva.cod_emergencia,
            );
          }
        } catch (e) {
          toast(e.message, true);
        }
      };
    },
    async onSubmit(v, form) {
      const detalles = $$(".supply-line", form).map((row) => ({
        cod_suministro: $("[data-supply]", row).value,
        cantidad_solicitada: Number($("[data-qty]", row).value),
      }));
      if (
        new Set(detalles.map((d) => d.cod_suministro)).size !== detalles.length
      )
        throw new Error(
          "Cada suministro debe aparecer una sola vez. Agrupa su cantidad en una fila.",
        );
      const b = { ...v, detalles };
      const r = editing
        ? await put("/solicitudes/" + pathCode(s.cod_solicitud), b)
        : await post("/solicitudes", b);
      toast(r.mensaje);
      return r;
    },
  });
  return d.result;
}
export async function closeCase(kind, code, defaultState = "atendida") {
  const isEm = kind === "emergencias";
  return modal({
    title: isEm ? "Cerrar emergencia" : "Cerrar solicitud",
    subtitle: code,
    submit: "Confirmar cierre",
    body: `<div class="notice">${isEm ? "Primero deben cerrarse sus solicitudes y asignaciones. El cierre conservará todo su historial." : "Para marcar como atendida no deben quedar suministros pendientes ni asignaciones abiertas. Una atención sin suministros requiere una asignación finalizada."}</div><div class="form-grid"><label class="field span-2">Resultado<select name="estado">${options(
      ["atendida", "cancelada"].map((s) => ({ s })),
      "s",
      (r) =>
        r.s === "atendida"
          ? "Atendida · atención culminada"
          : "Cancelada · no continuará",
      defaultState,
    ).replace(
      '<option value="">Selecciona una opción</option>',
      "",
    )}</select></label><label class="field span-2">Motivo o resumen de la atención<textarea name="motivo" required maxlength="1000" placeholder="Explica por qué se cierra y cuál fue el resultado."></textarea></label></div><p class="small muted" style="margin-top:16px">Cancelar no devuelve automáticamente los suministros entregados. Los movimientos se conservan como evidencia. El cierre no se revierte desde la interfaz.</p>`,
    async onSubmit(v) {
      const r = await patch(`/${kind}/${pathCode(code)}/cierre`, v);
      toast(r.mensaje);
      return true;
    },
  }).result;
}
export async function assignForm(solicitud, brigada) {
  const [sols, brigadas] = await Promise.all([
    api("/solicitudes"),
    api("/brigadas"),
  ]);
  return modal({
    title: "Asignar brigada",
    subtitle:
      "Solo se asignan brigadas operativas, con integrantes vigentes y sin otra asignación abierta.",
    submit: "Confirmar asignación",
    body: `<div class="form-grid"><label class="field span-2">Código de asignación<input name="cod_asignacion" value="${id("AS")}" required maxlength="20"></label><label class="field span-2">Solicitud<select name="cod_solicitud" required>${options(
      sols.filter(
        (s) => !["atendida", "cancelada"].includes(s.estado_atencion),
      ),
      "cod_solicitud",
      (s) => `${s.cod_solicitud} · ${s.descripcion_necesidad}`,
      solicitud,
    )}</select></label><label class="field span-2">Brigada disponible<select name="cod_brigada" required>${options(
      brigadas.filter((b) => b.disponible),
      "cod_brigada",
      (b) => `${b.nombre} · ${b.especialidad}`,
      brigada,
      "Selecciona una brigada disponible",
    )}</select></label></div><p class="small muted" style="margin-top:18px">Si no hay brigadas disponibles, finaliza una asignación que haya concluido o incorpora una brigada con personal vigente.</p>`,
    async onSubmit(v) {
      const r = await post("/brigadas/asignaciones", v);
      toast(r.mensaje);
      return true;
    },
  }).result;
}
