-- Ampliación sobre los archivos 01 al 14. No elimina los datos existentes.
BEGIN;
ALTER TABLE emergencia ADD COLUMN IF NOT EXISTS distrito VARCHAR(100);
ALTER TABLE emergencia ADD COLUMN IF NOT EXISTS latitud NUMERIC(9,6);
ALTER TABLE emergencia ADD COLUMN IF NOT EXISTS longitud NUMERIC(9,6);
ALTER TABLE emergencia ADD COLUMN IF NOT EXISTS ubicacion_aproximada BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE emergencia ADD COLUMN IF NOT EXISTS fecha_hora_cierre TIMESTAMP;
ALTER TABLE emergencia ADD COLUMN IF NOT EXISTS motivo_cierre VARCHAR(1000);
ALTER TABLE solicitud_ayuda ADD COLUMN IF NOT EXISTS fecha_hora_cierre TIMESTAMP;
ALTER TABLE solicitud_ayuda ADD COLUMN IF NOT EXISTS motivo_cierre VARCHAR(1000);
ALTER TABLE membresia ADD COLUMN IF NOT EXISTS activa BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE emergencia DROP CONSTRAINT IF EXISTS ck_emergencia_coordenadas;
ALTER TABLE emergencia ADD CONSTRAINT ck_emergencia_coordenadas CHECK (
    (latitud IS NULL AND longitud IS NULL) OR
    (latitud IS NOT NULL AND longitud IS NOT NULL AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)
);
ALTER TABLE emergencia DROP CONSTRAINT IF EXISTS ck_emergencia_textos;
ALTER TABLE emergencia ADD CONSTRAINT ck_emergencia_textos CHECK (
    BTRIM(tipo_desastre) <> '' AND BTRIM(ubicacion) <> '' AND BTRIM(descripcion) <> ''
);
ALTER TABLE solicitud_ayuda DROP CONSTRAINT IF EXISTS ck_solicitud_datos_cierre;
ALTER TABLE solicitud_ayuda ADD CONSTRAINT ck_solicitud_datos_cierre CHECK (
    (fecha_hora_cierre IS NULL AND motivo_cierre IS NULL) OR
    (fecha_hora_cierre IS NOT NULL AND fecha_hora_cierre >= fecha_hora_registro AND motivo_cierre IS NOT NULL AND BTRIM(motivo_cierre) <> '' AND estado_atencion IN ('atendida','cancelada'))
);
ALTER TABLE emergencia DROP CONSTRAINT IF EXISTS ck_emergencia_datos_cierre;
ALTER TABLE emergencia ADD CONSTRAINT ck_emergencia_datos_cierre CHECK (
    (fecha_hora_cierre IS NULL AND motivo_cierre IS NULL) OR
    (fecha_hora_cierre IS NOT NULL AND fecha_hora_cierre >= fecha_hora_ocurrencia AND motivo_cierre IS NOT NULL AND BTRIM(motivo_cierre) <> '' AND estado_atencion IN ('atendida','cancelada'))
);
CREATE INDEX IF NOT EXISTS idx_membresia_brigada_activa ON membresia(cod_brigada) WHERE activa;
CREATE INDEX IF NOT EXISTS idx_emergencia_estado_fecha ON emergencia(estado_atencion,fecha_hora_ocurrencia DESC);

-- La emergencia se bloquea para impedir solicitudes nuevas durante su cierre.
CREATE OR REPLACE FUNCTION validar_emergencia_solicitud() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE v_estado VARCHAR; v_fecha TIMESTAMP;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.cod_emergencia = OLD.cod_emergencia THEN RETURN NEW; END IF;
    SELECT estado_atencion,fecha_hora_ocurrencia INTO v_estado,v_fecha
    FROM emergencia WHERE cod_emergencia=NEW.cod_emergencia FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'La emergencia no existe.'; END IF;
    IF v_estado IN ('atendida','cancelada') THEN RAISE EXCEPTION 'No se admiten solicitudes en una emergencia cerrada.'; END IF;
    IF NEW.fecha_hora_registro < v_fecha THEN RAISE EXCEPTION 'La solicitud no puede ser anterior a la emergencia.'; END IF;
    RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tr_solicitud_emergencia_abierta ON solicitud_ayuda;
