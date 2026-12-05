import { Router } from 'express';
import { pool } from '../db.js';

const router = Router();

const consultaSolicitudes = `
  SELECT
    sa.cod_solicitud,
    sa.fecha_hora_registro,
    sa.descripcion_necesidad,
    sa.prioridad,
    sa.estado_atencion,
    sa.cod_emergencia,
    em.tipo_desastre,
    em.ubicacion,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'cod_suministro', s.cod_suministro,
            'nombre', s.nombre,
            'unidad_medida', s.unidad_medida,
            'cantidad_solicitada', ds.cantidad_solicitada
          )
          ORDER BY s.cod_suministro
        )
        FROM detalle_solicitud ds
        JOIN suministro s
          ON s.cod_suministro = ds.cod_suministro
        WHERE ds.cod_solicitud = sa.cod_solicitud
      ),
      '[]'::jsonb
    ) AS detalles
  FROM solicitud_ayuda sa
  JOIN emergencia em
    ON em.cod_emergencia = sa.cod_emergencia
`;

function validarCodigo(codigo) {
  if (
    typeof codigo !== 'string' ||
    codigo.trim() === '' ||
    codigo.trim().length > 20
  ) {
    const error = new Error('El código debe tener entre 1 y 20 caracteres.');
    error.status = 400;
    throw error;
  }

  return codigo.trim();
}

function validarDatos(body) {
  const campos = [
    'cod_emergencia',
    'descripcion_necesidad',
    'prioridad'
  ];

  for (const campo of campos) {
    if (
      typeof body?.[campo] !== 'string' ||
      body[campo].trim() === ''
    ) {
      const error = new Error(`Debe completar el campo ${campo}.`);
      error.status = 400;
      throw error;
    }
  }

  validarCodigo(body.cod_emergencia);

  if (!Array.isArray(body.detalles)) {
    const error = new Error('Detalles debe ser un arreglo JSON.');
    error.status = 400;
    throw error;
  }

  return [
    body.cod_emergencia.trim(),
    body.descripcion_necesidad.trim(),
    body.prioridad.trim(),
    JSON.stringify(body.detalles)
  ];
}

// Listar las 100 solicitudes más recientes.
router.get('/', async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      ${consultaSolicitudes}
      ORDER BY sa.fecha_hora_registro DESC, sa.cod_solicitud
      LIMIT 100
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Consultar una solicitud con su emergencia y suministros.
router.get('/:codigo', async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.params.codigo);

    const resultado = await pool.query(`
      ${consultaSolicitudes}
      WHERE sa.cod_solicitud = $1
    `, [codigo]);

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        error: 'La solicitud no existe.'
      });
    }

    res.json(resultado.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Registrar la solicitud y sus detalles.
router.post('/', async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.body?.cod_solicitud);
    const datos = validarDatos(req.body);

    const resultado = await pool.query(`
      SELECT registrar_solicitud(
        $1::varchar,
        $2::varchar,
        $3::varchar,
        $4::varchar,
        $5::jsonb
      ) AS cod_solicitud
    `, [codigo, ...datos]);

    res.status(201).json({
      mensaje: 'Solicitud registrada correctamente.',
      cod_solicitud: resultado.rows[0].cod_solicitud
    });
  } catch (error) {
    next(error);
  }
});

// Reemplazar los datos editables y la lista de suministros.
router.put('/:codigo', async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.params.codigo);
    const datos = validarDatos(req.body);

    const resultado = await pool.query(`
      SELECT editar_solicitud(
        $1::varchar,
        $2::varchar,
        $3::varchar,
        $4::varchar,
        $5::jsonb
      ) AS cod_solicitud
    `, [codigo, ...datos]);

    res.json({
      mensaje: 'Solicitud editada correctamente.',
      cod_solicitud: resultado.rows[0].cod_solicitud
    });
  } catch (error) {
    next(error);
  }
});

// Eliminar según las reglas definidas en PostgreSQL.
router.delete('/:codigo', async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.params.codigo);

    const resultado = await pool.query(`
      SELECT eliminar_solicitud($1::varchar) AS cod_solicitud
    `, [codigo]);

    res.json({
      mensaje: 'Solicitud eliminada correctamente.',
      cod_solicitud: resultado.rows[0].cod_solicitud
    });
  } catch (error) {
    next(error);
  }
});

router.use((error, req, res, next) => {
  if (error.status === 400) {
    return res.status(400).json({ error: error.message });
  }

  if (error.code === '23505') {
    return res.status(409).json({
      error: 'Ya existe un registro con esos datos.',
      restriccion: error.constraint
    });
  }

  if (error.code === '23503') {
    return res.status(409).json({
      error: 'La operación entra en conflicto con registros relacionados.',
      restriccion: error.constraint
    });
  }

  if (error.code === '23514' || error.code === '23502') {
    return res.status(422).json({
      error: 'Los datos incumplen una restricción de la base.',
      restriccion: error.constraint
    });
  }

  if (error.code === 'P0001') {
    return res.status(422).json({ error: error.message });
  }

  if (['22001', '22P02', '22003'].includes(error.code)) {
    return res.status(400).json({
      error: 'Algún dato tiene un formato, longitud o valor inválido.'
    });
  }

  next(error);
});

export default router;
