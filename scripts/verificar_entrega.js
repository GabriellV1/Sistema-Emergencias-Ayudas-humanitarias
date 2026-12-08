import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { pool } from "../src/db.js";
import { crearClientePruebas } from "./cliente_pruebas.js";

let cliente,
  comprobaciones = 0;
const marca = randomBytes(5).toString("hex").toUpperCase();
const ids = Object.fromEntries(
  [
    "em",
    "sol",
    "sol2",
    "alm",
    "s1",
    "s2",
    "br",
    "pe",
    "me",
    "as",
    "as2",
    "in1",
    "in2",
    "in3",
    "en1",
    "en2",
    "ex",
  ].map((k) => [k, `VT_${k}_${marca}`]),
);
async function api(ruta, metodo = "GET", datos, estado = 200) {
  const respuesta = await fetch(cliente.base + ruta, {
    method: metodo,
    headers: {
      Cookie: cliente.cookie,
      ...(datos ? { "Content-Type": "application/json" } : {}),
    },
    body: datos ? JSON.stringify(datos) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const contenido = await respuesta.json();
  assert.equal(
    respuesta.status,
    estado,
    `${metodo} ${ruta}: ${JSON.stringify(contenido)}`,
  );
  comprobaciones++;
  return contenido;
}
async function limpiar() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    for (const [sql, args] of [
      ["DELETE FROM asignacion WHERE cod_brigada=$1", [ids.br]],
      ["DELETE FROM entrega WHERE cod_almacen=$1", [ids.alm]],
      [
        "DELETE FROM solicitud_ayuda WHERE cod_solicitud IN ($1,$2)",
        [ids.sol, ids.sol2],
      ],
      ["DELETE FROM membresia WHERE cod_brigada=$1", [ids.br]],
      ["DELETE FROM brigada WHERE cod_brigada=$1", [ids.br]],
      ["DELETE FROM personal WHERE cod_personal=$1", [ids.pe]],
      ["DELETE FROM ingreso_suministro WHERE cod_almacen=$1", [ids.alm]],
      ["DELETE FROM existencia WHERE cod_almacen=$1", [ids.alm]],
      ["DELETE FROM almacen WHERE cod_almacen=$1", [ids.alm]],
      [
        "DELETE FROM suministro WHERE cod_suministro IN ($1,$2)",
        [ids.s1, ids.s2],
      ],
      ["DELETE FROM emergencia WHERE cod_emergencia=$1", [ids.em]],
    ])
      await c.query(sql, args);
    await c.query("COMMIT");
    console.log(
      "LIMPIEZA OK: solo se retiraron los registros propios de esta prueba.",
    );
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
async function probarOperaciones() {
  const fecha = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(Date.now() - 600000))
    .replace(" ", "T");
  await api(
    "/emergencias",
    "POST",
    {
      cod_emergencia: ids.em,
      tipo_desastre: "Prueba de integración",
      fecha_hora_ocurrencia: fecha,
      ubicacion: "Escenario simulado de verificación",
      descripcion: "Registro temporal que será eliminado por la prueba.",
      distrito: "Arequipa",
      latitud: null,
      longitud: null,
      ubicacion_aproximada: true,
    },
    201,
  );
  await api(
    "/gestion/almacenes",
    "POST",
    {
      cod_almacen: ids.alm,
      nombre: "Almacén temporal de verificación",
      direccion: "Dirección simulada",
    },
    201,
  );
  for (const [i, nombre] of [
    [ids.s1, "Recurso A"],
    [ids.s2, "Recurso B"],
  ])
    await api(
      "/gestion/suministros",
      "POST",
      {
        cod_suministro: i,
        nombre,
        unidad_medida: "unidad",
        descripcion: "Temporal",
      },
      201,
    );
  const sol = {
    cod_solicitud: ids.sol,
    cod_emergencia: ids.em,
    descripcion_necesidad: "Necesidad temporal de verificación",
    prioridad: "alta",
    detalles: [
      { cod_suministro: ids.s1, cantidad_solicitada: 100 },
      { cod_suministro: ids.s2, cantidad_solicitada: 4 },
    ],
  };
  await api("/solicitudes", "POST", sol, 201);
  await api("/solicitudes", "POST", sol, 409);
  await api(
    "/solicitudes",
    "POST",
    {
      ...sol,
      cod_solicitud: ids.sol2,
      detalles: [{ cod_suministro: ids.s1, cantidad_solicitada: -1 }],
    },
    422,
  );
  const lectura = await api("/solicitudes/" + ids.sol);
  assert.equal(lectura.detalles.length, 2);
  await api("/solicitudes/" + ids.sol, "PUT", {
    ...sol,
    descripcion_necesidad: "Necesidad temporal editada",
  });
  const ingreso = {
    cod_ingreso: ids.in1,
    cod_almacen: ids.alm,
    cod_suministro: ids.s1,
    cantidad_ingresada: 25,
    origen: "Donación simulada",
  };
  await api("/inventario/ingresos", "POST", ingreso, 201);
  await api("/inventario/ingresos", "POST", ingreso, 409);
  const stock = async () =>
    Number(
      (await api("/inventario/stock?almacen=" + ids.alm)).find(
        (p) => p.cod_suministro === ids.s1,
      ).cantidad_disponible,
    );
  assert.equal(await stock(), 25);
  const entrega = {
    cod_entrega: ids.en1,
    cod_solicitud: ids.sol,
    cod_almacen: ids.alm,
    nombre_receptor: "Receptor simulado",
    detalles: [
      { cod_suministro: ids.s1, cantidad_entregada: 10 },
      { cod_suministro: ids.s2, cantidad_entregada: 4 },
    ],
  };
  // El suministro B no tiene stock. Debe deshacerse el descuento de A.
  await api("/entregas", "POST", entrega, 422);
  assert.equal(await stock(), 25);
  assert.equal(
    (await api("/entregas")).some((e) => e.cod_entrega === ids.en1),
    false,
  );
  assert.equal(
    (await api("/solicitudes/" + ids.sol)).estado_atencion,
    "pendiente",
  );
  await api(
    "/inventario/ingresos",
    "POST",
    {
      ...ingreso,
      cod_ingreso: ids.in2,
      cod_suministro: ids.s2,
      cantidad_ingresada: 4,
    },
    201,
  );
  await api("/entregas", "POST", entrega, 201);
  assert.equal(await stock(), 15);
  await api(
    "/entregas",
    "POST",
    {
      ...entrega,
      cod_entrega: ids.ex,
      detalles: [{ cod_suministro: ids.s1, cantidad_entregada: 91 }],
    },
    422,
  );
  await api(
    "/entregas",
    "POST",
    {
      ...entrega,
      cod_entrega: ids.ex,
      detalles: [{ cod_suministro: ids.s1, cantidad_entregada: 20 }],
    },
    422,
  );
  assert.equal(await stock(), 15);
  console.log(
    "OK: CRUD, UNIQUE, CHECK, ingresos, límites de entrega y rollback de dos suministros.",
  );
  await api(
    "/gestion/brigadas",
    "POST",
    {
      cod_brigada: ids.br,
      nombre: "Brigada temporal de verificación",
      especialidad: "Apoyo simulado",
      estado_operativo: "operativa",
    },
    201,
  );
  await api(
    "/gestion/personal",
    "POST",
    {
      cod_personal: ids.pe,
      nombre_completo: "Integrante temporal",
      documento_identidad: ids.pe,
      telefono: "000000000",
      especialidad: "Apoyo simulado",
    },
    201,
  );
  await api(
    "/gestion/membresias",
    "POST",
    {
      cod_membresia: ids.me,
      cod_personal: ids.pe,
      cod_brigada: ids.br,
      fecha_ingreso: fecha.slice(0, 10),
    },
    201,
  );
  const asignacion = {
    cod_asignacion: ids.as,
    cod_solicitud: ids.sol,
    cod_brigada: ids.br,
  };
  await api("/brigadas/asignaciones", "POST", asignacion, 201);
  await api(
    "/brigadas/asignaciones",
    "POST",
    { ...asignacion, cod_asignacion: ids.as2 },
    422,
  );
  await api(
    "/gestion/membresias/" + ids.me + "/retirar",
    "PATCH",
    undefined,
    409,
  );
  await api(
    "/solicitudes/" + ids.sol + "/cierre",
    "PATCH",
    { estado: "atendida", motivo: "Prueba de validación." },
    422,
  );
  await api("/brigadas/asignaciones/" + ids.as + "/finalizar", "PATCH");
  assert.equal(
    (await api("/brigadas")).find((b) => b.cod_brigada === ids.br).disponible,
    true,
  );
  await api("/expedientes/" + ids.sol, "PUT", {
    evaluacion: { familias_afectadas: 2, requiere_rescate: true },
  });
  const exp = await api("/expedientes/" + ids.sol);
  assert.equal(exp.documento.evaluacion.familias_afectadas, 2);
  assert.equal(
    (await api("/expedientes?requiere_rescate=true&prioridad=alta")).some(
      (e) => e.cod_solicitud === ids.sol,
    ),
    true,
  );
  assert.equal(
    (await api("/reportes/necesidades?emergencia=" + ids.em)).length,
    1,
  );
  await api(
    "/inventario/ingresos",
    "POST",
    { ...ingreso, cod_ingreso: ids.in3, cantidad_ingresada: 75 },
    201,
  );
  await api(
    "/entregas",
    "POST",
    {
      ...entrega,
      cod_entrega: ids.en2,
      detalles: [{ cod_suministro: ids.s1, cantidad_entregada: 90 }],
    },
    201,
  );
  assert.equal(await stock(), 0);
  await api("/solicitudes/" + ids.sol + "/cierre", "PATCH", {
    estado: "atendida",
    motivo: "Recursos entregados y asignación finalizada.",
  });
  assert.equal(
    (await api("/expedientes/" + ids.sol)).documento.estado_atencion,
    "en atención",
  );
  await api("/emergencias/" + ids.em + "/cierre", "PATCH", {
    estado: "atendida",
    motivo: "Todas las solicitudes atendidas.",
  });
  await api("/solicitudes", "POST", { ...sol, cod_solicitud: ids.sol2 }, 422);
  console.log(
    "OK: brigadas, membresías, cierre validado, reporte y copia JSONB.",
  );
}
try {
  cliente = await crearClientePruebas();
  for (const ruta of [
    "/salud",
    "/resumen",
    "/emergencias/gestion",
    "/solicitudes",
    "/brigadas",
    "/brigadas/integrantes",
    "/inventario/stock",
    "/inventario/ingresos",
    "/entregas",
    "/expedientes",
    "/gestion/almacenes",
    "/gestion/suministros",
    "/gestion/personal",
    "/gestion/membresias",
    "/reportes/necesidades",
  ])
    await api(ruta);
  const esquema = await pool.query(
    `SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND ((table_name='emergencia' AND column_name IN ('latitud','longitud','motivo_cierre')) OR (table_name='membresia' AND column_name='activa'))`,
  );
  assert.equal(
    esquema.rowCount,
    4,
    "Falta ejecutar el archivo SQL 15 en la base configurada en .env.",
  );
  console.log("OK: sesión, rutas y migración 15 verificadas.");
  if (process.argv.includes("--operaciones")) {
    try {
      await probarOperaciones();
    } finally {
      await limpiar();
    }
  } else
    console.log(
      "Verificación de lectura completada. Usa --operaciones para probar el recorrido con datos temporales propios.",
    );
  console.log(
    `VERIFICACIÓN COMPLETADA: ${comprobaciones} peticiones HTTP correctas.`,
  );
} catch (e) {
  console.error("VERIFICACIÓN FALLIDA:", e.message);
  process.exitCode = 1;
} finally {
  if (cliente)
    try {
      await fetch(cliente.base + "/auth/logout", {
        method: "POST",
        headers: { Cookie: cliente.cookie },
        signal: AbortSignal.timeout(5000),
      });
    } catch {}
  await pool.end();
}
