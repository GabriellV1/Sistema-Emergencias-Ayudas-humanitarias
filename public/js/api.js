export async function api(path, options = {}) {
  const timeout = new AbortController(),
    timer = setTimeout(() => timeout.abort(), 25000);
  try {
    const r = await fetch("/api" + path, {
      ...options,
      credentials: "same-origin",
      cache: "no-store",
      signal: timeout.signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await r
      .json()
      .catch(() => ({
        error: "El servidor devolvió una respuesta inesperada.",
      }));
    if (!r.ok) {
      if (
        r.status === 401 &&
        !path.startsWith("/auth/") &&
        location.pathname === "/panel"
      ) {
        location.assign("/login.html");
      }
      const e = new Error(data.error || "No se pudo completar la operación.");
      e.status = r.status;
      throw e;
    }
    return data;
  } catch (e) {
    if (e.name === "AbortError")
      throw new Error(
        "El servidor tardó en responder. Comprueba la conexión antes de repetir la operación.",
      );
    if (e instanceof TypeError)
      throw new Error(
        "No se pudo conectar con el servidor. Verifica que npm start siga en ejecución.",
      );
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export const post = (p, b) => api(p, { method: "POST", body: b });
export const put = (p, b) => api(p, { method: "PUT", body: b });
export const patch = (p, b) => api(p, { method: "PATCH", body: b });
export const del = (p) => api(p, { method: "DELETE" });
export const pathCode = (v) => encodeURIComponent(v);
