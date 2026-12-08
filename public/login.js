const formulario = document.querySelector('#login-form');
const boton = document.querySelector('#login-button');
const mensaje = document.querySelector('#login-error');
const password = document.querySelector('#password');

document.querySelector('#show-password').addEventListener('change', (evento) => {
  password.type = evento.target.checked ? 'text' : 'password';
});

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();

  if (!formulario.reportValidity()) {
    return;
  }

  mensaje.hidden = true;
  boton.disabled = true;
  boton.textContent = 'Verificando acceso…';
  formulario.setAttribute('aria-busy', 'true');

  try {
    const respuesta = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        nombre_usuario: formulario.elements.nombre_usuario.value.trim(),
        password: password.value
      }),
      signal: AbortSignal.timeout(15000)
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      mensaje.textContent =
        resultado.error || 'No se pudo iniciar sesión.';
      mensaje.hidden = false;
      return;
    }

    password.value = '';
    window.location.replace('/panel');
  } catch {
    mensaje.textContent =
      'No se pudo conectar con el servidor. Comprueba la conexión e inténtalo nuevamente.';
    mensaje.hidden = false;
  } finally {
    boton.disabled = false;
    boton.textContent = 'Iniciar sesión';
    formulario.setAttribute('aria-busy', 'false');
  }
});
