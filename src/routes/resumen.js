import { Router } from "express";
import { pool } from "../db.js";
import { ruta } from "../http.js";
const router = Router();
router.get(
  "/",
  ruta(async (req, res) => {
    const r = await pool.query(`SELECT
 (SELECT COUNT(*)::int FROM emergencia WHERE estado_atencion NOT IN ('atendida','cancelada')) AS emergencias_activas,
 (SELECT COUNT(*)::int FROM emergencia) AS emergencias_total,
 (SELECT COUNT(*)::int FROM solicitud_ayuda WHERE estado_atencion='pendiente') AS solicitudes_pendientes,
 (SELECT COUNT(*)::int FROM solicitud_ayuda WHERE estado_atencion='en atención') AS solicitudes_en_atencion,
 (SELECT COUNT(*)::int FROM solicitud_ayuda WHERE estado_atencion='atendida') AS solicitudes_atendidas,
 (SELECT COUNT(*)::int FROM solicitud_ayuda) AS solicitudes_total,
 (SELECT COUNT(*)::int FROM brigada) AS brigadas_total,
 (SELECT COUNT(*)::int FROM brigada b WHERE b.estado_operativo='operativa'
 AND NOT EXISTS(SELECT 1 FROM asignacion a WHERE a.cod_brigada=b.cod_brigada AND a.fecha_hora_finalizacion IS NULL)
 AND EXISTS(SELECT 1 FROM membresia m WHERE m.cod_brigada=b.cod_brigada AND m.activa AND m.fecha_ingreso<=CURRENT_DATE AND (m.fecha_salida IS NULL OR m.fecha_salida>=CURRENT_DATE))) AS brigadas_disponibles,
 (SELECT COUNT(DISTINCT cod_brigada)::int FROM asignacion WHERE fecha_hora_finalizacion IS NULL) AS brigadas_ocupadas,
 (SELECT COUNT(*)::int FROM vista_necesidades_pendientes) AS necesidades_pendientes,
 (SELECT COUNT(*)::int FROM emergencia WHERE latitud IS NULL) AS emergencias_sin_ubicacion`);
    const entregas =
      await pool.query(`SELECT e.cod_entrega,e.cod_solicitud,e.fecha_hora,a.nombre AS almacen,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('nombre',s.nombre,'unidad_medida',s.unidad_medida,'cantidad_entregada',d.cantidad_entregada)) FROM detalle_entrega d JOIN suministro s USING(cod_suministro) WHERE d.cod_entrega=e.cod_entrega),'[]'::jsonb) AS detalles
 FROM entrega e JOIN almacen a USING(cod_almacen) ORDER BY e.fecha_hora DESC,e.cod_entrega LIMIT 5`);
    res.json({
      ...r.rows[0],
      ultimas_entregas: entregas.rows,
      actualizado_en: new Date().toISOString(),
    });
  }),
);
export default router;
