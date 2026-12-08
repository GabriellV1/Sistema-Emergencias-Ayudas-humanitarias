import pg from "pg";

process.env.TZ = "America/Lima";

const { Pool } = pg;

export const pool = new Pool({
  max: 10,
  options: "-c timezone=America/Lima",
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

pool.on("error", (error) => {
  console.error("Error de conexión con PostgreSQL:", error.message);
});
