import { registrarEmergencia } from './registrar-emergencia.js';

let mensajePendiente = '';

function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (letra) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[letra]);
}

async function api(ruta, metodo = 'GET', datos) {
  const respuesta = await fetch(ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: datos === undefined ? undefined : JSON.stringify(datos),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000)
  });
  if (respuesta.status === 401) {
    window.location.replace('/login.html');
    throw new Error('La sesión terminó. Inicia sesión nuevamente.');
  }
  const resultado = await respuesta.json();
  if (!respuesta.ok) throw new Error(resultado.error || 'No se pudo completar la operación.');
  return resultado;
}

export async function mostrarGestionSolicitudes({
  contenedor, solicitudes, emergencias, recargar
}) {
  const sesion = await api('/api/auth/sesion');
  if (!sesion.usuario) {
    window.location.replace('/login.html');
    return;
  }
  if (location.hash !== '#solicitudes') return;
  const administrador = sesion.usuario.rol === 'administrador';
  let ocupado = false;
  let abriendo = false;

  contenedor.innerHTML = `
    <div class="alert sol-aviso" id="sol-aviso" role="status" hidden></div>
    <section class="panel sol-panel">
      <div class="panel-heading">
        <div>
          <h2>Solicitudes de ayuda</h2>
          <p class="panel-description">Hasta 100 registros recientes. Solo las solicitudes pendientes sin movimientos pueden modificarse.</p>
        </div>
        ${administrador ? '<button class="button" type="button" data-accion="nueva">+ Nueva solicitud</button>' : '<span class="chip">Acceso de solo lectura</span>'}
      </div>
      <div class="sol-buscador">
        <input id="sol-buscar" type="search" placeholder="Buscar por código, necesidad o ubicación" aria-label="Buscar solicitudes">
      </div>
      <div id="sol-tabla"></div>
    </section>
    <dialog class="sol-dialog" aria-labelledby="sol-titulo"></dialog>
  `;

  const panel = contenedor.querySelector('.sol-panel');
  const dialogo = contenedor.querySelector('dialog');
  const aviso = contenedor.querySelector('#sol-aviso');

  function avisar(texto, fallo = false) {
    aviso.textContent = texto;
    aviso.classList.toggle('sol-exito', !fallo);
    aviso.hidden = false;
  }

  if (mensajePendiente) {
    avisar(mensajePendiente);
    mensajePendiente = '';
  }

  function dibujarTabla() {
    const texto = panel.querySelector('#sol-buscar').value.trim().toLowerCase();
    const filas = solicitudes.filter((fila) =>
      [fila.cod_solicitud, fila.descripcion_necesidad, fila.ubicacion, fila.tipo_desastre]
        .some((valor) => String(valor).toLowerCase().includes(texto))
    );
    panel.querySelector('#sol-tabla').innerHTML = filas.length ? `
      <div class="table-scroll"><table>
        <thead><tr><th>SOLICITUD</th><th>NECESIDAD</th><th>EMERGENCIA</th><th>PRIORIDAD</th><th>ESTADO</th><th>${administrador ? 'ACCIONES' : 'ACCESO'}</th></tr></thead>
        <tbody>${filas.map((fila) => {
          const editable = fila.estado_atencion === 'pendiente';
          const prioridad = ['alta', 'media', 'baja'].includes(fila.prioridad) ? fila.prioridad : '';
          return `<tr>
            <td><strong>${escapar(fila.cod_solicitud)}</strong></td>
            <td><div class="wrap-cell">${escapar(fila.descripcion_necesidad)}
              <span class="cell-sub">${fila.detalles.map((d) => `${escapar(d.nombre)}: ${escapar(d.cantidad_solicitada)} ${escapar(d.unidad_medida)}`).join(' · ') || 'Sin suministros'}</span>
            </div></td>
            <td>${escapar(fila.tipo_desastre)}<span class="cell-sub">${escapar(fila.ubicacion)}</span></td>
            <td><span class="chip ${prioridad}">${escapar(fila.prioridad)}</span></td>
            <td><span class="chip">${escapar(fila.estado_atencion)}</span></td>
            <td>${administrador ? `
              <div class="sol-acciones">
                <button type="button" class="button button-secondary" data-accion="editar" data-codigo="${escapar(fila.cod_solicitud)}" ${editable ? '' : 'disabled'} title="Editar solicitud pendiente">Editar</button>
                <button type="button" class="button sol-peligro" data-accion="eliminar" data-codigo="${escapar(fila.cod_solicitud)}" ${editable ? '' : 'disabled'} title="Eliminar solicitud pendiente">Eliminar</button>
              </div>` : 'Solo lectura'}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : '<div class="empty-state">No hay solicitudes que coincidan con la búsqueda.</div>';
  }

  function opciones(elementos, seleccionado, valor, etiqueta) {
    return elementos.map((item) => `<option value="${escapar(item[valor])}" ${item[valor] === seleccionado ? 'selected' : ''}>${escapar(etiqueta(item))}</option>`).join('');
  }

  function mensajeFormulario(error) {
    const destino = dialogo.querySelector('.sol-error');
    destino.textContent = error.message;
    destino.hidden = false;
  }

  async function abrirFormulario(codigo) {
    if (!administrador || abriendo || ocupado) return;
    abriendo = true;
    try {
      const [suministros, solicitud] = await Promise.all([
        api('/api/inventario/suministros'),
        codigo ? api(`/api/solicitudes/${encodeURIComponent(codigo)}`) : Promise.resolve(null)
      ]);
      if (!dialogo.isConnected || location.hash !== '#solicitudes') return;
      if (solicitud && solicitud.estado_atencion !== 'pendiente') {
        throw new Error('La solicitud ya no está pendiente. Actualiza el listado.');
      }
      dialogo.innerHTML = `
        <h2 id="sol-titulo">${solicitud ? 'Editar solicitud' : 'Nueva solicitud'}</h2>
        <p class="panel-description">${solicitud ? 'Al guardar se reemplazará la lista de suministros.' : 'Se registrará con estado pendiente.'}</p>
        <form class="sol-form">
          <fieldset>
            <div class="sol-form-grid">
              <label>Código de solicitud<input name="codigo" required maxlength="20" value="${escapar(solicitud?.cod_solicitud ?? `SOL${Date.now()}`)}" ${solicitud ? 'readonly' : ''}></label>
              <div>
                <label>Emergencia registrada<select name="emergencia" required><option value="">Selecciona una emergencia</option>${opciones(emergencias, solicitud?.cod_emergencia, 'cod_emergencia', (e) => `${e.cod_emergencia} · ${e.tipo_desastre} · ${e.ubicacion}`)}</select></label>
                <button class="button button-secondary" type="button" id="sol-nueva-emergencia" style="margin-top:8px">+ Registrar emergencia</button>
                <p id="sol-emergencia-aviso" class="panel-description" role="status">Si la emergencia no aparece, regístrala con su tipo y ubicación.</p>
              </div>
              <label>Prioridad<select name="prioridad" required>${opciones([{valor:'baja',nombre:'Baja'},{valor:'media',nombre:'Media'},{valor:'alta',nombre:'Alta'}], solicitud?.prioridad ?? 'media', 'valor', (p) => p.nombre)}</select></label>
              <label class="sol-ancho">Descripción de la necesidad<textarea name="descripcion" required maxlength="1000" rows="3">${escapar(solicitud?.descripcion_necesidad ?? '')}</textarea></label>
            </div>
            <div class="sol-subtitulo"><h3>Suministros solicitados</h3><button class="button button-secondary" type="button" id="sol-agregar">+ Agregar suministro</button></div>
            <p class="panel-description">Puedes dejar la lista vacía si la solicitud solo requiere apoyo o rescate.</p>
            <div id="sol-detalles"></div>
            <div class="alert sol-error" role="alert" hidden></div>
            <div class="sol-form-footer"><button class="button button-secondary" type="button" id="sol-cancelar">Cancelar</button><button class="button" type="submit">Guardar solicitud</button></div>
          </fieldset>
        </form>
      `;

      const formulario = dialogo.querySelector('form');
      const detalles = dialogo.querySelector('#sol-detalles');
      const nuevaEmergencia = dialogo.querySelector('#sol-nueva-emergencia');
      nuevaEmergencia.addEventListener('click', async () => {
        nuevaEmergencia.disabled = true;
        try {
          const registrada = await registrarEmergencia();
          if (!registrada || !formulario.isConnected) return;
          if (!emergencias.some((e) => e.cod_emergencia === registrada.cod_emergencia)) {
            emergencias.push(registrada);
          }
          const selector = formulario.elements.emergencia;
          if (![...selector.options].some((o) => o.value === registrada.cod_emergencia)) {
            const opcion = document.createElement('option');
            opcion.value = registrada.cod_emergencia;
            opcion.textContent = `${registrada.cod_emergencia} · ${registrada.tipo_desastre} · ${registrada.ubicacion}`;
            selector.append(opcion);
          }
          selector.value = registrada.cod_emergencia;
          dialogo.querySelector('#sol-emergencia-aviso').textContent = 'Emergencia registrada y seleccionada. Completa y guarda la solicitud.';
        } catch (error) {
          mensajeFormulario(error);
        } finally {
          nuevaEmergencia.disabled = false;
        }
      });

      function agregarDetalle(detalle = {}) {
        const fila = document.createElement('div');
        fila.className = 'sol-detalle';
        fila.innerHTML = `
          <label>Suministro<select class="sol-suministro" required><option value="">Selecciona un suministro</option>${opciones(suministros, detalle.cod_suministro, 'cod_suministro', (s) => `${s.nombre} · ${s.unidad_medida}`)}</select></label>
          <label>Cantidad<input class="sol-cantidad" type="number" min="0.001" max="999999999.999" step="0.001" required value="${escapar(detalle.cantidad_solicitada ?? 1)}"></label>
          <button class="button button-secondary" type="button" aria-label="Quitar suministro">Quitar</button>`;
        fila.querySelector('button').addEventListener('click', () => fila.remove());
        detalles.append(fila);
      }

      (solicitud?.detalles ?? []).forEach(agregarDetalle);
      dialogo.querySelector('#sol-agregar').addEventListener('click', () => agregarDetalle());
      dialogo.querySelector('#sol-cancelar').addEventListener('click', () => dialogo.close());

      formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (ocupado || !formulario.reportValidity()) return;
        const campos = formulario.elements;
        const listaDetalles = [...detalles.querySelectorAll('.sol-detalle')].map((fila) => ({
          cod_suministro: fila.querySelector('select').value,
          cantidad_solicitada: Number(fila.querySelector('input').value)
        }));
        if (new Set(listaDetalles.map((d) => d.cod_suministro)).size !== listaDetalles.length) {
          mensajeFormulario(new Error('No puedes repetir un suministro.'));
          return;
        }
        const cuerpo = {
          cod_solicitud: campos.codigo.value.trim(),
          cod_emergencia: campos.emergencia.value,
          descripcion_necesidad: campos.descripcion.value.trim(),
          prioridad: campos.prioridad.value,
          detalles: listaDetalles
        };
        ocupado = true;
        formulario.querySelector('fieldset').disabled = true;
        dialogo.querySelector('.sol-error').hidden = true;
        try {
          await api(solicitud ? `/api/solicitudes/${encodeURIComponent(codigo)}` : '/api/solicitudes', solicitud ? 'PUT' : 'POST', cuerpo);
          dialogo.close();
          mensajePendiente = solicitud ? 'Solicitud actualizada correctamente.' : 'Solicitud registrada correctamente.';
          await recargar();
        } catch (error) {
          mensajeFormulario(error);
        } finally {
          ocupado = false;
          formulario.querySelector('fieldset').disabled = false;
        }
      });
      dialogo.showModal();
    } catch (error) {
      if (aviso.isConnected) avisar(error.message, true);
    } finally {
      abriendo = false;
    }
  }

  function confirmarEliminacion(codigo) {
    if (!administrador || ocupado || abriendo) return;
    dialogo.innerHTML = `
      <h2 id="sol-titulo">Eliminar solicitud</h2>
      <p>¿Deseas eliminar <strong>${escapar(codigo)}</strong> y sus detalles?</p>
      <p class="panel-description">La operación será rechazada si tiene asignaciones o entregas.</p>
      <div class="alert sol-error" role="alert" hidden></div>
      <div class="sol-form-footer"><button class="button button-secondary" type="button" id="sol-cancelar">Cancelar</button><button class="button sol-peligro" type="button" id="sol-confirmar">Eliminar solicitud</button></div>`;
    dialogo.querySelector('#sol-cancelar').addEventListener('click', () => dialogo.close());
    dialogo.querySelector('#sol-confirmar').addEventListener('click', async () => {
      if (ocupado) return;
      ocupado = true;
      dialogo.querySelectorAll('button').forEach((b) => b.disabled = true);
      try {
        await api(`/api/solicitudes/${encodeURIComponent(codigo)}`, 'DELETE');
        dialogo.close();
        mensajePendiente = 'Solicitud eliminada correctamente.';
        await recargar();
      } catch (error) {
        mensajeFormulario(error);
      } finally {
        ocupado = false;
        dialogo.querySelectorAll('button').forEach((b) => b.disabled = false);
      }
    });
    dialogo.showModal();
  }

  dialogo.addEventListener('cancel', (evento) => {
    if (ocupado) evento.preventDefault();
  });
  panel.querySelector('#sol-buscar').addEventListener('input', dibujarTabla);
  panel.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton || boton.disabled) return;
    if (boton.dataset.accion === 'nueva') abrirFormulario();
    if (boton.dataset.accion === 'editar') abrirFormulario(boton.dataset.codigo);
    if (boton.dataset.accion === 'eliminar') confirmarEliminacion(boton.dataset.codigo);
  });
  dibujarTabla();
}
