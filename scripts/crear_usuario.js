import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { pool } from '../src/db.js';
import { crearHash } from '../src/seguridad/passwords.js';

async function crearUsuario() {
  let entrada;

  try {
    const argumentos = process.argv.slice(2);

    if (argumentos.length !== 3) {
      throw new Error(
        'Uso: node --env-file=.env scripts/crear_usuario.js usuario "Nombre completo" rol'
      );
    }

    const [usuarioOriginal, nombreOriginal, rol] = argumentos;
    const usuario = usuarioOriginal.trim().toLowerCase();
    const nombre = nombreOriginal.trim();

    if (!/^[a-z0-9][a-z0-9_.-]{2,49}$/.test(usuario)) {
      throw new Error(
        'El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.'
      );
    }

    if (nombre === '' || nombre.length > 150) {
      throw new Error('El nombre debe tener entre 1 y 150 caracteres.');
    }

    if (!['administrador', 'consulta'].includes(rol)) {
      throw new Error('El rol debe ser administrador o consulta.');
    }

    if (!process.stdin.isTTY) {
      throw new Error('Ejecuta este comando directamente desde CMD.');
    }

    // Ocultar lo que se escribe en las preguntas de contraseña.
    const salidaOculta = new Writable({
      write(fragmento, codificacion, terminar) {
        terminar();
      }
    });

    entrada = createInterface({
      input: process.stdin,
      output: salidaOculta,
      terminal: true,
      historySize: 0
    });

    console.log(`Creando cuenta: ${usuario} (${rol})`);
    console.log('La contraseña no se mostrará mientras escribes.');

    process.stdout.write('Contraseña nueva (mínimo 12 caracteres): ');
    const password = await entrada.question('');
    process.stdout.write('\n');

    process.stdout.write('Repite la contraseña: ');
    const confirmacion = await entrada.question('');
    process.stdout.write('\n');

    if (password !== confirmacion) {
      throw new Error('Las contraseñas no coinciden.');
    }

    const hash = await crearHash(password);

    const resultado = await pool.query(`
      INSERT INTO usuario_aplicacion (
        nombre_usuario,
        nombre_completo,
        password_hash,
        rol
      )
      VALUES ($1, $2, $3, $4)
      RETURNING
        id_usuario,
        nombre_usuario,
        nombre_completo,
        rol,
        activo
    `, [usuario, nombre, hash, rol]);

    console.log('Cuenta creada correctamente.');
    console.table(resultado.rows);
  } finally {
    entrada?.close();
    await pool.end();
  }
}

crearUsuario().catch((error) => {
  if (error.code === '23505') {
    console.error('Ese nombre de usuario ya existe. No se modificó la cuenta.');
  } else {
    console.error('No se pudo crear la cuenta:', error.message);
  }

  process.exitCode = 1;
});
