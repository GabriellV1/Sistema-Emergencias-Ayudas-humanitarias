BEGIN;

-- Usuarios que pueden ingresar a la aplicación.
CREATE TABLE usuario_aplicacion (
    id_usuario INTEGER GENERATED ALWAYS AS IDENTITY,
    nombre_usuario VARCHAR(50) NOT NULL,
    nombre_completo VARCHAR(150) NOT NULL,
    password_hash TEXT NOT NULL,
    rol VARCHAR(20) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_usuario_aplicacion
        PRIMARY KEY (id_usuario),

    CONSTRAINT uk_usuario_aplicacion_nombre
        UNIQUE (nombre_usuario),

    CONSTRAINT ck_usuario_aplicacion_nombre
        CHECK (
            nombre_usuario = LOWER(BTRIM(nombre_usuario))
            AND nombre_usuario ~ '^[a-z0-9][a-z0-9_.-]{2,49}$'
        ),

    CONSTRAINT ck_usuario_aplicacion_nombre_completo
        CHECK (BTRIM(nombre_completo) <> ''),

    CONSTRAINT ck_usuario_aplicacion_hash
        CHECK (CHAR_LENGTH(password_hash) >= 60),

    CONSTRAINT ck_usuario_aplicacion_rol
        CHECK (rol IN ('administrador', 'consulta'))
);

COMMIT;
