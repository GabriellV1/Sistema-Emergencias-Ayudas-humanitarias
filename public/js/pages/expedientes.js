import {
  $,
  esc,
  n,
  search,
  options,
  modal,
  toast,
  pageHead,
  newButton,
  footer,
  table,
  rowButton,
  bindRows,
  empty,
  date,
  keyValues,
  quantities,
  badge,
  exportJSON,
  hasText,
} from "../ui.js";
import { api, put, pathCode } from "../api.js";
function evalTree(value, depth = 0) {
  if (depth > 8) return `<pre>${esc(JSON.stringify(value, null, 2))}</pre>`;
  if (value === null || typeof value !== "object")
    return esc(
      typeof value === "boolean" ? (value ? "Sí" : "No") : (value ?? "—"),
    );
  if (Array.isArray(value))
    return value.length
      ? `<ol>${value.map((v) => `<li>${evalTree(v, depth + 1)}</li>`).join("")}</ol>`
      : "Sin elementos";
  return Object.keys(value).length
    ? `<dl class="key-values">${Object.entries(value)
        .map(
          ([k, v]) =>
            `<div><dt>${esc(k.replaceAll("_", " "))}</dt><dd>${evalTree(v, depth + 1)}</dd></div>`,
        )
        .join("")}</dl>`
    : "Sin datos de evaluación.";
}
async function snapshotForm(code) {
  if (!code) {
    const sols = await api("/solicitudes");
    code = await modal({
      title: "Selecciona una solicitud",
      subtitle:
        "Genera una copia de su información junto con la evaluación registrada.",
      submit: "Completar evaluación",
      body: `<label class="field">Solicitud<select name="codigo" required>${options(sols, "cod_solicitud", (s) => `${s.cod_solicitud} · ${s.descripcion_necesidad}`)}</select></label>`,
      onSubmit: (v) => v.codigo,
    }).result;
    if (!code) return;
  }
  let existing;
  try {
    existing = await api("/expedientes/" + pathCode(code));
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  const eva = existing?.documento.evaluacion || {},
    access =
      eva.acceso && typeof eva.acceso === "object" && !Array.isArray(eva.acceso)
        ? eva.acceso
        : {};
  const extra = Object.fromEntries(
    Object.entries(eva).filter(
      ([k]) =>
        !["familias_afectadas", "requiere_rescate", "acceso"].includes(k),
    ),
  );
  return modal({
    title: existing ? "Actualizar expediente" : "Generar expediente",
    subtitle: code,
    submit: existing ? "Reemplazar copia guardada" : "Generar expediente",
    body: `<div class="notice">${existing ? "La copia actual se generó el " + date(existing.actualizado_en) + ". Al guardar se reemplazará con la información actual de la solicitud." : "Se guardará una copia de la información actual de la solicitud y su evaluación."} Los cambios posteriores en la atención no actualizarán esta copia automáticamente.</div><div class="form-grid"><label class="field">Familias afectadas<input name="familias" type="number" min="0" max="2147483647" step="1" value="${eva.familias_afectadas !== undefined ? esc(eva.familias_afectadas) : ""}" placeholder="Sin evaluar"></label><label class="field">¿Requiere rescate?<select name="rescate">${options(
      [
        { v: "true", n: "Sí" },
        { v: "false", n: "No" },
      ],
      "v",
      "n",
      eva.requiere_rescate !== undefined ? String(eva.requiere_rescate) : "",
      "Sin evaluar",
    )}</select></label><label class="field span-2">Estado del acceso<input name="acceso" maxlength="150" list="estados-acceso" value="${esc(access.estado)}" placeholder="Por ejemplo, restringido"><datalist id="estados-acceso"><option value="libre"><option value="restringido"><option value="bloqueado"></datalist></label><label class="field span-2">Observación del acceso<textarea name="observacion" maxlength="1000">${esc(access.observacion)}</textarea></label><label class="field span-2">Otros datos de evaluación (objeto JSON)<textarea name="otros" rows="5" spellcheck="false" class="mono">${esc(JSON.stringify(extra, null, 2))}</textarea><small>Opcional: agrega otros campos de evaluación. Conserva las llaves { }.</small></label></div>`,
    async onSubmit(v) {
      let otros;
      try {
        otros = JSON.parse(v.otros);
      } catch {
        throw new Error(
          "Los otros datos deben contener JSON válido. Revisa las comas y comillas.",
        );
      }
      if (!otros || typeof otros !== "object" || Array.isArray(otros))
        throw new Error(
          "Los otros datos deben ser un objeto JSON entre llaves { }.",
        );
      if (
        ["familias_afectadas", "requiere_rescate", "acceso"].some((k) =>
          Object.hasOwn(otros, k),
        )
      )
        throw new Error(
          "Completa familias, rescate y acceso en sus campos. Usa Otros datos para propiedades diferentes.",
        );
      const evaluacion = { ...otros };
      if (v.familias !== "") evaluacion.familias_afectadas = Number(v.familias);
      if (v.rescate !== "") evaluacion.requiere_rescate = v.rescate === "true";
      const acceso = { ...access };
      delete acceso.estado;
      delete acceso.observacion;
      if (v.acceso.trim()) acceso.estado = v.acceso.trim();
      if (v.observacion.trim()) acceso.observacion = v.observacion.trim();
      if (Object.keys(acceso).length) evaluacion.acceso = acceso;
      const r = await put("/expedientes/" + pathCode(code), { evaluacion });
      toast(r.mensaje);
      return true;
    },
  }).result;
}
async function viewSnapshot(code, ctx) {
  const r = await api("/expedientes/" + pathCode(code)),
    s = r.documento;
  const d = modal({
    title: "Expediente de atención",
    subtitle: `${code} · Copia generada ${date(r.actualizado_en)}`,
    size: "wide",
    body: `<div class="notice">Esta es la información del momento de generación. Consulta la solicitud para ver su estado actual.</div><nav class="tabs"><button type="button" class="tab active" data-view="readable">Lectura</button><button type="button" class="tab" data-view="json">Documento JSONB</button><span class="spacer"></span><button type="button" class="btn small" data-download>Descargar JSON</button></nav><section data-readable>${keyValues(
      [
        [
          "Emergencia",
          esc(s.emergencia?.tipo_desastre) +
            " · " +
            esc(s.emergencia?.cod_emergencia),
        ],
        ["Ubicación", esc(s.emergencia?.ubicacion)],
        ["Prioridad", badge(s.prioridad)],
        ["Estado copiado", badge(s.estado_atencion)],
      ],
    )}<h3 style="margin:20px 0 10px">Necesidad</h3><p class="responsive-detail">${esc(s.descripcion_necesidad)}</p><h3 style="margin:22px 0 12px">Suministros solicitados</h3>${s.suministros?.length ? table(["Suministro", "Unidad", "#Cantidad"], s.suministros.map((p) => `<tr><td>${esc(p.nombre)}</td><td>${esc(p.unidad_medida)}</td><td class="numeric">${n(p.cantidad_solicitada)}</td></tr>`).join("")) : '<p class="small muted">Apoyo sin suministros.</p>'}<h3 style="margin:22px 0 15px">Evaluación registrada</h3>${evalTree(s.evaluacion || {})}</section><section data-json hidden><pre>${esc(JSON.stringify(s, null, 2))}</pre></section><div class="detail-actions section-gap"><button type="button" class="btn primary small" data-edit>Actualizar copia y evaluación</button><a class="btn small" href="#solicitudes?codigo=${encodeURIComponent(code)}" data-leave>Ver solicitud actual</a></div>`,
    onMount(el) {
      el.addEventListener("click", async (e) => {
        const tab = e.target.closest("[data-view]");
        if (tab) {
          $("[data-readable]", el).hidden = tab.dataset.view !== "readable";
          $("[data-json]", el).hidden = tab.dataset.view !== "json";
          for (const b of el.querySelectorAll("[data-view]"))
            b.classList.toggle("active", b === tab);
        }
        if (e.target.closest("[data-download]"))
          exportJSON("expediente_" + code + ".json", r);
        if (e.target.closest("[data-leave]")) d.close();
        if (e.target.closest("[data-edit]"))
          try {
            if (await snapshotForm(code)) {
              d.close();
              ctx.refresh();
            }
          } catch (err) {
            toast(err.message, true);
          }
      });
    },
  });
  return d.result;
}
export default async function render(ctx) {
  const { root } = ctx;
  let rows = [],
    version = 0;
  const ems = await api("/emergencias");
  const types = [...new Set(ems.map((e) => e.tipo_desastre))].sort();
  root.innerHTML =
    pageHead(
      "Expedientes y evaluación",
      "Documenta la evaluación y conserva una copia legible de cada solicitud.",
      newButton("Generar expediente"),
    ) +
    `<section class="card"><div class="filters">${search("Buscar código o ubicación en las copias…")}<select data-type aria-label="Tipo de desastre dentro del JSONB">${options(
      types.map((t) => ({ t })),
      "t",
      "t",
      "",
      "Todos los tipos",
    )}</select><select data-priority aria-label="Prioridad dentro del JSONB">${options(
      ["baja", "media", "alta"].map((p) => ({ p })),
      "p",
      "p",
      "",
      "Todas las prioridades",
    )}</select><select data-rescue aria-label="Necesidad de rescate dentro del JSONB"><option value="">Rescate: todos</option><option value="true">Requiere rescate</option><option value="false">No requiere rescate</option></select></div><div data-table></div><div class="card-foot">Hasta 500 copias recientes. Los filtros consultan propiedades del documento guardado, que puede diferir de la información actual.</div></section>` +
    footer();
  function filterLocal() {
    const q = $("[data-search]", root).value,
      data = rows.filter((r) =>
        hasText(
          {
            codigo: r.cod_solicitud,
            ubicacion: r.documento.emergencia?.ubicacion,
          },
          q,
          ["codigo", "ubicacion"],
        ),
      );
    $("[data-table]", root).innerHTML = data.length
      ? table(
          [
            "Solicitud",
            "Emergencia / ubicación",
            "Prioridad copiada",
            "Generación",
            "Acciones",
          ],
          data
            .map(
              (r) =>
                `<tr><td><strong>${esc(r.cod_solicitud)}</strong><span class="sub">${badge(r.documento.estado_atencion)}</span></td><td><strong>${esc(r.documento.emergencia?.tipo_desastre)}</strong><span class="sub">${esc(r.documento.emergencia?.ubicacion)}</span></td><td>${badge(r.documento.prioridad)}</td><td>${date(r.actualizado_en)}</td><td class="actions-cell">${rowButton("view", r.cod_solicitud, "Ver expediente")}${rowButton("edit", r.cod_solicitud, "Actualizar")}</td></tr>`,
            )
            .join(""),
        ) + `<div class="table-count">${data.length} expedientes</div>`
      : empty(
          "No hay expedientes para estos filtros",
          "Genera una copia de una solicitud o cambia los filtros.",
        );
  }
  async function load() {
    const params = new URLSearchParams(),
      v = ++version;
    for (const [sel, key] of [
      ["[data-type]", "tipo_desastre"],
      ["[data-priority]", "prioridad"],
      ["[data-rescue]", "requiere_rescate"],
    ])
      if ($(sel, root).value) params.set(key, $(sel, root).value);
    try {
      const data = await api("/expedientes?" + params);
      if (v !== version) return;
      rows = data;
      filterLocal();
    } catch (e) {
      toast(e.message, true);
    }
  }
  $("[data-search]", root).addEventListener("input", filterLocal);
  for (const sel of ["[data-type]", "[data-priority]", "[data-rescue]"])
    $(sel, root).addEventListener("change", load);
  $("[data-new]", root).onclick = async () => {
    if (await snapshotForm()) ctx.refresh();
  };
  bindRows(root, {
    view: (code) => viewSnapshot(code, ctx),
    async edit(code) {
      if (await snapshotForm(code)) ctx.refresh();
    },
  });
  await load();
  if (ctx.params.get("codigo")) {
    const code = ctx.params.get("codigo");
    try {
      await viewSnapshot(code, ctx);
    } catch (e) {
      if (e.status === 404) {
        if (await snapshotForm(code)) ctx.refresh();
      } else throw e;
    }
  }
}
