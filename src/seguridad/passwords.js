import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derivar = promisify(scrypt);

const opciones = {
  N: 65536,
  r: 8,
  p: 2,
  maxmem: 128 * 1024 * 1024,
};

export async function crearHash(password) {
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 256
  ) {
    throw new Error("La contraseña debe tener entre 12 y 256 caracteres.");
  }

  const salt = randomBytes(16);
  const hash = await derivar(password, salt, 64, opciones);

  return `scrypt-v1$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verificarPassword(password, guardado) {
  if (
    typeof password !== "string" ||
    password.length > 256 ||
    typeof guardado !== "string"
  ) {
    return false;
  }

  const formato = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
  const partes = formato.exec(guardado);

  if (!partes) {
    return false;
  }

  const salt = Buffer.from(partes[1], "hex");
  const esperado = Buffer.from(partes[2], "hex");
  const recibido = await derivar(password, salt, 64, opciones);

  return timingSafeEqual(esperado, recibido);
}
