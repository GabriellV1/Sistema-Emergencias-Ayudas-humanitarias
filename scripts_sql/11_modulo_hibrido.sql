-- Expediente documental de una solicitud.
CREATE TABLE expediente_solicitud (
    cod_solicitud VARCHAR(20) PRIMARY KEY,
    documento JSONB NOT NULL,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_expediente_solicitud
        FOREIGN KEY (cod_solicitud)
        REFERENCES solicitud_ayuda (cod_solicitud)
        ON DELETE CASCADE,

    CONSTRAINT ck_expediente_objeto
        CHECK (jsonb_typeof(documento) = 'object'),

    CONSTRAINT ck_expediente_codigo
        CHECK (
            documento ? 'cod_solicitud'
            AND jsonb_typeof(documento -> 'cod_solicitud') = 'string'
            AND documento ->> 'cod_solicitud' = cod_solicitud
        )
);

-- Generar o actualizar el expediente.
CREATE OR REPLACE FUNCTION generar_expediente_solicitud(
    p_cod_solicitud VARCHAR,
    p_evaluacion JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_codigo VARCHAR(20);
    v_documento JSONB;
BEGIN
    IF p_cod_solicitud IS NULL
       OR BTRIM(p_cod_solicitud) = '' THEN
        RAISE EXCEPTION 'Debe indicar el código de la solicitud.';
    END IF;

    IF p_evaluacion IS NULL
       OR jsonb_typeof(p_evaluacion) <> 'object' THEN
        RAISE EXCEPTION 'La evaluación debe ser un objeto JSON.';
    END IF;

    v_codigo := BTRIM(p_cod_solicitud);

    SELECT jsonb_build_object(
        'cod_solicitud', sa.cod_solicitud,
        'fecha_hora_registro', sa.fecha_hora_registro,
        'descripcion_necesidad', sa.descripcion_necesidad,
        'prioridad', sa.prioridad,
        'estado_atencion', sa.estado_atencion,
        'emergencia', jsonb_build_object(
            'cod_emergencia', em.cod_emergencia,
            'tipo_desastre', em.tipo_desastre,
            'ubicacion', em.ubicacion
        ),
        'suministros', COALESCE(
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
            '[]'::JSONB
        ),
        'evaluacion', p_evaluacion
    )
    INTO v_documento
    FROM solicitud_ayuda sa
    JOIN emergencia em
        ON em.cod_emergencia = sa.cod_emergencia
    WHERE sa.cod_solicitud = v_codigo;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La solicitud % no existe.', v_codigo;
    END IF;

    INSERT INTO expediente_solicitud (
        cod_solicitud,
        documento,
        actualizado_en
    )
    VALUES (
        v_codigo,
        v_documento,
        CURRENT_TIMESTAMP
    )
    ON CONFLICT (cod_solicitud)
    DO UPDATE SET
        documento = EXCLUDED.documento,
        actualizado_en = EXCLUDED.actualizado_en;

    RETURN v_documento;
END;
$$;

-- Crear el expediente con datos de evaluación.
SELECT generar_expediente_solicitud(
    'SOL001',
    '{
        "familias_afectadas": 25,
        "requiere_rescate": true,
        "acceso": {
            "estado": "restringido",
            "observacion": "Ingreso de vehículos por vía alterna."
        }
    }'::JSONB
);

-- Mostrar el documento completo.
SELECT
    cod_solicitud,
    jsonb_pretty(documento) AS expediente,
    actualizado_en
FROM expediente_solicitud
WHERE cod_solicitud = 'SOL001';

-- Filtrar una propiedad interna de la emergencia.
SELECT
    cod_solicitud,
    documento ->> 'prioridad' AS prioridad,
    documento -> 'emergencia' ->> 'tipo_desastre' AS tipo_desastre,
    documento -> 'emergencia' ->> 'ubicacion' AS ubicacion
FROM expediente_solicitud
WHERE documento -> 'emergencia' ->> 'tipo_desastre' = 'Sismo'
ORDER BY cod_solicitud;

-- Filtrar una propiedad interna de la evaluación.
SELECT
    cod_solicitud,
    documento -> 'evaluacion' -> 'acceso' ->> 'estado'
        AS estado_acceso,
    documento -> 'evaluacion' ->> 'familias_afectadas'
        AS familias_afectadas
FROM expediente_solicitud
WHERE documento @> '{
    "evaluacion": {
        "requiere_rescate": true
    }
}'::JSONB
ORDER BY cod_solicitud;
