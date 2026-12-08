import { esc, badge, date } from "./ui.js";
const centro = [-16.3989, -71.5369];
const colores = {
  registrada: "#b38848",
  "en atención": "#bd6550",
  atendida: "#4d815d",
  cancelada: "#8c9590",
};
export function mapa(el, { points = [], onPick, initial, onSelect } = {}) {
  if (!window.L) {
    el.innerHTML =
      '<div class="empty"><h3>El mapa no está disponible</h3><p>Puedes seguir consultando los registros y escribir las coordenadas manualmente.</p></div>';
    return { destroy() {}, update() {}, locate() {} };
  }
  const L = window.L,
    m = L.map(el, { scrollWheelZoom: false }).setView(centro, 11),
    layer = L.layerGroup().addTo(m);
  const tile = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  }).addTo(m);
  let note, picker;
  tile.on("tileerror", () => {
    if (note) return;
    note = document.createElement("div");
    note.className = "map-note";
    note.textContent =
      "No se pudo cargar el fondo del mapa. Revisa tu conexión a internet. La lista sigue disponible.";
    el.append(note);
  });
  const validar = (p) =>
    p.latitud !== null &&
    p.latitud !== undefined &&
    p.longitud !== null &&
    p.longitud !== undefined &&
    Number.isFinite(Number(p.latitud)) &&
    Number.isFinite(Number(p.longitud));
  function mark(lat, lon) {
    if (!picker)
      picker = L.marker([lat, lon], { draggable: true })
        .addTo(m)
        .on("dragend", () => {
          const p = picker.getLatLng();
          onPick?.(p.lat, p.lng);
        });
    else picker.setLatLng([lat, lon]);
  }
  function update(rows) {
    layer.clearLayers();
    const bounds = [];
    for (const p of rows.filter(validar)) {
      const coords = [Number(p.latitud), Number(p.longitud)];
      bounds.push(coords);
      const color = colores[p.estado_atencion] || "#81917b";
      const marker = L.marker(coords, {
        icon: L.divIcon({
          className: "",
          html: `<div class="marker-pin" style="background:${color}"></div>`,
          iconSize: [17, 20],
          iconAnchor: [8, 20],
        }),
      }).addTo(layer);
      marker.bindPopup(
        `<div class="map-popup"><small>${esc(p.cod_emergencia)}</small><strong>${esc(p.tipo_desastre)}</strong><p>${esc(p.ubicacion)}</p>${badge(p.estado_atencion)}<p><small>${p.ubicacion_aproximada ? "Ubicación aproximada" : "Ubicación registrada"} · ${date(p.fecha_hora_ocurrencia)}</small></p></div>`,
      );
      if (onSelect) marker.on("click", () => onSelect(p));
    }
    if (bounds.length) m.fitBounds(bounds, { padding: [35, 35], maxZoom: 13 });
  }
  update(points);
  if (initial && validar(initial)) {
    mark(Number(initial.latitud), Number(initial.longitud));
    m.setView([Number(initial.latitud), Number(initial.longitud)], 13);
  }
  if (onPick)
    m.on("click", (e) => {
      mark(e.latlng.lat, e.latlng.lng);
      onPick(e.latlng.lat, e.latlng.lng);
    });
  const timer = setTimeout(() => m.invalidateSize(), 150);
  return {
    update,
    locate(lat, lon) {
      if (lat === null || lon === null) {
        if (picker) {
          m.removeLayer(picker);
          picker = null;
        }
        return;
      }
      mark(lat, lon);
      m.panTo([lat, lon]);
    },
    destroy() {
      clearTimeout(timer);
      m.remove();
    },
  };
}
