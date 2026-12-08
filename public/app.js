import { mostrarGestionSolicitudes } from './solicitudes-ui.js';

const content = document.querySelector('#content');
const refreshButton = document.querySelector('#refresh');
const errorMessage = document.querySelector('#error-message');

let datos = null;

const vistas = {
  resumen: {
    nombre: 'Resumen',
    titulo: 'Resumen general',
    descripcion: 'Información para coordinar la atención de emergencias.'
  },
  solicitudes: {
    nombre: 'Solicitudes',
    titulo: 'Solicitudes de ayuda',
    descripcion: 'Consulta las necesidades registradas y los suministros solicitados.'
  },
  reportes: {
    nombre: 'Reportes',
    titulo: 'Necesidades pendientes',
    descripcion: 'Cantidades solicitadas, entregadas y pendientes por emergencia.'
  }
};

function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[caracter]);
}

function numero(valor) {
  return new Intl.NumberFormat('es-PE', {
    maximumFractionDigits: 3
  }).format(Number(valor));
}

function fecha(valor) {
  const resultado = new Date(valor);

  if (Number.isNaN(resultado.getTime())) {
    return 'Sin fecha';
  }

  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Lima'
  }).format(resultado);
}

function etiqueta(valor) {
  const clase = ['alta', 'media', 'baja', 'atendida'].includes(valor)
    ? valor
    : '';

  return `<span class="chip ${clase}">${escapar(valor)}</span>`;
}

