import express from 'express';
import { pool } from './db.js';
import solicitudesRouter from './routes/solicitudes.js';
import reportesRouter from './routes/reportes.js';
import expedientesRouter from './routes/expedientes.js';
import inventarioRouter from './routes/inventario.js';
import entregasRouter from './routes/entregas.js';
import brigadasRouter from './routes/brigadas.js';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT || 3000);

app.disable('x-powered-by');

app.use(
  express.static(
    fileURLToPath(new URL('../public/', import.meta.url))
  )
); 

app.use(express.json({ limit: '1mb' }));
app.use('/api/solicitudes', solicitudesRouter);
app.use('/api/reportes', reportesRouter);
app.use('/api/expedientes', expedientesRouter);
app.use('/api/inventario', inventarioRouter);
app.use('/api/entregas', entregasRouter);
app.use('/api/brigadas', brigadasRouter);


app.get('/', (req, res) => {
  res.json({
    sistema: 'Sistema de Emergencias y Ayuda Humanitaria',
    estado: 'Servidor funcionando',
    rutas: [
      '/api/salud',
      '/api/emergencias',
      '/api/solicitudes'
    ]
  });
});

app.get('/api/salud', async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        current_database() AS base_datos,
        CURRENT_TIMESTAMP AS fecha_hora
    `);

    res.json({
      estado: 'Conectado a PostgreSQL',
      ...resultado.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/emergencias', async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        cod_emergencia,
        tipo_desastre,
        fecha_hora_ocurrencia,
        ubicacion,
        descripcion,
        estado_atencion
      FROM emergencia
      ORDER BY fecha_hora_ocurrencia DESC, cod_emergencia
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({
    error: 'Ruta no encontrada.'
  });
});

app.use((error, req, res, next) => {
  console.error(error.message);

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'El cuerpo de la solicitud no contiene JSON válido.'
    });
  }

  res.status(500).json({
    error: 'No se pudo completar la operación.'
  });
});

async function iniciar() {
  try {
    await pool.query('SELECT 1');

    const servidor = app.listen(port, '127.0.0.1', () => {
      console.log(`Servidor disponible en http://localhost:${port}`);
      console.log('Conexión con PostgreSQL verificada.');
    });

    servidor.on('error', (error) => {
      console.error('No se pudo iniciar el servidor:', error.message);
      pool.end().finally(() => process.exit(1));
    });
  } catch (error) {
    console.error('No se pudo conectar con PostgreSQL:', error.message);
    await pool.end();
    process.exitCode = 1;
  }
}

iniciar();
