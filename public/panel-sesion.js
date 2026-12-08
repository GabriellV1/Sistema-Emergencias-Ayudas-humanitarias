async function iniciarPanel() {
  try {
    const respuesta = await fetch('/api/auth/sesion', {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000)
    });

    if (!respuesta.ok) {
      throw new Error('No se pudo comprobar la sesión.');
    }

    const { usuario } = await respuesta.json();

    if (!usuario) {
      window.location.replace('/login.html');
      return;
    }

    const controles = document.createElement('div');

    Object.assign(controles.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      flexWrap: 'wrap'
    });

    const nombre = document.createElement('span');
    nombre.className = 'local-badge';
    nombre.textContent = `${usuario.nombre_usuario} · ${usuario.rol}`;

    const volver = document.createElement('a');
    volver.href = '/';
    volver.className = 'text-link';
    volver.textContent = 'Consulta pública';

    const salir = document.createElement('button');
    salir.type = 'button';
    salir.className = 'button button-secondary';
    salir.textContent = 'Cerrar sesión';

    salir.addEventListener('click', async () => {
      salir.disabled = true;

      try {
        const resultado = await fetch('/api/auth/logout', {
          method: 'POST',
          signal: AbortSignal.timeout(15000)
        });

        if (!resultado.ok) {
          throw new Error('No se pudo cerrar la sesión.');
        }

        window.location.replace('/login.html');
      } catch (error) {
        const aviso = document.querySelector('#error-message');
        aviso.textContent = error.message;
        aviso.hidden = false;
        salir.disabled = false;
      }
    });

    controles.append(nombre, volver, salir);

    const barra = document.querySelector('.topbar');
    barra.querySelector('.local-badge')?.remove();
    barra.append(controles);

    await import('./app.js');
  } catch (error) {
    const aviso = document.querySelector('#error-message');
    aviso.textContent =
      `${error.message} Recarga la página para reintentar.`;
    aviso.hidden = false;

    const contenido = document.querySelector('#content');
    contenido.textContent = 'No se pudo cargar el panel.';
    contenido.setAttribute('aria-busy', 'false');
  }
}

iniciarPanel();
