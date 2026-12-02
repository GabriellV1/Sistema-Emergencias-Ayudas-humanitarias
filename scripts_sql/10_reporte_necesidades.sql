-- Necesidades pendientes por emergencia y suministro.
CREATE OR REPLACE VIEW vista_necesidades_pendientes AS
WITH entregado AS (
    SELECT
        e.cod_solicitud,
        de.cod_suministro,
        SUM(de.cantidad_entregada) AS total_entregado
    FROM entrega e
    JOIN detalle_entrega de
        ON e.cod_entrega = de.cod_entrega
    GROUP BY
        e.cod_solicitud,
        de.cod_suministro
)
SELECT
    em.cod_emergencia,
    em.tipo_desastre,
    em.ubicacion,
    s.cod_suministro,
    s.nombre AS suministro,
    s.unidad_medida,
    COUNT(DISTINCT sa.cod_solicitud) AS total_solicitudes,
    SUM(ds.cantidad_solicitada) AS cantidad_solicitada,
    SUM(
        COALESCE(en.total_entregado, 0)
    ) AS cantidad_entregada,
    SUM(
        ds.cantidad_solicitada
        - COALESCE(en.total_entregado, 0)
    ) AS cantidad_pendiente
FROM emergencia em
JOIN solicitud_ayuda sa
    ON em.cod_emergencia = sa.cod_emergencia
JOIN detalle_solicitud ds
    ON sa.cod_solicitud = ds.cod_solicitud
JOIN suministro s
    ON ds.cod_suministro = s.cod_suministro
LEFT JOIN entregado en
    ON ds.cod_solicitud = en.cod_solicitud
   AND ds.cod_suministro = en.cod_suministro
WHERE sa.estado_atencion NOT IN ('atendida', 'cancelada')
GROUP BY
    em.cod_emergencia,
    em.tipo_desastre,
    em.ubicacion,
    s.cod_suministro,
    s.nombre,
    s.unidad_medida
HAVING SUM(
    ds.cantidad_solicitada
    - COALESCE(en.total_entregado, 0)
) > 0;


-- Consultar el reporte.
SELECT
    cod_emergencia,
    tipo_desastre,
    ubicacion,
    cod_suministro,
    suministro,
    unidad_medida,
    total_solicitudes,
    cantidad_solicitada,
    cantidad_entregada,
    cantidad_pendiente
FROM vista_necesidades_pendientes
ORDER BY
    cantidad_pendiente DESC,
    cod_emergencia,
    cod_suministro;
