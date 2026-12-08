import assert from "node:assert/strict";
import pg from "pg";

const { Pool } = pg;
const pool = new Pool({
  connectionTimeoutMillis: 5000,
  options: "-c timezone=America/Lima",
});
import { crearClientePruebas } from "./cliente_pruebas.js";
const { base, cookie } = await crearClientePruebas();
const marca = Date.now();

const ids = {
  almacen: `TA_${marca}`,
  suministro: `TS_${marca}`,
  brigada: `TB_${marca}`,
  membresia: `TM_${marca}`,
  solicitud: `TQ_${marca}`,
  ingreso: `TI_${marca}`,
  entrega: `TE_${marca}`,
  exceso: `TX_${marca}`,
  sinStock: `TZ_${marca}`,
  asignacion: `AA_${marca}`,
  ocupada: `AB_${marca}`,
};

async function api(ruta, metodo = "GET", datos, esperado = 200) {
  const respuesta = await fetch(`${base}${ruta}`, {
    method: metodo,
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: datos === undefined ? undefined : JSON.stringify(datos),
    signal: AbortSignal.timeout(10000),
  });

  const contenido = await respuesta.json();

  assert.equal(
    respuesta.status,
    esperado,
    `${metodo} ${ruta}: ${JSON.stringify(contenido)}`,
  );

  return contenido;
}

async function comprobarStock(esperado) {
  const filas = await api(`/inventario/stock?almacen=${ids.almacen}`);

  const fila = filas.find((item) => item.cod_suministro === ids.suministro);

  assert.ok(fila, "No se encontró el stock de prueba.");
  assert.equal(Number(fila.cantidad_disponible), esperado);
}

async function preparar() {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    await cliente.query(
      `
      INSERT INTO almacen (cod_almacen, nombre, direccion)
      VALUES ($1, 'Almacén de prueba HTTP', 'Dirección de prueba')
    `,
      [ids.almacen],
    );

    await cliente.query(
      `
      INSERT INTO suministro (
        cod_suministro, nombre, descripcion, unidad_medida
      )
      VALUES (
        $1, 'Suministro de prueba HTTP', 'Prueba automatizada', 'unidad'
      )
    `,
      [ids.suministro],
    );

    await cliente.query(
      `
      INSERT INTO brigada (
        cod_brigada, nombre, especialidad, estado_operativo
      )
      VALUES (
        $1, 'Brigada de prueba HTTP', 'Logística', 'operativa'
      )
    `,
      [ids.brigada],
    );

    await cliente.query(
      `
      INSERT INTO membresia (
        cod_membresia,
        cod_personal,
        cod_brigada,
        fecha_ingreso,
        fecha_salida
      )
      VALUES ($1, 'PE001', $2, CURRENT_DATE, NULL)
    `,
      [ids.membresia, ids.brigada],
    );

    await cliente.query("COMMIT");
  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}

async function limpiar() {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    await cliente.query("DELETE FROM asignacion WHERE cod_brigada = $1", [
      ids.brigada,
    ]);

    await cliente.query("DELETE FROM entrega WHERE cod_almacen = $1", [
      ids.almacen,
    ]);

    await cliente.query(
      "DELETE FROM ingreso_suministro WHERE cod_almacen = $1",
      [ids.almacen],
    );

    await cliente.query("DELETE FROM existencia WHERE cod_almacen = $1", [
      ids.almacen,
    ]);

    await cliente.query(
      "DELETE FROM solicitud_ayuda WHERE cod_solicitud = $1",
      [ids.solicitud],
    );

    await cliente.query("DELETE FROM membresia WHERE cod_membresia = $1", [
      ids.membresia,
    ]);

    await cliente.query("DELETE FROM brigada WHERE cod_brigada = $1", [
      ids.brigada,
    ]);

    await cliente.query("DELETE FROM suministro WHERE cod_suministro = $1", [
      ids.suministro,
    ]);

    await cliente.query("DELETE FROM almacen WHERE cod_almacen = $1", [
      ids.almacen,
    ]);

    await cliente.query("COMMIT");
    console.log("LIMPIEZA OK: datos exclusivos de prueba eliminados.");
  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}

