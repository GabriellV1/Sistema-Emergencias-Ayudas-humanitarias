-- Editar solicitudes que todavía no fueron atendidas.
CREATE OR REPLACE FUNCTION editar_solicitud(
    p_cod_solicitud VARCHAR,
    p_cod_emergencia VARCHAR,
    p_descripcion_necesidad VARCHAR,
    p_prioridad VARCHAR,
    p_detalles JSONB
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_codigo VARCHAR(20);
    v_estado VARCHAR(20);
    v_prioridad VARCHAR(10);
    v_detalle JSONB;
    v_suministro VARCHAR(20);
    v_cantidad NUMERIC;
BEGIN
    IF p_cod_solicitud IS NULL
       OR BTRIM(p_cod_solicitud) = '' THEN
        RAISE EXCEPTION 'Debe indicar el código de la solicitud.';
    END IF;

    v_codigo := BTRIM(p_cod_solicitud);

    SELECT estado_atencion
    INTO v_estado
    FROM solicitud_ayuda
    WHERE cod_solicitud = v_codigo
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La solicitud % no existe.', v_codigo;
    END IF;

    IF v_estado <> 'pendiente' THEN
        RAISE EXCEPTION 'Solo se pueden editar solicitudes pendientes.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM asignacion
        WHERE cod_solicitud = v_codigo
    ) OR EXISTS (
        SELECT 1
        FROM entrega
        WHERE cod_solicitud = v_codigo
    ) THEN
        RAISE EXCEPTION
            'No se puede editar una solicitud con asignaciones o entregas.';
    END IF;

    IF p_cod_emergencia IS NULL
       OR BTRIM(p_cod_emergencia) = '' THEN
        RAISE EXCEPTION 'Debe indicar la emergencia.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM emergencia
        WHERE cod_emergencia = BTRIM(p_cod_emergencia)
    ) THEN
        RAISE EXCEPTION 'La emergencia no existe.';
    END IF;

    IF p_descripcion_necesidad IS NULL
       OR BTRIM(p_descripcion_necesidad) = '' THEN
        RAISE EXCEPTION 'Debe describir la necesidad.';
    END IF;

    IF CHAR_LENGTH(BTRIM(p_descripcion_necesidad)) > 1000 THEN
        RAISE EXCEPTION 'La descripción admite hasta 1000 caracteres.';
    END IF;

    IF p_prioridad IS NULL
       OR LOWER(BTRIM(p_prioridad)) NOT IN ('baja', 'media', 'alta') THEN
        RAISE EXCEPTION 'La prioridad debe ser baja, media o alta.';
    END IF;

    v_prioridad := LOWER(BTRIM(p_prioridad));

    IF p_detalles IS NULL
       OR jsonb_typeof(p_detalles) <> 'array' THEN
        RAISE EXCEPTION 'Los suministros deben enviarse como un arreglo JSON.';
    END IF;

    FOR v_detalle IN
        SELECT value
        FROM jsonb_array_elements(p_detalles)
    LOOP
        IF jsonb_typeof(v_detalle) <> 'object' THEN
            RAISE EXCEPTION 'Cada detalle debe ser un objeto JSON.';
        END IF;

        IF jsonb_typeof(v_detalle -> 'cod_suministro')
           IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION 'Cada detalle debe indicar un código de suministro.';
        END IF;

        IF BTRIM(v_detalle ->> 'cod_suministro') = ''
           OR CHAR_LENGTH(BTRIM(v_detalle ->> 'cod_suministro')) > 20 THEN
            RAISE EXCEPTION 'El código del suministro no es válido.';
        END IF;

        v_suministro := BTRIM(v_detalle ->> 'cod_suministro');

        IF NOT EXISTS (
            SELECT 1
            FROM suministro
            WHERE cod_suministro = v_suministro
        ) THEN
            RAISE EXCEPTION 'El suministro % no existe.', v_suministro;
        END IF;

        IF jsonb_typeof(v_detalle -> 'cantidad_solicitada')
           IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION 'La cantidad solicitada debe ser numérica.';
        END IF;

        v_cantidad := (v_detalle ->> 'cantidad_solicitada')::NUMERIC;

        IF v_cantidad <= 0
           OR v_cantidad >= 1000000000
           OR v_cantidad <> ROUND(v_cantidad, 3) THEN
            RAISE EXCEPTION
                'La cantidad debe ser positiva, menor a mil millones y tener hasta 3 decimales.';
        END IF;
    END LOOP;

    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_detalles) AS d
        GROUP BY BTRIM(d.value ->> 'cod_suministro')
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'No se puede repetir un suministro.';
    END IF;

    UPDATE solicitud_ayuda
    SET cod_emergencia = BTRIM(p_cod_emergencia),
        descripcion_necesidad = BTRIM(p_descripcion_necesidad),
        prioridad = v_prioridad
    WHERE cod_solicitud = v_codigo;

    DELETE FROM detalle_solicitud
    WHERE cod_solicitud = v_codigo;

    INSERT INTO detalle_solicitud (
        cod_solicitud,
        cod_suministro,
        cantidad_solicitada
    )
    SELECT
        v_codigo,
        BTRIM(d.value ->> 'cod_suministro'),
        (d.value ->> 'cantidad_solicitada')::NUMERIC
    FROM jsonb_array_elements(p_detalles) AS d;

    -- El expediente anterior deja de representar la solicitud actual.
    DELETE FROM expediente_solicitud
    WHERE cod_solicitud = v_codigo;

    RETURN v_codigo;
END;
$$;

-- Eliminar solicitudes sin movimientos asociados.
CREATE OR REPLACE FUNCTION eliminar_solicitud(
    p_cod_solicitud VARCHAR
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_codigo VARCHAR(20);
    v_estado VARCHAR(20);
BEGIN
    IF p_cod_solicitud IS NULL
       OR BTRIM(p_cod_solicitud) = '' THEN
        RAISE EXCEPTION 'Debe indicar el código de la solicitud.';
    END IF;

    v_codigo := BTRIM(p_cod_solicitud);

    SELECT estado_atencion
    INTO v_estado
    FROM solicitud_ayuda
    WHERE cod_solicitud = v_codigo
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La solicitud % no existe.', v_codigo;
    END IF;

    IF v_estado <> 'pendiente' THEN
        RAISE EXCEPTION 'Solo se pueden eliminar solicitudes pendientes.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM asignacion
        WHERE cod_solicitud = v_codigo
    ) THEN
        RAISE EXCEPTION
            'No se puede eliminar una solicitud con asignaciones.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM entrega
        WHERE cod_solicitud = v_codigo
    ) THEN
        RAISE EXCEPTION
            'No se puede eliminar una solicitud con entregas.';
    END IF;

    DELETE FROM solicitud_ayuda
    WHERE cod_solicitud = v_codigo;

    RETURN v_codigo;
END;
$$;

