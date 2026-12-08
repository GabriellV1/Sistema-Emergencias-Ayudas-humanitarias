import { Router } from 'express';
import { pool } from '../db.js';

const router = Router();

function validarTexto(valor, campo, longitud) {
  if (
    typeof valor !== 'string' ||
    valor.trim() === '' ||
    valor.trim().length > longitud
  ) {
    const error = new Error(
      `${campo} debe tener entre 1 y ${longitud} caracteres.`
    );
    error.status = 400;
    throw error;
  }

  return valor.trim();
}

// Consultar las últimas 100 entregas con sus suministros.
router.get('/', async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        e.cod_entrega,
        e.cod_solicitud,
        e.cod_almacen,
        a.nombre AS almacen,
        e.fecha_hora,
        e.nombre_receptor,
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'cod_suministro', s.cod_suministro,
                'nombre', s.nombre,
                'unidad_medida', s.unidad_medida,
                'cantidad_entregada', de.cantidad_entregada
              )
              ORDER BY s.cod_suministro
            )
            FROM detalle_entrega de
            JOIN suministro s
              ON s.cod_suministro = de.cod_suministro
            WHERE de.cod_entrega = e.cod_entrega
          ),
          '[]'::jsonb
        ) AS detalles
      FROM entrega e
      JOIN almacen a
        ON a.cod_almacen = e.cod_almacen
      ORDER BY e.fecha_hora DESC, e.cod_entrega
      LIMIT 100
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Cantidades solicitadas, entregadas y pendientes.
router.get('/pendientes/:codigo', async (req, res, next) => {
  try {
    const codigo = validarTexto(
      req.params.codigo, 'cod_solicitud', 20
    );

    const solicitud = await pool.query(`
      SELECT cod_solicitud
      FROM solicitud_ayuda
      WHERE cod_solicitud = $1
    `, [codigo]);

    if (solicitud.rowCount === 0) {
      return res.status(404).json({
        error: 'La solicitud no existe.'
      });
    }

    const resultado = await pool.query(`
      WITH entregado AS (
        SELECT
          de.cod_suministro,
          SUM(de.cantidad_entregada) AS cantidad_entregada
        FROM entrega e
        JOIN detalle_entrega de
          ON de.cod_entrega = e.cod_entrega
        WHERE e.cod_solicitud = $1
        GROUP BY de.cod_suministro
      )
      SELECT
        ds.cod_solicitud,
        ds.cod_suministro,
        s.nombre AS suministro,
        s.unidad_medida,
        ds.cantidad_solicitada,
        COALESCE(en.cantidad_entregada, 0) AS cantidad_entregada,
        ds.cantidad_solicitada
          - COALESCE(en.cantidad_entregada, 0)
          AS cantidad_pendiente
      FROM detalle_solicitud ds
      JOIN suministro s
        ON s.cod_suministro = ds.cod_suministro
      LEFT JOIN entregado en
        ON en.cod_suministro = ds.cod_suministro
      WHERE ds.cod_solicitud = $1
      ORDER BY s.nombre, ds.cod_suministro
    `, [codigo]);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// La función SQL registra la entrega y descuenta el stock.
router.post('/', async (req, res, next) => {
  try {
    const datos = req.body;

    const codigo = validarTexto(
      datos?.cod_entrega, 'cod_entrega', 20
    );

    const solicitud = validarTexto(
      datos?.cod_solicitud, 'cod_solicitud', 20
    );

    const almacen = validarTexto(
      datos?.cod_almacen, 'cod_almacen', 20
    );

    const receptor = validarTexto(
      datos?.nombre_receptor, 'nombre_receptor', 150
    );

    if (!Array.isArray(datos.detalles) || datos.detalles.length === 0) {
      return res.status(400).json({
        error: 'Debe indicar al menos un suministro para entregar.'
      });
    }

    for (const detalle of datos.detalles) {
      validarTexto(
        detalle?.cod_suministro, 'cod_suministro', 20
      );

      if (
        typeof detalle?.cantidad_entregada !== 'number' ||
        !Number.isFinite(detalle.cantidad_entregada)
      ) {
        return res.status(400).json({
          error: 'Cada cantidad entregada debe ser un número.'
        });
      }
    }

    const resultado = await pool.query(`
      SELECT registrar_entrega(
        $1::varchar,
        $2::varchar,
        $3::varchar,
        $4::varchar,
        $5::jsonb
      ) AS cod_entrega
    `, [
      codigo,
      solicitud,
      almacen,
      receptor,
      JSON.stringify(datos.detalles)
    ]);

    res.status(201).json({
      mensaje: 'Entrega registrada y stock actualizado.',
      cod_entrega: resultado.rows[0].cod_entrega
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
      error: 'La entrega o alguno de sus detalles está duplicado.',
      restriccion: error.constraint
    });
  }

  if (error.code === '23503') {
    return res.status(409).json({
      error: 'Alguno de los registros relacionados no existe.'
    });
  }

  if (error.code === 'P0001') {
    return res.status(422).json({ error: error.message });
  }

  if (['23514', '23502', '22003'].includes(error.code)) {
    return res.status(422).json({
      error: 'Los datos incumplen las restricciones de la entrega.',
      restriccion: error.constraint
    });
  }

  if (['22001', '22P02'].includes(error.code)) {
    return res.status(400).json({
      error: 'Algún dato tiene un formato o longitud inválidos.'
    });
  }

  next(error);
});

export default router;
