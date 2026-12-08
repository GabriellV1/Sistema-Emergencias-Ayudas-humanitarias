import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

function errorValidacion(mensaje) {
  const error = new Error(mensaje);
  error.status = 400;
  return error;
}

function codigoValido(valor, campo) {
  if (
    typeof valor !== "string" ||
    valor.trim() === "" ||
    valor.trim().length > 20
  ) {
    throw errorValidacion(`${campo} debe tener entre 1 y 20 caracteres.`);
  }

  return valor.trim();
}

function textoOpcional(valor, longitud, campo) {
  if (valor === undefined || valor === null) {
    return null;
  }

  if (typeof valor !== "string" || valor.trim().length > longitud) {
    throw errorValidacion(`El campo ${campo} no es válido.`);
  }

  return valor.trim() || null;
}

// Catálogo para los formularios.
router.get("/suministros", async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        cod_suministro,
        nombre,
        descripcion,
        unidad_medida
      FROM suministro
      ORDER BY nombre, cod_suministro
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

router.get("/almacenes", async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT cod_almacen, nombre, direccion
      FROM almacen
      ORDER BY nombre, cod_almacen
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Stock por almacén y suministro.
router.get("/stock", async (req, res, next) => {
  try {
    const almacen =
      req.query.almacen === undefined
        ? null
        : codigoValido(req.query.almacen, "almacen");

    const resultado = await pool.query(
      `
      SELECT
        ex.cod_almacen,
        a.nombre AS almacen,
        ex.cod_suministro,
        s.nombre AS suministro,
        s.unidad_medida,
        ex.cantidad_disponible
      FROM existencia ex
      JOIN almacen a
        ON a.cod_almacen = ex.cod_almacen
      JOIN suministro s
        ON s.cod_suministro = ex.cod_suministro
      WHERE (
        $1::varchar IS NULL
        OR ex.cod_almacen = $1
      )
      ORDER BY a.nombre, s.nombre, ex.cod_suministro
    `,
      [almacen],
    );

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Historial de los últimos 500 ingresos.
router.get("/ingresos", async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        i.cod_ingreso,
        i.fecha_hora_registro,
        i.cod_almacen,
        a.nombre AS almacen,
        i.cod_suministro,
        s.nombre AS suministro,
        s.unidad_medida,
        i.cantidad_ingresada,
        i.origen,
        i.referencia,
        i.observacion
      FROM ingreso_suministro i
      JOIN almacen a
        ON a.cod_almacen = i.cod_almacen
      JOIN suministro s
        ON s.cod_suministro = i.cod_suministro
      ORDER BY i.fecha_hora_registro DESC, i.cod_ingreso
      LIMIT 500
    `);

    res.json(resultado.rows);
  } catch (error) {
    next(error);
  }
});

// Registrar el ingreso y aumentar el stock de forma atómica.
router.post("/ingresos", async (req, res, next) => {
  try {
    const datos = req.body;

    const codigo = codigoValido(datos?.cod_ingreso, "cod_ingreso");
    const almacen = codigoValido(datos?.cod_almacen, "cod_almacen");
    const suministro = codigoValido(datos?.cod_suministro, "cod_suministro");

    if (
      typeof datos.cantidad_ingresada !== "number" ||
      !Number.isFinite(datos.cantidad_ingresada)
    ) {
      throw errorValidacion("La cantidad ingresada debe ser un número.");
    }

    if (
      typeof datos.origen !== "string" ||
      datos.origen.trim() === "" ||
      datos.origen.trim().length > 150
    ) {
      throw errorValidacion("El origen debe tener entre 1 y 150 caracteres.");
    }

    const referencia = textoOpcional(datos.referencia, 100, "referencia");

    const observacion = textoOpcional(datos.observacion, 500, "observacion");

    const resultado = await pool.query(
      `
      SELECT registrar_ingreso_suministro(
        $1::varchar,
        $2::varchar,
        $3::varchar,
        $4::numeric,
        $5::varchar,
        $6::varchar,
        $7::varchar
      ) AS stock_actual
    `,
      [
        codigo,
        almacen,
        suministro,
        datos.cantidad_ingresada,
        datos.origen.trim(),
        referencia,
        observacion,
      ],
    );

    res.status(201).json({
      mensaje: "Ingreso registrado correctamente.",
      cod_ingreso: codigo,
      stock_actual: resultado.rows[0].stock_actual,
    });
  } catch (error) {
    next(error);
  }
});

router.use((error, req, res, next) => {
  if (error.status === 400) {
    return res.status(400).json({ error: error.message });
  }

  if (error.code === "23505") {
    return res.status(409).json({
      error: "Ya existe un ingreso con ese código.",
      restriccion: error.constraint,
    });
  }

  if (error.code === "23503") {
    return res.status(409).json({
      error: "El almacén o suministro indicado no existe.",
    });
  }

  if (error.code === "P0001") {
    return res.status(422).json({ error: error.message });
  }

  if (["23514", "23502", "22003"].includes(error.code)) {
    return res.status(422).json({
      error: "Los datos incumplen las restricciones del inventario.",
      restriccion: error.constraint,
    });
  }

  if (["22001", "22P02"].includes(error.code)) {
    return res.status(400).json({
      error: "Algún dato tiene un formato o longitud inválidos.",
    });
  }

  next(error);
});

export default router;
