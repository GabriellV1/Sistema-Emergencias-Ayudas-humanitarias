-- Una brigada solo puede tener una asignacion abierta.
CREATE UNIQUE INDEX uk_brigada_asignacion_abierta
ON asignacion (cod_brigada)
WHERE fecha_hora_finalizacion IS NULL;

-- Asignar una brigada a una solicitud.
CREATE OR REPLACE FUNCTION asignar_brigada(
    p_cod_asignacion VARCHAR,
    p_cod_solicitud VARCHAR,
    p_cod_brigada VARCHAR
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_estado_solicitud VARCHAR;
    v_fecha_solicitud TIMESTAMP;
    v_estado_brigada VARCHAR;
    v_fecha TIMESTAMP;
BEGIN
    IF p_cod_asignacion IS NULL
       OR BTRIM(p_cod_asignacion) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de asignacion.';
    END IF;

    IF p_cod_solicitud IS NULL
       OR BTRIM(p_cod_solicitud) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de solicitud.';
    END IF;

    IF p_cod_brigada IS NULL
       OR BTRIM(p_cod_brigada) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de brigada.';
    END IF;

    -- Bloquear y comprobar la solicitud.
    SELECT estado_atencion, fecha_hora_registro
    INTO v_estado_solicitud, v_fecha_solicitud
    FROM solicitud_ayuda
    WHERE cod_solicitud = BTRIM(p_cod_solicitud)
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La solicitud no existe.';
    END IF;

    IF v_estado_solicitud IN ('atendida', 'cancelada') THEN
        RAISE EXCEPTION 'La solicitud ya esta cerrada.';
    END IF;

    -- Bloquear y comprobar la brigada.
    SELECT estado_operativo
    INTO v_estado_brigada
    FROM brigada
    WHERE cod_brigada = BTRIM(p_cod_brigada)
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La brigada no existe.';
    END IF;

    IF v_estado_brigada <> 'operativa' THEN
        RAISE EXCEPTION 'La brigada no esta operativa.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM asignacion
        WHERE cod_brigada = BTRIM(p_cod_brigada)
          AND fecha_hora_finalizacion IS NULL
    ) THEN
        RAISE EXCEPTION
            'La brigada tiene una asignacion abierta.';
    END IF;

    v_fecha := CLOCK_TIMESTAMP()::TIMESTAMP;

    IF v_fecha < v_fecha_solicitud THEN
        RAISE EXCEPTION
            'La solicitud tiene una fecha futura.';
    END IF;

    -- Exigir al menos un integrante vigente.
    IF NOT EXISTS (
        SELECT 1
        FROM membresia
        WHERE cod_brigada = BTRIM(p_cod_brigada)
          AND fecha_ingreso <= v_fecha::DATE
          AND (
              fecha_salida IS NULL
              OR fecha_salida >= v_fecha::DATE
          )
    ) THEN
        RAISE EXCEPTION
            'La brigada no tiene integrantes vigentes.';
    END IF;

    INSERT INTO asignacion (
        cod_asignacion,
        cod_solicitud,
        cod_brigada,
        fecha_hora_asignacion,
        estado_atencion
    )
    VALUES (
        BTRIM(p_cod_asignacion),
        BTRIM(p_cod_solicitud),
        BTRIM(p_cod_brigada),
        v_fecha,
        'asignada'
    );

    UPDATE solicitud_ayuda
    SET estado_atencion = 'en atención'
    WHERE cod_solicitud = BTRIM(p_cod_solicitud);

    RETURN BTRIM(p_cod_asignacion);
END;
$$;

