function fechaActualArequipa() {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date()).map((parte) => [parte.type, parte.value]));
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}`;
}

export function registrarEmergencia() {
  return new Promise((resolver) => {
    let guardando = false;
    let registrada = null;
    const dialogo = document.createElement('dialog');
    dialogo.id = 'em-nueva-dialogo';
    dialogo.className = 'sol-dialog';
    dialogo.setAttribute('aria-labelledby', 'em-nueva-titulo');
    dialogo.innerHTML = `
      <h2 id="em-nueva-titulo">Registrar emergencia</h2>
      <p class="panel-description">Escribe el tipo y la ubicación. La emergencia se guarda por separado de la solicitud.</p>
      <form class="sol-form">
        <fieldset>
          <div class="sol-form-grid">
            <label>Código de emergencia<input name="codigo" maxlength="20" required></label>
            <label>Tipo de emergencia<input name="tipo" list="em-tipos-sugeridos" maxlength="60" placeholder="Ejemplo: Incendio" required></label>
            <datalist id="em-tipos-sugeridos"><option value="Incendio"><option value="Sismo"><option value="Inundación"><option value="Deslizamiento"><option value="Vientos fuertes"></datalist>
            <label class="sol-ancho">Ubicación<input name="ubicacion" maxlength="250" placeholder="Distrito, sector o dirección. Ejemplo: Alto Selva Alegre, Arequipa" required></label>
            <label>Fecha y hora de ocurrencia (Arequipa)<input name="fecha" type="datetime-local" required></label>
            <label class="sol-ancho">Descripción de lo ocurrido<textarea name="descripcion" maxlength="1000" rows="3" placeholder="Describe qué ocurrió en ese lugar." required></textarea></label>
          </div>
          <div class="alert em-error" role="alert" hidden></div>
          <div class="sol-form-footer"><button class="button button-secondary" type="button" id="em-cancelar">Cancelar</button><button class="button" type="submit">Guardar emergencia</button></div>
        </fieldset>
      </form>
    `;
    const formulario = dialogo.querySelector('form');
    const campos = formulario.elements;
    const error = dialogo.querySelector('.em-error');
    const guardar = formulario.querySelector('[type="submit"]');
    campos.codigo.value = `EM${Date.now()}`;
    campos.fecha.value = fechaActualArequipa();
    campos.fecha.max = fechaActualArequipa();

    dialogo.querySelector('#em-cancelar').addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('cancel', (evento) => {
      if (guardando) evento.preventDefault();
    });
    dialogo.addEventListener('close', () => {
      dialogo.remove();
      resolver(registrada);
    }, { once: true });

    formulario.addEventListener('submit', async (evento) => {
      evento.preventDefault();
      if (guardando || !formulario.reportValidity()) return;
      const datos = {
        cod_emergencia: campos.codigo.value.trim(),
        tipo_desastre: campos.tipo.value.trim(),
        ubicacion: campos.ubicacion.value.trim(),
        fecha_hora_ocurrencia: campos.fecha.value,
        descripcion: campos.descripcion.value.trim()
      };
      guardando = true;
      formulario.querySelector('fieldset').disabled = true;
      guardar.textContent = 'Guardando…';
      error.hidden = true;
      try {
        const respuesta = await fetch('/api/emergencias', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
          signal: AbortSignal.timeout(15000)
        });
        const resultado = await respuesta.json();
        if (respuesta.status === 401) {
          window.location.replace('/login.html');
          throw new Error('Tu sesión terminó. Inicia sesión nuevamente.');
        }
        if (!respuesta.ok) throw new Error(resultado.error || 'No se pudo registrar la emergencia.');
        registrada = resultado.emergencia;
        dialogo.close();
      } catch (fallo) {
        error.textContent = fallo.name === 'TimeoutError' || fallo instanceof TypeError
          ? 'No se pudo confirmar el registro. Comprueba la conexión y actualiza las emergencias antes de reintentar.'
          : fallo.message;
        error.hidden = false;
      } finally {
        guardando = false;
        formulario.querySelector('fieldset').disabled = false;
        guardar.textContent = 'Guardar emergencia';
      }
    });

    document.body.append(dialogo);
    dialogo.showModal();
  });
}
