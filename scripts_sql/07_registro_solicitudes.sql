-- Registrar una solicitud con sus suministros.
CREATE OR REPLACE FUNCTION registrar_solicitud(
    p_cod_solicitud VARCHAR,
    p_cod_emergencia VARCHAR,
    p_descripcion_necesidad VARCHAR,
    p_prioridad VARCHAR,
    p_detalles JSONB DEFAULT '[]'::JSONB,
    p_fecha_hora TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)

RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_detalle JSONB;
    v_cod_suministro VARCHAR(20);
    v_cantidad NUMERIC;
    v_prioridad VARCHAR;
    v_total_detalles INTEGER;
    v_suministros_distintos INTEGER;
BEGIN
    -- Validar los datos de la solicitud.
    IF p_cod_solicitud IS NULL
       OR BTRIM(p_cod_solicitud) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de la solicitud.';
    END IF;

    IF p_cod_emergencia IS NULL
       OR BTRIM(p_cod_emergencia) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de la emergencia.';
    END IF;

    IF p_descripcion_necesidad IS NULL
       OR BTRIM(p_descripcion_necesidad) = '' THEN
        RAISE EXCEPTION
            'Debe describir la necesidad de ayuda.';
    END IF;

    IF p_fecha_hora IS NULL THEN
        RAISE EXCEPTION
            'Debe indicar la fecha de registro.';
    END IF;

    v_prioridad := LOWER(BTRIM(p_prioridad));

    IF v_prioridad IS NULL
       OR v_prioridad NOT IN ('baja', 'media', 'alta') THEN
        RAISE EXCEPTION
            'La prioridad debe ser baja, media o alta.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM emergencia
        WHERE cod_emergencia = BTRIM(p_cod_emergencia)
    ) THEN
        RAISE EXCEPTION
            'La emergencia % no existe.',
            p_cod_emergencia;
    END IF;

    -- La lista puede estar vacía si solo se requiere intervención.
    IF p_detalles IS NULL
       OR JSONB_TYPEOF(p_detalles) <> 'array' THEN
        RAISE EXCEPTION
            'Los detalles deben ser una lista JSON.';
    END IF;

    -- Validar cada suministro antes de guardar la solicitud.
    FOR v_detalle IN
        SELECT elemento
        FROM JSONB_ARRAY_ELEMENTS(p_detalles)
            AS datos(elemento)
    LOOP
        IF JSONB_TYPEOF(v_detalle)
           IS DISTINCT FROM 'object' THEN
            RAISE EXCEPTION
                'Cada detalle debe ser un objeto JSON.';
        END IF;

        IF JSONB_TYPEOF(v_detalle -> 'cod_suministro')
           IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION
                'Cada detalle debe incluir un codigo de suministro.';
        END IF;

        v_cod_suministro :=
            BTRIM(v_detalle ->> 'cod_suministro');

        IF v_cod_suministro = '' THEN
            RAISE EXCEPTION
                'El codigo del suministro no puede estar vacio.';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM suministro
            WHERE cod_suministro = v_cod_suministro
        ) THEN
            RAISE EXCEPTION
                'El suministro % no existe.',
                v_cod_suministro;
        END IF;

        IF JSONB_TYPEOF(v_detalle -> 'cantidad_solicitada')
           IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION
                'La cantidad solicitada debe ser numerica.';
        END IF;

        v_cantidad :=
            (v_detalle ->> 'cantidad_solicitada')::NUMERIC;

        IF v_cantidad <= 0
           OR v_cantidad >= 1000000000 THEN
            RAISE EXCEPTION
                'La cantidad debe ser positiva y menor que 1000000000.';
        END IF;

        IF v_cantidad <> ROUND(v_cantidad, 3) THEN
            RAISE EXCEPTION
                'La cantidad admite como maximo tres decimales.';
        END IF;
    END LOOP;

    -- Evitar el mismo suministro repetido.

SELECT
        COUNT(*),
        COUNT(
            DISTINCT BTRIM(elemento ->> 'cod_suministro')
        )
    INTO
        v_total_detalles,
        v_suministros_distintos
    FROM JSONB_ARRAY_ELEMENTS(p_detalles)
        AS datos(elemento);

    IF v_total_detalles <> v_suministros_distintos THEN
        RAISE EXCEPTION
            'No repita un suministro dentro de la solicitud.';
    END IF;

    -- Registrar la solicitud.
    INSERT INTO solicitud_ayuda (
        cod_solicitud,
        cod_emergencia,
        fecha_hora_registro,
        descripcion_necesidad,
        prioridad,
        estado_atencion
    )
    VALUES (
        BTRIM(p_cod_solicitud),
        BTRIM(p_cod_emergencia),
        p_fecha_hora,
        BTRIM(p_descripcion_necesidad),
        v_prioridad,
        'pendiente'
    );

    -- Registrar los suministros solicitados.
    FOR v_detalle IN
        SELECT elemento
        FROM JSONB_ARRAY_ELEMENTS(p_detalles)
            AS datos(elemento)
    LOOP
        INSERT INTO detalle_solicitud (
            cod_solicitud,
            cod_suministro,
            cantidad_solicitada
        )
        VALUES (
            BTRIM(p_cod_solicitud),
            BTRIM(v_detalle ->> 'cod_suministro'),
            (v_detalle ->> 'cantidad_solicitada')::NUMERIC
        );
    END LOOP;

    RETURN BTRIM(p_cod_solicitud);
END;
$$;
    
