import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

// También puede usarse desde automatización mediante variables temporales.
// No guardes PRUEBA_PASSWORD en Git ni la escribas en las instrucciones de entrega.
export async function crearClientePruebas() {
  const base = `http://localhost:${Number(process.env.PORT || 3000)}/api`;
  let usuario = process.env.PRUEBA_USUARIO;
  let password = process.env.PRUEBA_PASSWORD;
  if (!usuario || !password) {
    if (!process.stdin.isTTY)
      throw new Error(
        "Ejecuta la prueba desde CMD para ingresar tu cuenta de administrador.",
      );
    const entrada = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    usuario = (await entrada.question("Usuario administrador: ")).trim();
    entrada.close();
    const salida = new Writable({
      write(_fragmento, _codigo, terminar) {
        terminar();
      },
    });
    const oculta = createInterface({
      input: process.stdin,
      output: salida,
      terminal: true,
      historySize: 0,
    });
    try {
      process.stdout.write("Contraseña (no se mostrará): ");
      password = await oculta.question("");
      process.stdout.write("\n");
    } finally {
      oculta.close();
    }
  }
  const respuesta = await fetch(base + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre_usuario: usuario, password }),
    signal: AbortSignal.timeout(15000),
  });
  password = undefined;
  const datos = await respuesta.json();
  if (!respuesta.ok)
    throw new Error(datos.error || "No se pudo iniciar la sesión de prueba.");
  if (datos.usuario.rol !== "administrador")
    throw new Error("Esta verificación requiere una cuenta de administrador.");
  const cookie = respuesta.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error("El servidor no entregó una sesión.");
  return { base, cookie };
}
