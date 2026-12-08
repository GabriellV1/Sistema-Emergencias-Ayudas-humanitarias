import { Router } from "express";
import session from "express-session";
import { rateLimit } from "express-rate-limit";
import { randomBytes } from "node:crypto";
import { pool } from "../db.js";
import { crearHash, verificarPassword } from "./passwords.js";

const nombreCookie = "emergencias.sid";
const port = Number(process.env.PORT || 3000);

const origenesPermitidos = new Set([
  `http://localhost:${port}`,
  `http://127.0.0.1:${port}`,
]);

// Configuración para la aplicación que corre en local.
export const sesiones = session({
  name: nombreCookie,
  secret: randomBytes(48).toString("hex"),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    path: "/",
    maxAge: 30 * 60 * 1000,
  },
});

// Rechazar operaciones enviadas desde otra página web.
export function verificarOrigen(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }

  const origen = req.get("Origin");
  const sitio = req.get("Sec-Fetch-Site");

  if (sitio === "cross-site" || (origen && !origenesPermitidos.has(origen))) {
    return res.status(403).json({
      error: "El origen de la solicitud no está permitido.",
    });
  }

  next();
}

// Consultar el rol actual; no confiar en datos enviados por el navegador.
export async function cargarUsuario(req, res, next) {
  req.usuario = null;

  if (!req.session?.id_usuario) {
    return next();
  }

  try {
    const resultado = await pool.query(
      `
      SELECT
        id_usuario,
        nombre_usuario,
        nombre_completo,
        rol
      FROM usuario_aplicacion
      WHERE id_usuario = $1
        AND activo = TRUE
    `,
      [req.session.id_usuario],
    );

    if (resultado.rowCount === 0) {
      await new Promise((resolve, reject) => {
        req.session.destroy((error) => {
          if (error) reject(error);
          else resolve();
        });
      });

      return next();
    }

    req.usuario = resultado.rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

export function permitirRoles(...roles) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({
        error: "Debes iniciar sesión.",
      });
    }

    if (!roles.includes(req.usuario.rol)) {
      return res.status(403).json({
        error: "Tu cuenta no tiene permiso para esta operación.",
      });
    }

    next();
  };
}

// Administrador: lectura y escritura. Consulta interna: solo lectura.
export function permitirConsultaInterna(req, res, next) {
  if (!req.usuario) {
    return res.status(401).json({
      error: "Debes iniciar sesión.",
    });
  }

  if (req.usuario.rol === "administrador") {
    return next();
  }

  if (req.usuario.rol === "consulta" && ["GET", "HEAD"].includes(req.method)) {
    return next();
  }

  res.status(403).json({
    error: "Tu cuenta solo permite consultar información.",
  });
}

export const authRouter = Router();

authRouter.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const limitarLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    error: "Demasiados intentos fallidos. Intenta nuevamente más tarde.",
  },
});

const hashSimulado = await crearHash(randomBytes(24).toString("hex"));

// Iniciar sesión.
authRouter.post("/login", limitarLogin, async (req, res, next) => {
  try {
    const nombre = req.body?.nombre_usuario;
    const password = req.body?.password;

    if (
      typeof nombre !== "string" ||
      nombre.trim() === "" ||
      nombre.trim().length > 50 ||
      typeof password !== "string" ||
      password.length === 0 ||
      password.length > 256
    ) {
      return res.status(400).json({
        error: "Debes ingresar un usuario y una contraseña válidos.",
      });
    }

    const resultado = await pool.query(
      `
      SELECT
        id_usuario,
        nombre_usuario,
        nombre_completo,
        password_hash,
        rol,
        activo
      FROM usuario_aplicacion
      WHERE nombre_usuario = $1
    `,
      [nombre.trim().toLowerCase()],
    );

    const usuario = resultado.rows[0];

    const passwordCorrecto = await verificarPassword(
      password,
      usuario?.password_hash ?? hashSimulado,
    );

    if (!usuario || !usuario.activo || !passwordCorrecto) {
      return res.status(401).json({
        error: "Usuario o contraseña incorrectos.",
      });
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    req.session.id_usuario = usuario.id_usuario;

    await new Promise((resolve, reject) => {
      req.session.save((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    res.json({
      mensaje: "Sesión iniciada correctamente.",
      usuario: {
        id_usuario: usuario.id_usuario,
        nombre_usuario: usuario.nombre_usuario,
        nombre_completo: usuario.nombre_completo,
        rol: usuario.rol,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Saber si el navegador tiene una sesión iniciada.
authRouter.get("/sesion", (req, res) => {
  res.json({
    usuario: req.usuario,
  });
});

// Cerrar sesión.
authRouter.post("/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }

    res.clearCookie(nombreCookie, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: false,
    });

    res.json({
      mensaje: "Sesión cerrada correctamente.",
    });
  });
});