async function probar() {
  let preparado = false;

  try {
    await preparar();
    preparado = true;

    await api(
      "/solicitudes",
      "POST",
      {
        cod_solicitud: ids.solicitud,
        cod_emergencia: "EM001",
        descripcion_necesidad: "Prueba integrada de operaciones HTTP.",
        prioridad: "alta",
        detalles: [
          {
            cod_suministro: ids.suministro,
            cantidad_solicitada: 100,
          },
        ],
      },
      201,
    );

    console.log("OK 1: solicitud de prueba registrada.");

    const ingreso = {
      cod_ingreso: ids.ingreso,
      cod_almacen: ids.almacen,
      cod_suministro: ids.suministro,
      cantidad_ingresada: 25,
      origen: "Donación para prueba HTTP",
    };

    await api("/inventario/ingresos", "POST", ingreso, 201);
    await comprobarStock(25);
    console.log("OK 2: ingreso registrado y stock aumentado a 25.");

    await api("/inventario/ingresos", "POST", ingreso, 409);
    await comprobarStock(25);
    console.log("OK 3: ingreso duplicado rechazado sin aumentar stock.");

    const entrega = {
      cod_entrega: ids.entrega,
      cod_solicitud: ids.solicitud,
      cod_almacen: ids.almacen,
      nombre_receptor: "Receptor de prueba HTTP",
      detalles: [
        {
          cod_suministro: ids.suministro,
          cantidad_entregada: 10,
        },
      ],
    };

    await api("/entregas", "POST", entrega, 201);
    await comprobarStock(15);

    let pendientes = await api(`/entregas/pendientes/${ids.solicitud}`);

    assert.equal(pendientes.length, 1);
    assert.equal(Number(pendientes[0].cantidad_entregada), 10);
    assert.equal(Number(pendientes[0].cantidad_pendiente), 90);
    console.log("OK 4: entrega registrada; stock 15 y pendiente 90.");

    await api(
      "/entregas",
      "POST",
      {
        ...entrega,
        cod_entrega: ids.exceso,
        detalles: [
          {
            cod_suministro: ids.suministro,
            cantidad_entregada: 91,
          },
        ],
      },
      422,
    );

    await comprobarStock(15);
    console.log("OK 5: entrega superior a lo pendiente rechazada.");

    await api(
      "/entregas",
      "POST",
      {
        ...entrega,
        cod_entrega: ids.sinStock,
        detalles: [
          {
            cod_suministro: ids.suministro,
            cantidad_entregada: 16,
          },
        ],
      },
      422,
    );

    await comprobarStock(15);

    pendientes = await api(`/entregas/pendientes/${ids.solicitud}`);

    assert.equal(Number(pendientes[0].cantidad_pendiente), 90);
    console.log("OK 6: stock insuficiente rechazado sin alterar cantidades.");

    const asignacion = {
      cod_asignacion: ids.asignacion,
      cod_solicitud: ids.solicitud,
      cod_brigada: ids.brigada,
    };

    await api("/brigadas/asignaciones", "POST", asignacion, 201);

    let brigadas = await api("/brigadas");
    let brigada = brigadas.find((item) => item.cod_brigada === ids.brigada);

    assert.ok(brigada);
    assert.equal(brigada.disponible, false);
    assert.equal(brigada.tiene_asignacion_abierta, true);
    console.log("OK 7: brigada asignada y marcada como ocupada.");

    await api(
      "/brigadas/asignaciones",
      "POST",
      {
        ...asignacion,
        cod_asignacion: ids.ocupada,
      },
      422,
    );

    console.log("OK 8: segunda asignación de brigada ocupada rechazada.");

    await api(`/brigadas/asignaciones/${ids.asignacion}/finalizar`, "PATCH");

    brigadas = await api("/brigadas");
    brigada = brigadas.find((item) => item.cod_brigada === ids.brigada);

    assert.ok(brigada);
    assert.equal(brigada.disponible, true);
    assert.equal(brigada.tiene_asignacion_abierta, false);
    console.log("OK 9: asignación finalizada y brigada disponible.");

    const reporte = await api("/reportes/necesidades");

    const fila = reporte.find(
      (item) =>
        item.cod_emergencia === "EM001" &&
        item.cod_suministro === ids.suministro,
    );

    assert.ok(fila);
    assert.equal(Number(fila.cantidad_pendiente), 90);
    console.log("OK 10: reporte actualizado con las operaciones.");

    console.log("PRUEBAS DE OPERACIONES HTTP COMPLETADAS.");
  } finally {
    try {
      if (preparado) {
        await limpiar();
      }
    } finally {
      await pool.end();
    }
  }
}

probar().catch((error) => {
  console.error("PRUEBA FALLIDA:", error.message);
  process.exitCode = 1;
});
