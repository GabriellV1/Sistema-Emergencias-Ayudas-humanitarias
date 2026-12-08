import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

function validarCodigo(valor, campo) {
  if (
    typeof valor !== "string" ||
    valor.trim() === "" ||
    valor.trim().length > 20
  ) {
    const error = new Error(`${campo} debe tener entre 1 y 20 caracteres.`);
    error.status = 400;
    throw error;
  }

  return valor.trim();
}

// Disponibilidad calculada según integrantes y asignaciones abiertas.
router.get("/", async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      WITH resumen AS (
        SELECT
          b.cod_brigada,
          b.nombre,
          b.especialidad,
          b.estado_operativo,
          (
            SELECT COUNT(DISTINCT m.cod_personal)
            FROM membresia m
            WHERE m.cod_brigada = b.cod_brigada
              AND m.activa
              AND m.fecha_ingreso <= CURRENT_DATE
              AND (
                m.fecha_salida IS NULL
                OR m.fecha_salida >= CURRENT_DATE
              )
          ) AS integrantes_activos,
          EXISTS (
            SELECT 1
            FROM asignacion a
            WHERE a.cod_brigada = b.cod_brigada
              AND a.fecha_hora_finalizacion IS NULL
          ) AS tiene_asignacion_abierta
        FROM brigada b
      )
      SELECT
        *,
        (
          estado_operativo = 'operativa'
          AND integrantes_activos > 0
          AND NOT tiene_asignacion_abierta
        ) AS disponible
      FROM resumen
      ORDER BY nombre, cod_brigada
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Información de integrantes para la consulta interna, sin documento ni teléfono.
router.get("/integrantes", async (req, res, next) => {
  try {
    const r =
      await pool.query(`SELECT m.cod_membresia,m.cod_brigada,m.cod_personal,m.fecha_ingreso,m.fecha_salida,m.activa,
    p.nombre_completo,p.especialidad,
    (m.activa AND m.fecha_ingreso<=CURRENT_DATE AND (m.fecha_salida IS NULL OR m.fecha_salida>=CURRENT_DATE)) AS vigente
    FROM membresia m JOIN personal p USING(cod_personal) ORDER BY p.nombre_completo,m.fecha_ingreso DESC`);
    res.json(r.rows);
  } catch (error) {
    next(error);
  }
});

// Consultar las últimas 500 asignaciones.
router.get("/asignaciones", async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        a.cod_asignacion,
        a.cod_solicitud,
        a.cod_brigada,
        b.nombre AS brigada,
        b.especialidad,
        a.fecha_hora_asignacion,
        a.estado_atencion,
        a.fecha_hora_finalizacion,
        sa.prioridad,
        sa.descripcion_necesidad,
        em.cod_emergencia,
        em.tipo_desastre,
        em.ubicacion
      FROM asignacion a
      JOIN brigada b
        ON b.cod_brigada = a.cod_brigada
      JOIN solicitud_ayuda sa
        ON sa.cod_solicitud = a.cod_solicitud
      JOIN emergencia em
        ON em.cod_emergencia = sa.cod_emergencia
      ORDER BY a.fecha_hora_asignacion DESC, a.cod_asignacion
      LIMIT 500
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Asignar una brigada disponible.
router.post("/asignaciones", async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.body?.cod_asignacion, "cod_asignacion");

    const solicitud = validarCodigo(req.body?.cod_solicitud, "cod_solicitud");

    const brigada = validarCodigo(req.body?.cod_brigada, "cod_brigada");

    const resultado = await pool.query(
      `
      SELECT asignar_brigada(
        $1::varchar,
        $2::varchar,
        $3::varchar
      ) AS cod_asignacion
    `,
      [codigo, solicitud, brigada],
    );

    res.status(201).json({
      mensaje: "Brigada asignada correctamente.",
      cod_asignacion: resultado.rows[0].cod_asignacion,
    });
  } catch (error) {
    next(error);
  }
});

// Finalizar una asignación y liberar la brigada.
router.patch("/asignaciones/:codigo/finalizar", async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.params.codigo, "cod_asignacion");

    const resultado = await pool.query(
      `
      SELECT finalizar_asignacion(
        $1::varchar
      ) AS cod_asignacion
    `,
      [codigo],
    );

    res.json({
      mensaje: "Asignación finalizada correctamente.",
      cod_asignacion: resultado.rows[0].cod_asignacion,
    });
  } catch (error) {
    next(error);
  }
});

router.use((error, req, res, next) => {
  if (error.status === 400) {
    return res.status(400).json({
      error: error.message,
    });
  }

  if (error.code === "23505") {
    return res.status(409).json({
      error:
        "El código está duplicado o la brigada ya tiene una asignación abierta.",
      restriccion: error.constraint,
    });
  }

  if (error.code === "23503") {
    return res.status(409).json({
      error: "La solicitud o brigada indicada no existe.",
    });
  }

  if (error.code === "P0001") {
    return res.status(422).json({
      error: error.message,
    });
  }

  if (["23514", "23502"].includes(error.code)) {
    return res.status(422).json({
      error: "Los datos incumplen las restricciones de la asignación.",
      restriccion: error.constraint,
    });
  }

  if (["22001", "22P02"].includes(error.code)) {
    return res.status(400).json({
      error: "Algún código tiene un formato o longitud inválidos.",
    });
  }

  next(error);
});

export default router;