CREATE TRIGGER tr_solicitud_emergencia_abierta BEFORE INSERT OR UPDATE OF cod_emergencia ON solicitud_ayuda
FOR EACH ROW EXECUTE FUNCTION validar_emergencia_solicitud();

-- Protección también cuando se invoca el SQL directamente.
CREATE OR REPLACE FUNCTION validar_movimiento_solicitud() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE v_estado VARCHAR;
BEGIN
    SELECT estado_atencion INTO v_estado FROM solicitud_ayuda
    WHERE cod_solicitud=NEW.cod_solicitud FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'La solicitud no existe.'; END IF;
    IF v_estado IN ('atendida','cancelada') THEN RAISE EXCEPTION 'La solicitud está cerrada y no admite movimientos.'; END IF;
    RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tr_entrega_solicitud_abierta ON entrega;
CREATE TRIGGER tr_entrega_solicitud_abierta BEFORE INSERT ON entrega
FOR EACH ROW EXECUTE FUNCTION validar_movimiento_solicitud();
DROP TRIGGER IF EXISTS tr_asignacion_solicitud_abierta ON asignacion;
CREATE TRIGGER tr_asignacion_solicitud_abierta BEFORE INSERT ON asignacion
FOR EACH ROW EXECUTE FUNCTION validar_movimiento_solicitud();

CREATE OR REPLACE FUNCTION iniciar_atencion_entrega() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    UPDATE solicitud_ayuda SET estado_atencion='en atención'
    WHERE cod_solicitud=NEW.cod_solicitud AND estado_atencion='pendiente';
    RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tr_entrega_inicia_atencion ON entrega;
CREATE TRIGGER tr_entrega_inicia_atencion AFTER INSERT ON entrega
FOR EACH ROW EXECUTE FUNCTION iniciar_atencion_entrega();

CREATE OR REPLACE FUNCTION cerrar_solicitud(p_codigo VARCHAR,p_estado VARCHAR,p_motivo VARCHAR)
RETURNS VARCHAR LANGUAGE plpgsql AS $$
DECLARE v_estado VARCHAR; v_fecha TIMESTAMP;
BEGIN
    IF p_estado IS NULL OR p_estado NOT IN ('atendida','cancelada') THEN RAISE EXCEPTION 'El cierre debe ser atendida o cancelada.'; END IF;
    IF p_motivo IS NULL OR BTRIM(p_motivo)='' OR CHAR_LENGTH(p_motivo)>1000 THEN RAISE EXCEPTION 'Describe el motivo del cierre (hasta 1000 caracteres).'; END IF;
    SELECT estado_atencion,fecha_hora_registro INTO v_estado,v_fecha
    FROM solicitud_ayuda WHERE cod_solicitud=p_codigo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'La solicitud no existe.'; END IF;
    IF v_estado IN ('atendida','cancelada') THEN RAISE EXCEPTION 'La solicitud ya está cerrada.'; END IF;
    IF EXISTS(SELECT 1 FROM asignacion WHERE cod_solicitud=p_codigo AND fecha_hora_finalizacion IS NULL) THEN
        RAISE EXCEPTION 'Finaliza las asignaciones abiertas antes de cerrar la solicitud.';
    END IF;
    IF p_estado='atendida' THEN
        IF EXISTS (
            SELECT 1 FROM detalle_solicitud ds
            WHERE ds.cod_solicitud=p_codigo AND ds.cantidad_solicitada > COALESCE((
                SELECT SUM(de.cantidad_entregada) FROM entrega e JOIN detalle_entrega de USING(cod_entrega)
                WHERE e.cod_solicitud=p_codigo AND de.cod_suministro=ds.cod_suministro
            ),0)
        ) THEN RAISE EXCEPTION 'Todavía hay suministros pendientes de entrega.'; END IF;
        IF NOT EXISTS(SELECT 1 FROM detalle_solicitud WHERE cod_solicitud=p_codigo)
           AND NOT EXISTS(SELECT 1 FROM asignacion WHERE cod_solicitud=p_codigo AND fecha_hora_finalizacion IS NOT NULL) THEN
            RAISE EXCEPTION 'Una solicitud sin suministros requiere al menos una asignación finalizada para acreditar su atención.';
        END IF;
    END IF;
    UPDATE solicitud_ayuda SET estado_atencion=p_estado,
        fecha_hora_cierre=GREATEST(CLOCK_TIMESTAMP()::TIMESTAMP,v_fecha),motivo_cierre=BTRIM(p_motivo)
    WHERE cod_solicitud=p_codigo;
    RETURN p_codigo;
