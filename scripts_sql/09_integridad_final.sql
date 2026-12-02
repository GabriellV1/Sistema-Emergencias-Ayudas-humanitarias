BEGIN;

ALTER TABLE emergencia
ADD CONSTRAINT ck_estado_emergencia
CHECK (
    estado_atencion IN (
        'registrada', 'en atención', 'atendida', 'cancelada'
    )
);

ALTER TABLE solicitud_ayuda
ADD CONSTRAINT ck_estado_solicitud
CHECK (
    estado_atencion IN (
        'pendiente', 'en atención', 'atendida', 'cancelada'
    )
);

ALTER TABLE solicitud_ayuda
ADD CONSTRAINT ck_prioridad_solicitud
CHECK (prioridad IN ('baja', 'media', 'alta'));

ALTER TABLE brigada
ADD CONSTRAINT ck_estado_brigada
CHECK (
    estado_operativo IN ('operativa', 'mantenimiento', 'inactiva')
);

ALTER TABLE asignacion
ADD CONSTRAINT ck_estado_asignacion
CHECK (
    estado_atencion IN ('asignada', 'en ejecución', 'finalizada')
);

-- Una asignacion finalizada debe tener fecha de cierre.
ALTER TABLE asignacion
ADD CONSTRAINT ck_cierre_asignacion
CHECK (
    (estado_atencion = 'finalizada')
    = (fecha_hora_finalizacion IS NOT NULL)
);

COMMIT;

BEGIN;

-- NOT NULL no impide guardar una cadena vacia.
ALTER TABLE solicitud_ayuda
ADD CONSTRAINT ck_necesidad_solicitud
CHECK (BTRIM(descripcion_necesidad) <> '');

-- Complementar las cantidades positivas del archivo 03.
-- El limite tambien excluye el valor especial NaN.
ALTER TABLE detalle_solicitud
ADD CONSTRAINT ck_solicitado_finito
CHECK (cantidad_solicitada < 1000000000);

ALTER TABLE detalle_entrega
ADD CONSTRAINT ck_entregado_finito
CHECK (cantidad_entregada < 1000000000);

ALTER TABLE existencia
ADD CONSTRAINT ck_stock_finito
CHECK (cantidad_disponible < 1000000000);

COMMIT;

BEGIN;

ALTER TABLE detalle_solicitud
DROP CONSTRAINT fk_detalle_solicitud_solicitud;

ALTER TABLE detalle_solicitud
ADD CONSTRAINT fk_detalle_solicitud_solicitud
FOREIGN KEY (cod_solicitud)
REFERENCES solicitud_ayuda (cod_solicitud)
ON DELETE CASCADE;

ALTER TABLE detalle_entrega
DROP CONSTRAINT fk_detalle_entrega_entrega;

ALTER TABLE detalle_entrega
ADD CONSTRAINT fk_detalle_entrega_entrega
FOREIGN KEY (cod_entrega)
REFERENCES entrega (cod_entrega)
ON DELETE CASCADE;

COMMIT;
