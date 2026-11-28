-- Registrar una solicitud con sus suministros.
CREATE OR REPLACE FUNCTION registrar_solicitud(
    p_cod_solicitud VARCHAR,
    p_cod_emergencia VARCHAR,
    p_descripcion_necesidad VARCHAR,
    p_prioridad VARCHAR,
    p_detalles JSONB DEFAULT '[]'::JSONB,
    p_fecha_hora TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