-- Finalizar una asignacion.
CREATE OR REPLACE FUNCTION finalizar_asignacion(
    p_cod_asignacion VARCHAR
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_solicitud VARCHAR(20);
    v_fecha_asignacion TIMESTAMP;
    v_fecha_finalizacion TIMESTAMP;
    v_fecha TIMESTAMP;
BEGIN
    IF p_cod_asignacion IS NULL
       OR BTRIM(p_cod_asignacion) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de asignacion.';
    END IF;

    SELECT cod_solicitud
    INTO v_cod_solicitud
    FROM asignacion
    WHERE cod_asignacion = BTRIM(p_cod_asignacion);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La asignacion no existe.';
    END IF;

    PERFORM 1
    FROM solicitud_ayuda
    WHERE cod_solicitud = v_cod_solicitud
    FOR UPDATE;

    SELECT
        fecha_hora_asignacion,
        fecha_hora_finalizacion
    INTO
        v_fecha_asignacion,
        v_fecha_finalizacion
    FROM asignacion
    WHERE cod_asignacion = BTRIM(p_cod_asignacion)
      AND cod_solicitud = v_cod_solicitud
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'La asignacion cambio; vuelva a consultar.';
    END IF;

    IF v_fecha_finalizacion IS NOT NULL THEN
        RAISE EXCEPTION
            'La asignacion ya esta finalizada.';
    END IF;

    v_fecha := CLOCK_TIMESTAMP()::TIMESTAMP;

    IF v_fecha < v_fecha_asignacion THEN
        RAISE EXCEPTION
            'La finalizacion no puede ser anterior a la asignacion.';
    END IF;

    UPDATE asignacion
    SET fecha_hora_finalizacion = v_fecha,
        estado_atencion = 'finalizada'
    WHERE cod_asignacion = BTRIM(p_cod_asignacion);

    RETURN BTRIM(p_cod_asignacion);
END;
$$;

CREATE UNIQUE INDEX uk_brigada_asignacion_abierta
ON asignacion (cod_brigada)
WHERE fecha_hora_finalizacion IS NULL;


CREATE OR REPLACE FUNCTION asignar_brigada(
    p_cod_asignacion VARCHAR,
    p_cod_solicitud VARCHAR,
    p_cod_brigada VARCHAR
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_estado_solicitud VARCHAR;
    v_fecha_solicitud TIMESTAMP;
    v_estado_brigada VARCHAR;
    v_fecha TIMESTAMP;
BEGIN
    IF p_cod_asignacion IS NULL
       OR BTRIM(p_cod_asignacion) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de asignacion.';
    END IF;

    IF p_cod_solicitud IS NULL
       OR BTRIM(p_cod_solicitud) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de solicitud.';
    END IF;

    IF p_cod_brigada IS NULL
       OR BTRIM(p_cod_brigada) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de brigada.';
    END IF;

 
    SELECT estado_atencion, fecha_hora_registro
    INTO v_estado_solicitud, v_fecha_solicitud
    FROM solicitud_ayuda
    WHERE cod_solicitud = BTRIM(p_cod_solicitud)
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La solicitud no existe.';
    END IF;

    IF v_estado_solicitud IN ('atendida', 'cancelada') THEN
        RAISE EXCEPTION 'La solicitud ya esta cerrada.';
    END IF;

   
    SELECT estado_operativo
    INTO v_estado_brigada
    FROM brigada
    WHERE cod_brigada = BTRIM(p_cod_brigada)
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La brigada no existe.';
    END IF;

    IF v_estado_brigada <> 'operativa' THEN
        RAISE EXCEPTION 'La brigada no esta operativa.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM asignacion
        WHERE cod_brigada = BTRIM(p_cod_brigada)
          AND fecha_hora_finalizacion IS NULL
    ) THEN
        RAISE EXCEPTION
            'La brigada tiene una asignacion abierta.';
    END IF;

    v_fecha := CLOCK_TIMESTAMP()::TIMESTAMP;

    IF v_fecha < v_fecha_solicitud THEN
        RAISE EXCEPTION
            'La solicitud tiene una fecha futura.';
    END IF;

  
    IF NOT EXISTS (
        SELECT 1
        FROM membresia
        WHERE cod_brigada = BTRIM(p_cod_brigada)
          AND fecha_ingreso <= v_fecha::DATE
          AND (
              fecha_salida IS NULL
              OR fecha_salida >= v_fecha::DATE
          )
    ) THEN
        RAISE EXCEPTION
            'La brigada no tiene integrantes vigentes.';
    END IF;

    INSERT INTO asignacion (
        cod_asignacion,
        cod_solicitud,
        cod_brigada,
        fecha_hora_asignacion,
        estado_atencion
    )
    VALUES (
        BTRIM(p_cod_asignacion),
        BTRIM(p_cod_solicitud),
        BTRIM(p_cod_brigada),
        v_fecha,
        'asignada'
    );

    UPDATE solicitud_ayuda
    SET estado_atencion = 'en atención'
    WHERE cod_solicitud = BTRIM(p_cod_solicitud);

    RETURN BTRIM(p_cod_asignacion);
END;
$$;

-- Finalizar una asignacion.
CREATE OR REPLACE FUNCTION finalizar_asignacion(
    p_cod_asignacion VARCHAR
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_solicitud VARCHAR(20);
    v_fecha_asignacion TIMESTAMP;
    v_fecha_finalizacion TIMESTAMP;
    v_fecha TIMESTAMP;
BEGIN
    IF p_cod_asignacion IS NULL
       OR BTRIM(p_cod_asignacion) = '' THEN
        RAISE EXCEPTION
            'Debe indicar el codigo de asignacion.';
    END IF;

    SELECT cod_solicitud
    INTO v_cod_solicitud
    FROM asignacion
    WHERE cod_asignacion = BTRIM(p_cod_asignacion);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La asignacion no existe.';
    END IF;

    -- Bloquear primero la solicitud y luego la asignacion.
    PERFORM 1
    FROM solicitud_ayuda
    WHERE cod_solicitud = v_cod_solicitud
    FOR UPDATE;

    SELECT
        fecha_hora_asignacion,
        fecha_hora_finalizacion
    INTO
        v_fecha_asignacion,
        v_fecha_finalizacion
    FROM asignacion
    WHERE cod_asignacion = BTRIM(p_cod_asignacion)
      AND cod_solicitud = v_cod_solicitud
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'La asignacion cambio; vuelva a consultar.';
    END IF;

    IF v_fecha_finalizacion IS NOT NULL THEN
        RAISE EXCEPTION
            'La asignacion ya esta finalizada.';
    END IF;

    v_fecha := CLOCK_TIMESTAMP()::TIMESTAMP;

    IF v_fecha < v_fecha_asignacion THEN
        RAISE EXCEPTION
            'La finalizacion no puede ser anterior a la asignacion.';
    END IF;

    UPDATE asignacion
    SET fecha_hora_finalizacion = v_fecha,
        estado_atencion = 'finalizada'
    WHERE cod_asignacion = BTRIM(p_cod_asignacion);

    RETURN BTRIM(p_cod_asignacion);
END;
$$;
