import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

const columnas = [
  "cod_emergencia",
  "tipo_desastre",
  "ubicacion",
  "cod_suministro",
  "suministro",
  "unidad_medida",
  "total_solicitudes",
  "cantidad_solicitada",
  "cantidad_entregada",
  "cantidad_pendiente",
];

function celdaCSV(valor) {
  let texto = String(valor ?? "");

  // Evitar interpretar textos como fórmulas al abrir el CSV.
  if (typeof valor === "string" && /^\s*[=+\-@]/.test(texto)) {
    texto = `'${texto}`;
  }

  return `"${texto.replaceAll('"', '""')}"`;
}

router.get("/necesidades", async (req, res, next) => {
  try {
    const formato = req.query.formato ?? "json";
    const emergencia = req.query.emergencia;
    const suministro = req.query.suministro;
    if (
      suministro !== undefined &&
      (typeof suministro !== "string" ||
        !suministro.trim() ||
        suministro.length > 20)
    )
      return res.status(400).json({ error: "Suministro inválido." });

    if (!["json", "csv"].includes(formato)) {
      return res.status(400).json({
        error: "El formato debe ser json o csv.",
      });
    }

    if (
      emergencia !== undefined &&
      (typeof emergencia !== "string" ||
        emergencia.trim() === "" ||
        emergencia.trim().length > 20)
    ) {
      return res.status(400).json({
        error: "El código de emergencia no es válido.",
      });
    }

    const resultado = await pool.query(
      `
      SELECT
        cod_emergencia,
        tipo_desastre,
        ubicacion,
        cod_suministro,
        suministro,
        unidad_medida,
        total_solicitudes,
        cantidad_solicitada,
        cantidad_entregada,
        cantidad_pendiente
      FROM vista_necesidades_pendientes
      WHERE (
        $1::varchar IS NULL
        OR cod_emergencia = $1
      )
      AND ($2::varchar IS NULL OR cod_suministro=$2)
      ORDER BY
        cantidad_pendiente DESC,
        cod_emergencia,
        cod_suministro
    `,
      [emergencia?.trim() ?? null, suministro?.trim() ?? null],
    );

    if (formato === "csv") {
      const filas = [
        columnas.map(celdaCSV).join(";"),
        ...resultado.rows.map((fila) =>
          columnas.map((columna) => celdaCSV(fila[columna])).join(";"),
        ),
      ];

      res.attachment("reporte_necesidades.csv");
      res.type("text/csv; charset=utf-8");

      return res.send("\uFEFF" + filas.join("\r\n"));
    }

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