END; $$;

CREATE OR REPLACE FUNCTION cerrar_emergencia(p_codigo VARCHAR,p_estado VARCHAR,p_motivo VARCHAR)
RETURNS VARCHAR LANGUAGE plpgsql AS $$
DECLARE v_estado VARCHAR; v_fecha TIMESTAMP;
BEGIN
    IF p_estado IS NULL OR p_estado NOT IN ('atendida','cancelada') THEN RAISE EXCEPTION 'El cierre debe ser atendida o cancelada.'; END IF;
    IF p_motivo IS NULL OR BTRIM(p_motivo)='' OR CHAR_LENGTH(p_motivo)>1000 THEN RAISE EXCEPTION 'Describe el motivo del cierre (hasta 1000 caracteres).'; END IF;
    SELECT estado_atencion,fecha_hora_ocurrencia INTO v_estado,v_fecha
    FROM emergencia WHERE cod_emergencia=p_codigo FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'La emergencia no existe.'; END IF;
    IF v_estado IN ('atendida','cancelada') THEN RAISE EXCEPTION 'La emergencia ya está cerrada.'; END IF;
    IF EXISTS(SELECT 1 FROM solicitud_ayuda WHERE cod_emergencia=p_codigo AND estado_atencion NOT IN ('atendida','cancelada')) THEN
        RAISE EXCEPTION 'Cierra primero las solicitudes pendientes o en atención de esta emergencia.';
    END IF;
    IF EXISTS(SELECT 1 FROM asignacion a JOIN solicitud_ayuda s USING(cod_solicitud)
              WHERE s.cod_emergencia=p_codigo AND a.fecha_hora_finalizacion IS NULL) THEN
        RAISE EXCEPTION 'La emergencia tiene asignaciones abiertas.';
    END IF;
    IF p_estado='cancelada' AND EXISTS(SELECT 1 FROM solicitud_ayuda WHERE cod_emergencia=p_codigo AND estado_atencion='atendida') THEN
        RAISE EXCEPTION 'Esta emergencia tiene solicitudes atendidas; ciérrala como atendida para conservar ese resultado.';
    END IF;
    UPDATE emergencia SET estado_atencion=p_estado,
        fecha_hora_cierre=GREATEST(CLOCK_TIMESTAMP()::TIMESTAMP,v_fecha),motivo_cierre=BTRIM(p_motivo)
    WHERE cod_emergencia=p_codigo;
    RETURN p_codigo;
END; $$;

-- Una solicitud en atención inicia también la atención de su emergencia.
CREATE OR REPLACE FUNCTION actualizar_atencion_emergencia() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.estado_atencion='en atención' THEN
        UPDATE emergencia SET estado_atencion='en atención'
        WHERE cod_emergencia=NEW.cod_emergencia AND estado_atencion='registrada';
    END IF;
    RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tr_solicitud_inicia_emergencia ON solicitud_ayuda;
CREATE TRIGGER tr_solicitud_inicia_emergencia AFTER INSERT OR UPDATE OF estado_atencion ON solicitud_ayuda
FOR EACH ROW EXECUTE FUNCTION actualizar_atencion_emergencia();

-- Evitar dos membresías activas solapadas para la misma persona y brigada.
CREATE OR REPLACE FUNCTION validar_membresia_activa() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM brigada WHERE cod_brigada=NEW.cod_brigada FOR UPDATE;
    IF NEW.activa AND EXISTS (
        SELECT 1 FROM membresia m WHERE m.cod_brigada=NEW.cod_brigada
        AND m.cod_personal=NEW.cod_personal AND m.cod_membresia<>NEW.cod_membresia AND m.activa
        AND daterange(m.fecha_ingreso,m.fecha_salida,'[]') && daterange(NEW.fecha_ingreso,NEW.fecha_salida,'[]')
    ) THEN RAISE EXCEPTION 'La persona ya tiene una membresía activa en esa brigada durante esas fechas.'; END IF;
    RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tr_membresia_activa ON membresia;
CREATE TRIGGER tr_membresia_activa BEFORE INSERT OR UPDATE ON membresia
FOR EACH ROW EXECUTE FUNCTION validar_membresia_activa();

-- La asignación solo considera membresías activas.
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
          AND activa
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


COMMIT;
