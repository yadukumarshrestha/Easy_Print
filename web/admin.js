(() => {
  "use strict";
  const config = window.EASY_PRINT_CONFIG || {};
  const message = document.getElementById("admin-message");
  const loginForm = document.getElementById("login-form");

  if (
    config.ownerDashboardEnabled === true &&
    config.supabaseUrl &&
    config.anonKey
  ) {
    message.textContent = "Backend settings are present. Owner sign-in will be activated after the authentication module is deployed.";
    loginForm.classList.remove("hidden");
    loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      message.textContent = "Authentication is not wired yet. Do not enter production credentials on this placeholder page.";
    });
  }
})();
