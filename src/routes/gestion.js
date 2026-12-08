import { Router } from "express";
import { pool } from "../db.js";
import { permitirRoles } from "../seguridad/acceso.js";
import { ruta, texto, codigo, fechaDia, fallo, transaccion } from "../http.js";

const router = Router();
router.use(permitirRoles("administrador"));
// Los identificadores SQL provienen solo de esta lista fija, nunca del usuario.
const catalogos = {
  almacenes: {
    tabla: "almacen",
    clave: "cod_almacen",
    campos: [
      ["nombre", 100],
      ["direccion", 250],
    ],
  },
  suministros: {
    tabla: "suministro",
    clave: "cod_suministro",
    campos: [
      ["nombre", 120],
      ["descripcion", 500, true],
      ["unidad_medida", 30],
    ],
  },
  personal: {
    tabla: "personal",
    clave: "cod_personal",
    campos: [
      ["nombre_completo", 150],
      ["documento_identidad", 20],
      ["telefono", 25],
      ["especialidad", 100],
    ],
  },
  brigadas: {
    tabla: "brigada",
    clave: "cod_brigada",
    campos: [
      ["nombre", 100],
      ["especialidad", 100],
      ["estado_operativo", 25],
    ],
  },
};
router.get(
  "/membresias",
  ruta(async (req, res) => {
    res.json(
      (
        await pool.query(`SELECT m.*,p.nombre_completo,b.nombre AS brigada,
 (m.activa AND m.fecha_ingreso<=CURRENT_DATE AND (m.fecha_salida IS NULL OR m.fecha_salida>=CURRENT_DATE)) AS vigente
 FROM membresia m JOIN personal p USING(cod_personal) JOIN brigada b USING(cod_brigada)
 ORDER BY m.activa DESC,m.fecha_ingreso DESC,m.cod_membresia`)
      ).rows,
    );
  }),
);
router.post(
  "/membresias",
  ruta(async (req, res) => {
    const b = req.body,
      id = codigo(b?.cod_membresia),
      brig = codigo(b?.cod_brigada),
      persona = codigo(b?.cod_personal),
      fecha = fechaDia(b?.fecha_ingreso);
    await transaccion(async (c) => {
      const r = await c.query(
        "SELECT 1 FROM brigada WHERE cod_brigada=$1 FOR UPDATE",
        [brig],
      );
      if (!r.rowCount) fallo("La brigada no existe.", 404);
      const f = await c.query("SELECT $1::date<=CURRENT_DATE AS valida", [
        fecha,
      ]);
      if (!f.rows[0].valida)
        fallo("La fecha de ingreso no puede estar en el futuro.");
      await c.query(
        "INSERT INTO membresia(cod_membresia,cod_personal,cod_brigada,fecha_ingreso) VALUES($1,$2,$3,$4::date)",
        [id, persona, brig, fecha],
      );
    });
    res.status(201).json({ mensaje: "Integrante incorporado a la brigada." });
  }),
);
router.patch(
  "/membresias/:codigo/retirar",
  ruta(async (req, res) => {
    const id = codigo(req.params.codigo);
    await transaccion(async (c) => {
      const ref = await c.query(
        "SELECT cod_brigada FROM membresia WHERE cod_membresia=$1",
        [id],
      );
      if (!ref.rowCount) fallo("La membresía no existe.", 404);
      const brig = ref.rows[0].cod_brigada;
      await c.query("SELECT 1 FROM brigada WHERE cod_brigada=$1 FOR UPDATE", [
        brig,
      ]);
      const m = await c.query(
        "SELECT *, (activa AND fecha_ingreso<=CURRENT_DATE AND (fecha_salida IS NULL OR fecha_salida>=CURRENT_DATE)) AS vigente FROM membresia WHERE cod_membresia=$1 FOR UPDATE",
        [id],
      );
      if (!m.rows[0].activa) fallo("El integrante ya fue retirado.", 409);
      const r = await c.query(
        `SELECT EXISTS(SELECT 1 FROM asignacion WHERE cod_brigada=$1 AND fecha_hora_finalizacion IS NULL) AS ocupada,
  (SELECT COUNT(DISTINCT cod_personal) FROM membresia WHERE cod_brigada=$1 AND cod_membresia<>$2 AND activa AND fecha_ingreso<=CURRENT_DATE AND (fecha_salida IS NULL OR fecha_salida>=CURRENT_DATE)) AS otros`,
        [brig, id],
      );
      if (
        m.rows[0].vigente &&
        r.rows[0].ocupada &&
        Number(r.rows[0].otros) === 0
      )
        fallo(
          "No puedes retirar al último integrante de una brigada con una asignación abierta.",
          409,
        );
      await c.query(
        "UPDATE membresia SET activa=false,fecha_salida=GREATEST(fecha_ingreso,LEAST(COALESCE(fecha_salida,CURRENT_DATE),CURRENT_DATE)) WHERE cod_membresia=$1",
        [id],
      );
    });
    res.json({ mensaje: "Integrante retirado. Se conserva su historial." });
  }),
);
router.get(
  "/:catalogo",
  ruta(async (req, res) => {
    const conf = Object.hasOwn(catalogos, req.params.catalogo)
      ? catalogos[req.params.catalogo]
      : null;
    if (!conf) fallo("Catálogo no encontrado.", 404);
    res.json(
      (
        await pool.query(
          `SELECT * FROM ${conf.tabla} ORDER BY ${conf.campos[0][0]},${conf.clave}`,
        )
      ).rows,
    );
  }),
);
function valores(conf, b) {
  const d = conf.campos.map(([campo, max, opcional]) =>
    texto(b?.[campo], campo.replaceAll("_", " "), max, opcional),
  );
  if (
    conf.tabla === "brigada" &&
    !["operativa", "mantenimiento", "inactiva"].includes(b.estado_operativo)
  )
    fallo("Estado operativo inválido.");
  return d;
}
router.post(
  "/:catalogo",
  ruta(async (req, res) => {
    const conf = Object.hasOwn(catalogos, req.params.catalogo)
      ? catalogos[req.params.catalogo]
      : null;
    if (!conf) fallo("Catálogo no encontrado.", 404);
    const d = [codigo(req.body?.[conf.clave]), ...valores(conf, req.body)];
    const campos = [conf.clave, ...conf.campos.map((x) => x[0])];
    const r = await pool.query(
      `INSERT INTO ${conf.tabla}(${campos.join(",")}) VALUES(${d.map((_, i) => "$" + (i + 1)).join(",")}) RETURNING *`,
      d,
    );
    res.status(201).json({ mensaje: "Registro creado.", registro: r.rows[0] });
  }),
);
router.put(
  "/:catalogo/:codigo",
  ruta(async (req, res) => {
    const conf = Object.hasOwn(catalogos, req.params.catalogo)
      ? catalogos[req.params.catalogo]
      : null;
    if (!conf) fallo("Catálogo no encontrado.", 404);
    const id = codigo(req.params.codigo),
      d = valores(conf, req.body);
    const fila = await transaccion(async (c) => {
      const r = await c.query(
        `SELECT * FROM ${conf.tabla} WHERE ${conf.clave}=$1 FOR UPDATE`,
        [id],
      );
      if (!r.rowCount) fallo("El registro no existe.", 404);
      if (
        conf.tabla === "suministro" &&
        r.rows[0].unidad_medida !== req.body.unidad_medida.trim()
      ) {
        const usado = await c.query(
          `SELECT 1 FROM suministro s WHERE s.cod_suministro=$1 AND (
    EXISTS(SELECT 1 FROM detalle_solicitud WHERE cod_suministro=s.cod_suministro) OR EXISTS(SELECT 1 FROM ingreso_suministro WHERE cod_suministro=s.cod_suministro) OR EXISTS(SELECT 1 FROM existencia WHERE cod_suministro=s.cod_suministro) OR EXISTS(SELECT 1 FROM detalle_entrega WHERE cod_suministro=s.cod_suministro))`,
          [id],
        );
        if (usado.rowCount)
          fallo(
            "Este suministro ya tiene operaciones. Conserva su unidad y registra otro suministro si necesitas una unidad diferente.",
            409,
          );
      }
      if (
        conf.tabla === "brigada" &&
        req.body.estado_operativo !== "operativa"
      ) {
        const abierta = await c.query(
          "SELECT 1 FROM asignacion WHERE cod_brigada=$1 AND fecha_hora_finalizacion IS NULL LIMIT 1",
          [id],
        );
        if (abierta.rowCount)
          fallo(
            "Finaliza la asignación abierta antes de cambiar el estado operativo de la brigada.",
            409,
          );
      }
      return (
        await c.query(
          `UPDATE ${conf.tabla} SET ${conf.campos.map(([f], i) => `${f}=$${i + 2}`).join(",")} WHERE ${conf.clave}=$1 RETURNING *`,
          [id, ...d],
        )
      ).rows[0];
    });
    res.json({
      mensaje: "Datos actualizados. Se conserva el código y su historial.",
      registro: fila,
    });
  }),
);
export default router;
