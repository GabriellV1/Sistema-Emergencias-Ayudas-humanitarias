import { Router } from 'express';
import { pool } from '../db.js';
import { permitirRoles } from '../seguridad/acceso.js';

const router = Router();

function texto(valor, campo, longitud) {
  if (typeof valor !== 'string' || valor.trim() === '' || valor.trim().length > longitud) {
    const error = new Error(`${campo} debe tener entre 1 y ${longitud} caracteres.`);
    error.status = 400;
    throw error;
  }
  return valor.trim();
}

router.post('/', permitirRoles('administrador'), async (req, res, next) => {
  try {
    const datos = req.body;
    const codigo = texto(datos?.cod_emergencia, 'El código', 20);
    const tipo = texto(datos?.tipo_desastre, 'El tipo de emergencia', 60);
    const ubicacion = texto(datos?.ubicacion, 'La ubicación', 250);
    const descripcion = texto(datos?.descripcion, 'La descripción', 1000);
    const fecha = datos?.fecha_hora_ocurrencia;

    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fecha)) {
      return res.status(400).json({ error: 'Indica una fecha y hora válidas, en horario de Arequipa.' });
    }
    const calendario = new Date(`${fecha}:00Z`);
    if (Number.isNaN(calendario.getTime()) || fecha.startsWith('0000') || calendario.toISOString().slice(0, 16) !== fecha) {
      return res.status(400).json({ error: 'La fecha y hora indicadas no son válidas.' });
    }
    if (new Date(`${fecha}:00-05:00`).getTime() > Date.now()) {
      return res.status(400).json({ error: 'La fecha de ocurrencia no puede estar en el futuro.' });
    }

    const resultado = await pool.query(`
      INSERT INTO emergencia (
        cod_emergencia, tipo_desastre, fecha_hora_ocurrencia,
        ubicacion, descripcion, estado_atencion
      )
      VALUES ($1, $2, $3::timestamp, $4, $5, 'registrada')
      RETURNING cod_emergencia, tipo_desastre, fecha_hora_ocurrencia,
                ubicacion, estado_atencion
    `, [codigo, tipo, fecha, ubicacion, descripcion]);

    res.status(201).json({
      mensaje: 'Emergencia registrada correctamente.',
      emergencia: resultado.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

router.use((error, req, res, next) => {
  if (error.status === 400) return res.status(400).json({ error: error.message });
  if (error.code === '23505') {
    return res.status(409).json({ error: 'Ya existe una emergencia con ese código.' });
  }
  if (['22001', '22P02', '22007', '22008', '23514', '23502'].includes(error.code)) {
    return res.status(400).json({ error: 'Revisa los datos: alguno tiene un formato o valor inválido.' });
  }
  next(error);
});

export default router;
