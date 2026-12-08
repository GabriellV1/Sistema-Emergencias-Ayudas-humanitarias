import { Router } from "express";
import { pool } from "../db.js";
import { ruta, codigo, texto, fallo } from "../http.js";
const router = Router();
const consulta = `SELECT sa.*,em.tipo_desastre,em.ubicacion,em.distrito,
 EXISTS(SELECT 1 FROM asignacion a WHERE a.cod_solicitud=sa.cod_solicitud) OR EXISTS(SELECT 1 FROM entrega e WHERE e.cod_solicitud=sa.cod_solicitud) AS tiene_movimientos,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('cod_suministro',s.cod_suministro,'nombre',s.nombre,'unidad_medida',s.unidad_medida,'cantidad_solicitada',ds.cantidad_solicitada,
 'cantidad_entregada',COALESCE((SELECT SUM(de.cantidad_entregada) FROM entrega e JOIN detalle_entrega de USING(cod_entrega) WHERE e.cod_solicitud=ds.cod_solicitud AND de.cod_suministro=ds.cod_suministro),0)) ORDER BY s.cod_suministro)
 FROM detalle_solicitud ds JOIN suministro s USING(cod_suministro) WHERE ds.cod_solicitud=sa.cod_solicitud),'[]'::jsonb) AS detalles
 FROM solicitud_ayuda sa JOIN emergencia em USING(cod_emergencia)`;
router.get(
  "/",
  ruta(async (req, res) => {
    const em =
      req.query.emergencia === undefined ? null : codigo(req.query.emergencia);
    const estado =
      req.query.estado === undefined
        ? null
        : texto(req.query.estado, "Estado", 20);
    const q =
      req.query.q === undefined
        ? null
        : "%" + texto(req.query.q, "Búsqueda", 150) + "%";
    res.json(
      (
        await pool.query(
          consulta +
            ` WHERE ($1::varchar IS NULL OR sa.cod_emergencia=$1) AND ($2::varchar IS NULL OR sa.estado_atencion=$2) AND ($3::text IS NULL OR sa.cod_solicitud ILIKE $3 OR sa.descripcion_necesidad ILIKE $3 OR em.ubicacion ILIKE $3) ORDER BY sa.fecha_hora_registro DESC,sa.cod_solicitud LIMIT 500`,
          [em, estado, q],
        )
      ).rows,
    );
  }),
);
router.get(
  "/:codigo",
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    const r = await pool.query(consulta + " WHERE sa.cod_solicitud=$1", [id]);
    if (!r.rowCount) fallo("La solicitud no existe.", 404);
    const asignaciones = await pool.query(
      `SELECT a.*,b.nombre AS brigada FROM asignacion a JOIN brigada b USING(cod_brigada) WHERE a.cod_solicitud=$1 ORDER BY a.fecha_hora_asignacion DESC`,
      [id],
    );
    const entregas = await pool.query(
      `SELECT e.cod_entrega,e.fecha_hora,e.cod_almacen,a.nombre AS almacen,${req.usuario.rol === "administrador" ? "e.nombre_receptor" : "NULL::varchar AS nombre_receptor"},
 COALESCE((SELECT jsonb_agg(jsonb_build_object('nombre',s.nombre,'unidad_medida',s.unidad_medida,'cantidad_entregada',d.cantidad_entregada)) FROM detalle_entrega d JOIN suministro s USING(cod_suministro) WHERE d.cod_entrega=e.cod_entrega),'[]'::jsonb) AS detalles FROM entrega e JOIN almacen a USING(cod_almacen) WHERE e.cod_solicitud=$1 ORDER BY e.fecha_hora DESC`,
      [id],
    );
    res.json({
      ...r.rows[0],
      asignaciones: asignaciones.rows,
      entregas: entregas.rows,
    });
  }),
);
function datos(b) {
  const d = [
    codigo(b?.cod_emergencia),
    texto(b?.descripcion_necesidad, "Necesidad", 1000),
    texto(b?.prioridad, "Prioridad", 10),
  ];
  if (!Array.isArray(b?.detalles))
    fallo("Los suministros deben ser una lista.");
  return [...d, JSON.stringify(b.detalles)];
}
router.post(
  "/",
  ruta(async (req, res) => {
    const id = codigo(req.body?.cod_solicitud);
    await pool.query(
      "SELECT registrar_solicitud($1::varchar,$2::varchar,$3::varchar,$4::varchar,$5::jsonb)",
      [id, ...datos(req.body)],
    );
    res
      .status(201)
      .json({ mensaje: "Solicitud registrada.", cod_solicitud: id });
  }),
);
router.put(
  "/:codigo",
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    await pool.query(
      "SELECT editar_solicitud($1::varchar,$2::varchar,$3::varchar,$4::varchar,$5::jsonb)",
      [id, ...datos(req.body)],
    );
    res.json({ mensaje: "Solicitud actualizada.", cod_solicitud: id });
  }),
);
router.delete(
  "/:codigo",
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    await pool.query("SELECT eliminar_solicitud($1::varchar)", [id]);
    res.json({ mensaje: "Solicitud eliminada.", cod_solicitud: id });
  }),
);
router.patch(
  "/:codigo/cierre",
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    await pool.query(
      "SELECT cerrar_solicitud($1::varchar,$2::varchar,$3::varchar)",
      [
        id,
        texto(req.body?.estado, "Estado", 20),
        texto(req.body?.motivo, "Motivo", 1000),
      ],
    );
    res.json({ mensaje: "Solicitud cerrada.", cod_solicitud: id });
  }),
);
export default router;
