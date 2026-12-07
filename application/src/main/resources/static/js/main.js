document.addEventListener("DOMContentLoaded", () => {
  const passwordContainers = document.querySelectorAll(".toggle-password-display-flag");

  passwordContainers.forEach((container) => {
    const passwordInput = container.querySelector('input[type="password"]');
    const toggleButton = container.querySelector(".toggle-password-button");
    const displayIcon = container.querySelector(".password-display-icon");
    const hiddenIcon = container.querySelector(".password-hidden-icon");

    if (passwordInput && toggleButton && displayIcon && hiddenIcon) {
      toggleButton.addEventListener("click", () => {
        if (passwordInput.type === "password") {
          passwordInput.type = "text";
          displayIcon.style.display = "none";
          hiddenIcon.style.display = "block";
        } else {
          passwordInput.type = "password";
          displayIcon.style.display = "block";
          hiddenIcon.style.display = "none";
        }
      });
    }
  });
});

function setupPasswordConfirmation(passwordId, confirmPasswordId) {
  const password = document.getElementById(passwordId);
  const confirmPassword = document.getElementById(confirmPasswordId);

  function validatePasswordMatch() {
    if (password.value !== confirmPassword.value) {
      confirmPassword.setCustomValidity(i18nResources.passwordConfirmationFailed);
    } else {
      confirmPassword.setCustomValidity("");
    }
  }

  password.addEventListener("change", validatePasswordMatch);
  confirmPassword.addEventListener("input", validatePasswordMatch);
}
