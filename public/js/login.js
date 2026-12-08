import { $, icons, icon } from "./ui.js";
import { api, post } from "./api.js";
icons();
api("/auth/sesion")
  .then(({ usuario }) => {
    if (usuario) location.replace("/panel");
  })
  .catch(() => {});
$("#show-password").addEventListener("click", () => {
  const input = $("[name=password]"),
    visible = input.type === "password";
  input.type = visible ? "text" : "password";
  $("#show-password").setAttribute("aria-pressed", String(visible));
  $("#show-password").setAttribute(
    "aria-label",
    visible ? "Ocultar contraseña" : "Mostrar contraseña",
  );
});
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = $("#login-submit"),
    error = $("#login-error");
  error.hidden = true;
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>Verificando…';
  try {
    await post("/auth/login", {
      nombre_usuario: $("[name=nombre_usuario]").value.trim().toLowerCase(),
      password: $("[name=password]").value,
    });
    location.replace("/panel");
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.innerHTML = "Iniciar sesión " + icon("arrow");
  }
});
