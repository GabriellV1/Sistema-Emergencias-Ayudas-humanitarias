import assert from "node:assert/strict";

import { crearClientePruebas } from "./cliente_pruebas.js";
const { base: apiBase, cookie } = await crearClientePruebas();
const base = apiBase + "/solicitudes";
const identificador = Date.now();
const codigo = `TEST_${identificador}`;
const codigoInvalido = `INV_${identificador}`;

async function solicitar(ruta, metodo = "GET", datos) {
  const respuesta = await fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: datos === undefined ? undefined : JSON.stringify(datos),
    signal: AbortSignal.timeout(10000),
  });

  const texto = await respuesta.text();

  let contenido;

  try {
    contenido = JSON.parse(texto);
  } catch {
    throw new Error(`El servidor no devolvió JSON: ${texto}`);
  }

  return {
    estado: respuesta.status,
    contenido,
  };
}

function comprobarEstado(resultado, esperado) {
  assert.equal(
    resultado.estado,
    esperado,
    `Se esperaba HTTP ${esperado}, pero llegó ${
      resultado.estado
    }: ${JSON.stringify(resultado.contenido)}`,
  );
}

async function probar() {
  let creada = false;

  const datos = {
    cod_solicitud: codigo,
    cod_emergencia: "EM001",
    descripcion_necesidad: "Prueba del CRUD mediante HTTP.",
    prioridad: "alta",
    detalles: [
      {
        cod_suministro: "SU001",
        cantidad_solicitada: 10,
      },
      {
        cod_suministro: "SU002",
        cantidad_solicitada: 5,
      },
    ],
  };

  try {
    let resultado = await solicitar("", "POST", datos);
    comprobarEstado(resultado, 201);
    creada = true;
    console.log("OK 1: solicitud registrada.");

    resultado = await solicitar(`/${codigo}`);
    comprobarEstado(resultado, 200);
    assert.equal(resultado.contenido.cod_solicitud, codigo);
    assert.equal(resultado.contenido.detalles.length, 2);
    console.log("OK 2: solicitud consultada con sus dos suministros.");

    resultado = await solicitar("", "POST", datos);
    comprobarEstado(resultado, 409);
    console.log("OK 3: código duplicado rechazado.");

    resultado = await solicitar("", "POST", {
      ...datos,
      cod_solicitud: codigoInvalido,
      detalles: [
        {
          cod_suministro: "SU001",
          cantidad_solicitada: -1,
        },
      ],
    });

    comprobarEstado(resultado, 422);

    resultado = await solicitar(`/${codigoInvalido}`);
    comprobarEstado(resultado, 404);
    console.log("OK 4: cantidad negativa rechazada sin guardar la solicitud.");

    const datosEditados = {
      ...datos,
      descripcion_necesidad: "Solicitud editada mediante HTTP.",
      prioridad: "media",
      detalles: [
        {
          cod_suministro: "SU001",
          cantidad_solicitada: 20,
        },
      ],
    };

    resultado = await solicitar(`/${codigo}`, "PUT", datosEditados);
    comprobarEstado(resultado, 200);

    resultado = await solicitar(`/${codigo}`);
    comprobarEstado(resultado, 200);
    assert.equal(resultado.contenido.prioridad, "media");
    assert.equal(
      resultado.contenido.descripcion_necesidad,
      datosEditados.descripcion_necesidad,
    );
    assert.equal(resultado.contenido.detalles.length, 1);
    assert.equal(resultado.contenido.detalles[0].cod_suministro, "SU001");
    assert.equal(
      Number(resultado.contenido.detalles[0].cantidad_solicitada),
      20,
    );

    console.log("OK 5: edición y reemplazo de suministros comprobados.");

    resultado = await solicitar(`/${codigo}`, "DELETE");
    comprobarEstado(resultado, 200);
    creada = false;

    resultado = await solicitar(`/${codigo}`);
    comprobarEstado(resultado, 404);
    console.log("OK 6: solicitud eliminada.");

    console.log("PRUEBAS HTTP COMPLETADAS CORRECTAMENTE.");
  } finally {
    if (creada) {
      const limpieza = await solicitar(`/${codigo}`, "DELETE");

      if (limpieza.estado !== 200) {
        console.error(`No se pudo limpiar la solicitud de prueba ${codigo}.`);
      }
    }
  }
}

probar().catch((error) => {
  console.error("PRUEBA FALLIDA:", error.message);
  process.exitCode = 1;
});
