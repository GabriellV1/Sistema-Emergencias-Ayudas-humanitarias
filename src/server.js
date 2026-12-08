import express from "express";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";
import solicitudesRouter from "./routes/solicitudes.js";
import emergenciasRouter from "./routes/emergencias.js";
import reportesRouter from "./routes/reportes.js";
import expedientesRouter from "./routes/expedientes.js";
import inventarioRouter from "./routes/inventario.js";
import entregasRouter from "./routes/entregas.js";
import brigadasRouter from "./routes/brigadas.js";
import gestionRouter from "./routes/gestion.js";
import resumenRouter from "./routes/resumen.js";
import { errorAPI } from "./http.js";

import {
  sesiones,
  verificarOrigen,
  cargarUsuario,
  permitirRoles,
  permitirConsultaInterna,
  authRouter,
} from "./seguridad/acceso.js";

export const app = express();

const port = Number(process.env.PORT || 3000);
const carpetaPublica = fileURLToPath(new URL("../public/", import.meta.url));

const soloAdministrador = permitirRoles("administrador");

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(sesiones);

app.use(
  "/api",
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
  verificarOrigen,
  cargarUsuario,
);

app.use("/api/auth", authRouter);
app.use("/api/emergencias", emergenciasRouter);

app.get("/api/salud", soloAdministrador, async (req, res, next) => {
  try {
    const resultado = await pool.query(`
      SELECT
        current_database() AS base_datos,
        CURRENT_TIMESTAMP AS fecha_hora
    `);

    res.json({
      estado: "Conectado a PostgreSQL",
      ...resultado.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

// Consulta interna: lectura. Administrador: lectura y escritura.
app.use("/api/solicitudes", permitirConsultaInterna, solicitudesRouter);
app.use("/api/reportes", permitirConsultaInterna, reportesRouter);
app.use("/api/brigadas", permitirConsultaInterna, brigadasRouter);
app.use("/api/resumen", permitirConsultaInterna, resumenRouter);
app.use("/api/gestion", gestionRouter);

// Información y operaciones reservadas al administrador.
app.use("/api/inventario", soloAdministrador, inventarioRouter);
app.use("/api/entregas", soloAdministrador, entregasRouter);
app.use("/api/expedientes", soloAdministrador, expedientesRouter);

app.use("/api", (req, res) => {
  res.status(404).json({
    error: "Ruta no encontrada.",
  });
});

// Página pública.
app.get("/", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile("publico.html", { root: carpetaPublica });
});

// Panel interno.
app.get("/panel", cargarUsuario, (req, res) => {
  res.set("Cache-Control", "no-store");

  if (!req.usuario) {
    return res.redirect("/login.html");
  }

  res.sendFile("index.html", { root: carpetaPublica });
});

app.get("/index.html", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.redirect("/panel");
});

app.use(express.static(carpetaPublica, { index: false }));

app.use((req, res) => {
  res.status(404).json({
    error: "Ruta no encontrada.",
  });
});

app.use(errorAPI);

async function iniciar() {
  try {
    await pool.query("SELECT 1");

    const servidor = app.listen(port, "127.0.0.1", () => {
      console.log(`Página pública: http://localhost:${port}`);
      console.log(`Acceso interno: http://localhost:${port}/login.html`);
      console.log("Conexión con PostgreSQL verificada.");
    });

    servidor.on("error", (error) => {
      console.error("No se pudo iniciar el servidor:", error.message);
      pool.end().finally(() => process.exit(1));
    });
  } catch (error) {
    console.error("No se pudo conectar con PostgreSQL:", error.message);
    await pool.end();
    process.exitCode = 1;
  }
}

if (process.env.NODE_ENV !== "test") {
  iniciar();
}