function tabla(cabeceras, filas) {
  if (filas.length === 0) {
    return '<div class="empty-state">No hay registros para mostrar.</div>';
  }

  return `
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            ${cabeceras.map((titulo) => `<th>${escapar(titulo)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${filas.map((celdas) => `
            <tr>
              ${celdas.map((celda) => `<td>${celda}</td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function tablaSolicitudes(solicitudes) {
  const filas = solicitudes.map((solicitud) => [
    `<strong>${escapar(solicitud.cod_solicitud)}</strong>
     <span class="cell-sub">${escapar(fecha(solicitud.fecha_hora_registro))}</span>`,

    `<span class="cell-main">${escapar(solicitud.tipo_desastre)}</span>
     <span class="cell-sub">${escapar(solicitud.ubicacion)}</span>`,

    `<div class="wrap-cell">${escapar(solicitud.descripcion_necesidad)}</div>`,

    etiqueta(solicitud.prioridad),

    etiqueta(solicitud.estado_atencion),

    `<div class="wrap-cell">
      ${solicitud.detalles.map((detalle) => `
        <span class="cell-main">${escapar(detalle.nombre)}</span>
        <span class="cell-sub">
          ${numero(detalle.cantidad_solicitada)}
          ${escapar(detalle.unidad_medida)}
        </span>
      `).join('') || '<span class="cell-sub">Sin suministros</span>'}
    </div>`
  ]);

  return tabla(
    ['SOLICITUD', 'EMERGENCIA', 'NECESIDAD', 'PRIORIDAD', 'ESTADO', 'SUMINISTROS'],
    filas
  );
}

function mostrarResumen() {
  const activas = datos.emergencias.filter(
    (item) => !['atendida', 'cancelada'].includes(item.estado_atencion)
  ).length;

  const disponibles = datos.brigadas.filter(
    (item) => item.disponible
  ).length;

  content.innerHTML = `
    <div class="stats-grid">
      <article class="stat-card featured">
        <p class="stat-label">Emergencias activas</p>
        <strong class="stat-number">${activas}</strong>
        <span class="stat-caption">Registradas o en atención</span>
      </article>

      <article class="stat-card">
        <p class="stat-label">Solicitudes recientes</p>
        <strong class="stat-number">${datos.solicitudes.length}</strong>
        <span class="stat-caption">Hasta 100 registros recientes</span>
      </article>

      <article class="stat-card">
        <p class="stat-label">Brigadas disponibles</p>
        <strong class="stat-number">${disponibles}</strong>
        <span class="stat-caption">De ${datos.brigadas.length} brigadas registradas</span>
      </article>

      <article class="stat-card">
        <p class="stat-label">Necesidades pendientes</p>
        <strong class="stat-number">${datos.reportes.length}</strong>
        <span class="stat-caption">Combinaciones de emergencia y suministro</span>
      </article>
    </div>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Emergencias registradas</h2>
          <p class="panel-description">Ubicación y estado actual</p>
        </div>
      </div>

      <div class="emergency-grid">
        ${datos.emergencias.map((emergencia) => `
          <article class="emergency-card">
            <small>${escapar(emergencia.cod_emergencia)}</small>
            <h3>${escapar(emergencia.tipo_desastre)}</h3>
            <p>${escapar(emergencia.ubicacion)}</p>
            ${etiqueta(emergencia.estado_atencion)}
          </article>
        `).join('') || '<p>No hay emergencias registradas.</p>'}
      </div>
    </section>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Últimas solicitudes</h2>
          <p class="panel-description">Los cinco registros más recientes</p>
        </div>
        <a class="text-link" href="#solicitudes">Ver solicitudes →</a>
      </div>

      ${tablaSolicitudes(datos.solicitudes.slice(0, 5))}
    </section>
  `;
}

function mostrarSolicitudes() {
  mostrarGestionSolicitudes({
    contenedor: content,
    solicitudes: datos.solicitudes,
    emergencias: datos.emergencias,
    recargar: cargar
  }).catch((error) => {
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  });
}

function mostrarReportes() {
  const filas = datos.reportes.map((fila) => [
    `<strong>${escapar(fila.cod_emergencia)}</strong>
     <span class="cell-sub">${escapar(fila.tipo_desastre)}</span>`,

    `<div class="wrap-cell">${escapar(fila.ubicacion)}</div>`,

    `<span class="cell-main">${escapar(fila.suministro)}</span>
     <span class="cell-sub">${escapar(fila.unidad_medida)}</span>`,

    numero(fila.cantidad_solicitada),

    numero(fila.cantidad_entregada),

    `<strong>${numero(fila.cantidad_pendiente)}</strong>`
  ]);

  content.innerHTML = `
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Reporte de necesidades</h2>
          <p class="panel-description">
            Solicitudes abiertas con cantidades pendientes
          </p>
        </div>
        <a class="button" href="/api/reportes/necesidades?formato=csv">
          Descargar CSV
        </a>
      </div>

      ${tabla(
        ['EMERGENCIA', 'UBICACIÓN', 'SUMINISTRO', 'SOLICITADO', 'ENTREGADO', 'PENDIENTE'],
        filas
      )}
    </section>
  `;
}

function mostrarVista() {
  const solicitada = location.hash.slice(1);
  const vista = Object.hasOwn(vistas, solicitada) ? solicitada : 'resumen';
  const informacion = vistas[vista];

  document.querySelector('#page-title').textContent = informacion.titulo;
  document.querySelector('#page-description').textContent = informacion.descripcion;
  document.querySelector('#breadcrumb-current').textContent = informacion.nombre;
  document.title = `${informacion.nombre} | Centro de Operaciones`;

  document.querySelectorAll('[data-view]').forEach((enlace) => {
    const activo = enlace.dataset.view === vista;
    enlace.classList.toggle('active', activo);

    if (activo) {
      enlace.setAttribute('aria-current', 'page');
    } else {
      enlace.removeAttribute('aria-current');
    }
  });

  if (!datos) {
    return;
  }

  if (vista === 'solicitudes') {
    mostrarSolicitudes();
  } else if (vista === 'reportes') {
    mostrarReportes();
  } else {
    mostrarResumen();
  }
}

async function consultar(ruta) {
  const respuesta = await fetch(ruta, {
    signal: AbortSignal.timeout(15000)
  });

  if (respuesta.status === 401) {
    window.location.replace('/login.html');
    throw new Error('Tu sesión terminó. Inicia sesión nuevamente.');
  }

  if (!respuesta.ok) {
    throw new Error(`No se pudo consultar ${ruta}.`);
  }

  return respuesta.json();
}

async function cargar() {
  refreshButton.disabled = true;
  content.setAttribute('aria-busy', 'true');
  errorMessage.hidden = true;

  try {
    const [emergencias, solicitudes, reportes, brigadas] = await Promise.all([
      consultar('/api/emergencias'),
      consultar('/api/solicitudes'),
      consultar('/api/reportes/necesidades'),
      consultar('/api/brigadas')
    ]);

    datos = { emergencias, solicitudes, reportes, brigadas };
    mostrarVista();

    document.querySelector('#connection-text').textContent = 'Conectado';
    document.querySelector('#connection-dot').className = 'connection-dot connected';

    document.querySelector('#last-update').textContent =
      `Última actualización: ${fecha(new Date())}`;
  } catch (error) {
    errorMessage.textContent =
      `${error.message} Comprueba que el servidor y PostgreSQL estén funcionando.`;
    errorMessage.hidden = false;

    document.querySelector('#connection-text').textContent = 'Error de actualización';
    document.querySelector('#connection-dot').className = 'connection-dot failed';

    if (!datos) {
      content.innerHTML =
        '<div class="empty-state">No se pudo cargar la información. Pulsa Actualizar para reintentar.</div>';
    }
  } finally {
    refreshButton.disabled = false;
    content.setAttribute('aria-busy', 'false');
  }
}

window.addEventListener('hashchange', mostrarVista);
refreshButton.addEventListener('click', cargar);

mostrarVista();
cargar();
