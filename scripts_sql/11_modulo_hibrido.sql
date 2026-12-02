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
