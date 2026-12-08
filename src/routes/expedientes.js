import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

function validarCodigo(codigo) {
  if (
    typeof codigo !== "string" ||
    codigo.trim() === "" ||
    codigo.trim().length > 20
  ) {
    const error = new Error("El código de solicitud no es válido.");
    error.status = 400;
    throw error;
  }

  return codigo.trim();
}

// Listar expedientes y filtrar propiedades internas del JSONB.
router.get("/", async (req, res, next) => {
  try {
    const tipo = req.query.tipo_desastre;
    const prioridad = req.query.prioridad;
    const rescate = req.query.requiere_rescate;
    if (rescate !== undefined && !["true", "false"].includes(rescate))
      return res.status(400).json({ error: "Filtro de rescate inválido." });

    if (
      tipo !== undefined &&
      (typeof tipo !== "string" ||
        tipo.trim() === "" ||
        tipo.trim().length > 60)
    ) {
      return res.status(400).json({
        error: "El tipo de desastre no es válido.",
      });
    }

    if (
      prioridad !== undefined &&
      !["baja", "media", "alta"].includes(prioridad)
    ) {
      return res.status(400).json({
        error: "La prioridad debe ser baja, media o alta.",
      });
    }

    const resultado = await pool.query(
      `
      SELECT
        cod_solicitud,
        documento,
        actualizado_en
      FROM expediente_solicitud
      WHERE (
        $1::text IS NULL
        OR documento -> 'emergencia' ->> 'tipo_desastre' = $1
      )
      AND (
        $2::text IS NULL
        OR documento ->> 'prioridad' = $2
      )
      AND ($3::text IS NULL OR documento -> 'evaluacion' ->> 'requiere_rescate' = $3)
      ORDER BY actualizado_en DESC, cod_solicitud
      LIMIT 500
    `,
      [tipo?.trim() ?? null, prioridad ?? null, rescate ?? null],
    );

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Consultar un expediente guardado.
router.get("/:codigo", async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.params.codigo);

    const resultado = await pool.query(
      `
      SELECT
        cod_solicitud,
        documento,
        actualizado_en
      FROM expediente_solicitud
      WHERE cod_solicitud = $1
    `,
      [codigo],
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        error: "La solicitud no tiene un expediente generado.",
      });
    }

    res.json(resultado.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Generar o reemplazar el expediente con la evaluación enviada.
router.put("/:codigo", async (req, res, next) => {
  try {
    const codigo = validarCodigo(req.params.codigo);
    const evaluacion = req.body?.evaluacion;

    if (
      evaluacion === null ||
      typeof evaluacion !== "object" ||
      Array.isArray(evaluacion)
    ) {
      return res.status(400).json({
        error: "Debe enviar evaluacion como un objeto JSON.",
      });
    }

    if (
      evaluacion.familias_afectadas !== undefined &&
      (!Number.isInteger(evaluacion.familias_afectadas) ||
        evaluacion.familias_afectadas < 0)
    )
      return res
        .status(400)
        .json({
          error: "Las familias afectadas deben ser un entero no negativo.",
        });
    if (
      evaluacion.requiere_rescate !== undefined &&
      typeof evaluacion.requiere_rescate !== "boolean"
    )
      return res
        .status(400)
        .json({ error: "La necesidad de rescate debe ser un valor booleano." });
    const resultado = await pool.query(
      `
      SELECT generar_expediente_solicitud(
        sa.cod_solicitud,
        $2::jsonb
      ) AS documento
      FROM solicitud_ayuda sa
      WHERE sa.cod_solicitud = $1
    `,
      [codigo, JSON.stringify(evaluacion)],
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        error: "La solicitud no existe.",
      });
    }

    res.json({
      mensaje: "Expediente generado correctamente.",
      documento: resultado.rows[0].documento,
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

  if (error.code === "P0001") {
    return res.status(422).json({
      error: error.message,
    });
  }

  next(error);
});

export default router;
