import { pool } from "./db.js";

export const ruta = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
export function fallo(mensaje, estado = 400) {
  const e = new Error(mensaje);
  e.status = estado;
  throw e;
}
export function texto(valor, campo, max = 1000, opcional = false) {
  if (opcional && (valor === undefined || valor === null || valor === ""))
    return null;
  if (typeof valor !== "string" || !valor.trim() || valor.trim().length > max)
    fallo(`${campo}: completa entre 1 y ${max} caracteres.`);
  return valor.trim();
}
export const codigo = (v) => texto(v, "Código", 20);
export function fechaLocal(v, campo = "Fecha y hora") {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))
    fallo(`${campo}: selecciona una fecha y hora válidas (Arequipa).`);
  const d = new Date(v + ":00Z");
  if (
    v.startsWith("0000") ||
    !Number.isFinite(d.getTime()) ||
    d.toISOString().slice(0, 16) !== v
  )
    fallo(`${campo}: fecha inválida.`);
  if (new Date(v + ":00-05:00").getTime() > Date.now())
    fallo(`${campo} no puede estar en el futuro.`);
  return v;
}
export function fechaDia(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v))
    fallo("Fecha de ingreso inválida.");
  const d = new Date(v + "T00:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== v)
    fallo("Fecha inválida.");
  return v;
}
export function coordenadas(body) {
  const lat = body.latitud,
    lon = body.longitud;
  if (
    (lat === null || lat === undefined || lat === "") &&
    (lon === null || lon === undefined || lon === "")
  )
    return [null, null, true];
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    fallo("Indica latitud y longitud válidas, o deja ambas vacías.");
  if (typeof body.ubicacion_aproximada !== "boolean")
    fallo("Indica si la ubicación es aproximada.");
  return [lat, lon, body.ubicacion_aproximada];
}
export async function transaccion(fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");
    const r = await fn(cliente);
    await cliente.query("COMMIT");
    return r;
  } catch (e) {
    await cliente.query("ROLLBACK");
    throw e;
  } finally {
    cliente.release();
  }
}
export function errorAPI(e, req, res, next) {
  if (res.headersSent) return next(e);
  let estado = e.status || 500,
    mensaje = e.message;
  if (e.code === "23505") {
    estado = 409;
    mensaje = "Ya existe un registro con ese código o dato único.";
  }
  if (e.code === "23503") {
    estado = 409;
    mensaje =
      "El registro está relacionado con otros datos. No se puede eliminar o cambiar esa referencia.";
  }
  if (["23514", "23502", "P0001"].includes(e.code)) {
    estado = 422;
    mensaje =
      e.code === "P0001"
        ? e.message
        : "Los datos incumplen una restricción de la base de datos.";
  }
  if (["22001", "22003", "22P02", "22007", "22008"].includes(e.code)) {
    estado = 400;
    mensaje = "Revisa el formato, longitud o valor de los campos.";
  }
  if (["40P01", "40001", "55P03"].includes(e.code)) {
    estado = 409;
    mensaje =
      "Otra operación está usando esos registros. Actualiza y vuelve a intentarlo.";
  }
  if (e.type === "entity.parse.failed") {
    estado = 400;
    mensaje = "El JSON enviado no es válido.";
  }
  if (e.type === "entity.too.large") {
    estado = 413;
    mensaje = "La solicitud supera el tamaño permitido.";
  }
  if (estado >= 500) {
    console.error(e.message);
    mensaje =
      "No se pudo completar la operación. Comprueba la conexión con la base de datos.";
  }
  res
    .status(estado)
    .json({
      error: mensaje,
      ...(e.constraint ? { restriccion: e.constraint } : {}),
    });
}
