-- Solicitudes pendientes de una emergencia, ordenadas por fecha.
CREATE INDEX IF NOT EXISTS idx_solicitud_emergencia_estado_fecha
ON solicitud_ayuda (
    cod_emergencia,
    estado_atencion,
    fecha_hora_registro DESC
);

-- Solicitudes pendientes de determinada prioridad.
CREATE INDEX IF NOT EXISTS idx_solicitud_estado_prioridad_fecha
ON solicitud_ayuda (
    estado_atencion,
    prioridad,
    fecha_hora_registro DESC
);

ANALYZE solicitud_ayuda;
