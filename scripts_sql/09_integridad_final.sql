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
