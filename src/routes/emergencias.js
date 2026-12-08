import { Router } from "express";
import { pool } from "../db.js";
import { permitirRoles } from "../seguridad/acceso.js";
import {
  ruta,
  texto,
  codigo,
  fechaLocal,
  coordenadas,
  transaccion,
  fallo,
} from "../http.js";
const router = Router();
const interno = permitirRoles("administrador", "consulta");
const admin = permitirRoles("administrador");
const camposPublicos =
  "e.cod_emergencia,e.tipo_desastre,e.fecha_hora_ocurrencia,e.ubicacion,e.descripcion,e.estado_atencion,e.distrito,e.latitud,e.longitud,e.ubicacion_aproximada";
const consulta = `SELECT e.*,
 (SELECT COUNT(*)::int FROM solicitud_ayuda s WHERE s.cod_emergencia=e.cod_emergencia) AS total_solicitudes,
 (SELECT COUNT(*)::int FROM solicitud_ayuda s WHERE s.cod_emergencia=e.cod_emergencia AND s.estado_atencion NOT IN ('atendida','cancelada')) AS solicitudes_abiertas
 FROM emergencia e`;
router.get(
  "/",
  ruta(async (req, res) => {
    const r = await pool.query(
      `SELECT ${camposPublicos} FROM emergencia e ORDER BY e.fecha_hora_ocurrencia DESC,e.cod_emergencia`,
    );
    res.json(r.rows);
  }),
);
router.get(
  "/gestion",
  interno,
  ruta(async (req, res) =>
    res.json(
      (
        await pool.query(
          consulta + " ORDER BY e.fecha_hora_ocurrencia DESC,e.cod_emergencia",
        )
      ).rows,
    ),
  ),
);
router.get(
  "/:codigo",
  interno,
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    const r = await pool.query(consulta + " WHERE e.cod_emergencia=$1", [id]);
    if (!r.rowCount) fallo("La emergencia no existe.", 404);
    const s = await pool.query(
      `SELECT cod_solicitud,descripcion_necesidad,prioridad,estado_atencion,fecha_hora_registro,fecha_hora_cierre,motivo_cierre FROM solicitud_ayuda WHERE cod_emergencia=$1 ORDER BY fecha_hora_registro DESC`,
      [id],
    );
    res.json({ ...r.rows[0], solicitudes: s.rows });
  }),
);
function datos(b) {
  return [
    texto(b?.tipo_desastre, "Tipo de emergencia", 60),
    fechaLocal(b?.fecha_hora_ocurrencia),
    texto(b?.ubicacion, "Ubicación", 250),
    texto(b?.descripcion, "Descripción", 1000),
    texto(b?.distrito, "Distrito", 100, true),
    ...coordenadas(b),
  ];
}
router.post(
  "/",
  admin,
  ruta(async (req, res) => {
    const id = codigo(req.body?.cod_emergencia);
    const d = datos(req.body);
    const r = await pool.query(
      `INSERT INTO emergencia(cod_emergencia,tipo_desastre,fecha_hora_ocurrencia,ubicacion,descripcion,distrito,latitud,longitud,ubicacion_aproximada) VALUES($1,$2,$3::timestamp,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [id, ...d],
    );
    res
      .status(201)
      .json({ mensaje: "Emergencia registrada.", emergencia: r.rows[0] });
  }),
);
router.put(
  "/:codigo",
  admin,
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo),
      d = datos(req.body);
    const fila = await transaccion(async (c) => {
      const r = await c.query(
        "SELECT estado_atencion FROM emergencia WHERE cod_emergencia=$1 FOR UPDATE",
        [id],
      );
      if (!r.rowCount) fallo("La emergencia no existe.", 404);
      if (["atendida", "cancelada"].includes(r.rows[0].estado_atencion))
        fallo("La emergencia está cerrada. Su historial se conserva.", 409);
      const anteriores = await c.query(
        "SELECT 1 FROM solicitud_ayuda WHERE cod_emergencia=$1 AND fecha_hora_registro<$2::timestamp LIMIT 1",
        [id, d[1]],
      );
      if (anteriores.rowCount)
        fallo(
          "La fecha de la emergencia no puede ser posterior a sus solicitudes.",
          422,
        );
      return (
        await c.query(
          `UPDATE emergencia SET tipo_desastre=$2,fecha_hora_ocurrencia=$3::timestamp,ubicacion=$4,descripcion=$5,distrito=$6,latitud=$7,longitud=$8,ubicacion_aproximada=$9 WHERE cod_emergencia=$1 RETURNING *`,
          [id, ...d],
        )
      ).rows[0];
    });
    res.json({ mensaje: "Emergencia actualizada.", emergencia: fila });
  }),
);
router.delete(
  "/:codigo",
  admin,
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    const r = await pool.query(
      `DELETE FROM emergencia e WHERE e.cod_emergencia=$1 AND e.estado_atencion='registrada' AND NOT EXISTS(SELECT 1 FROM solicitud_ayuda s WHERE s.cod_emergencia=e.cod_emergencia) RETURNING cod_emergencia`,
      [id],
    );
    if (!r.rowCount) {
      const existe = await pool.query(
        "SELECT 1 FROM emergencia WHERE cod_emergencia=$1",
        [id],
      );
      if (!existe.rowCount) fallo("La emergencia no existe.", 404);
      fallo(
        "Solo se elimina una emergencia registrada sin solicitudes asociadas. Si ya fue atendida, conserva su historial mediante el cierre.",
        409,
      );
    }
    res.json({ mensaje: "Emergencia eliminada.", cod_emergencia: id });
  }),
);
router.patch(
  "/:codigo/cierre",
  admin,
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    const estado = texto(req.body?.estado, "Estado", 20),
      motivo = texto(req.body?.motivo, "Motivo del cierre", 1000);
    await pool.query(
      "SELECT cerrar_emergencia($1::varchar,$2::varchar,$3::varchar)",
      [id, estado, motivo],
    );
    res.json({ mensaje: "Emergencia cerrada.", cod_emergencia: id });
  }),
);
export default router;
