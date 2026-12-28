import authApi from "../api/auth/auth_api.js";
import {
  clearSession,
  getDashboardPathForRole,
  normalizeRole,
} from "../utils/auth_guard.js";
import { showApiError } from "../utils/error_handler.js";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const ROLE_KEY = "role";

const $loginForm = $("#loginForm");
const $registerForm = $("#registerForm");
const loginFormElement = $loginForm[0];
const registerFormElement = $registerForm[0];
const loginModalElement = document.getElementById("loginModal");
const registerModalElement = document.getElementById("registerModal");
const loginModal = bootstrap.Modal.getOrCreateInstance(loginModalElement);
const registerModal = bootstrap.Modal.getOrCreateInstance(registerModalElement);

function saveTokens(tokens) {
  sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.access_token);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
}

function showMessage(title, text, icon) {
  return Swal.fire({ title, text, icon });
}

function redirectForRole(role) {
  const dashboardPath = getDashboardPathForRole(role);
  if (!dashboardPath) {
    clearSession();
    void showMessage(
      "Unable to identify account",
      "Your account role is missing or unsupported.",
      "error"
    );
    return false;
  }

  sessionStorage.setItem(ROLE_KEY, normalizeRole(role));
  window.location.href = `./pages/${dashboardPath}`;
  return true;
}

function setFormPending($form, isPending, idleLabel, pendingLabel) {
  const $button = $form.find('button[type="submit"]');
  $button.prop("disabled", isPending);
  $button.find(".spinner-border").toggleClass("d-none", !isPending);
  $button.find(".submit-label").text(isPending ? pendingLabel : idleLabel);
}

function resetForm($form, formElement, idleLabel) {
  formElement.reset();
  const validator = $form.data("validator");
  if (validator) {
    validator.resetForm();
  }
  $form.find(".is-invalid, .is-valid").removeClass("is-invalid is-valid");
  setFormPending($form, false, idleLabel, idleLabel);
}

function configureValidation($form, rules, messages) {
  $form.validate({
    errorElement: "div",
    errorClass: "invalid-feedback",
    invalidHandler(_event, validator) {
      if (validator.numberOfInvalids()) {
        void showMessage(
          "Check your details",
          "Please correct the highlighted fields and try again.",
          "warning"
        );
      }
    },
    highlight(element) {
      $(element).addClass("is-invalid");
    },
    unhighlight(element) {
      $(element).removeClass("is-invalid");
    },
    rules,
    messages,
  });
}

async function restoreSession() {
  if (
    !sessionStorage.getItem(ACCESS_TOKEN_KEY) &&
    !sessionStorage.getItem(REFRESH_TOKEN_KEY)
  ) {
    return;
  }

  try {
    const profile = await authApi.getProfile();
    redirectForRole(profile.role);
  } catch (error) {
    if (
      sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
      sessionStorage.getItem(REFRESH_TOKEN_KEY)
    ) {
      await showApiError(error);
    }
  }
}

async function submitLogin() {
  setFormPending($loginForm, true, "Log in", "Signing in...");
  let isLoginRequest = true;

  try {
    const username = $("#loginUsername").val();
    const password = $("#loginPassword").val();
    const tokens = await authApi.login(username, password);
    isLoginRequest = false;
    saveTokens(tokens);

    const profile = await authApi.getProfile();
    if (!getDashboardPathForRole(profile.role)) {
      clearSession();
      await showMessage(
        "Unable to identify account",
        "Your account role is missing or unsupported.",
        "error"
      );
      return;
    }

    loginModal.hide();
    await Swal.fire({
      title: "Login successful",
      text: "Welcome back to SkillTrack.",
      icon: "success",
      timer: 1500,
      timerProgressBar: true,
      showConfirmButton: false,
    });
    redirectForRole(profile.role);
  } catch (error) {
    if (
      isLoginRequest ||
      sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
      sessionStorage.getItem(REFRESH_TOKEN_KEY)
    ) {
      await showApiError(error, { isLogin: isLoginRequest });
    }
  } finally {
    setFormPending($loginForm, false, "Log in", "Signing in...");
  }
}

async function submitRegistration() {
  setFormPending($registerForm, true, "Create account", "Creating account...");

  try {
    const username = $("#registerUsername").val().trim();
    const response = await authApi.register({
      username,
      email: $("#registerEmail").val().trim(),
      password: $("#registerPassword").val(),
      role: $("#registerRole").val(),
    });

    void Swal.mixin({
      toast: true,
      position: "top-end",
      showConfirmButton: false,
      timer: 3000,
      timerProgressBar: true,
    }).fire({
      icon: "success",
      title: response.message || "Registration successful. You can now log in.",
    });

    $("#loginUsername").val(username);
    registerModalElement.addEventListener(
      "hidden.bs.modal",
      () => loginModal.show(),
      { once: true }
    );
    registerModal.hide();
  } catch (error) {
    await showApiError(error);
  } finally {
    setFormPending($registerForm, false, "Create account", "Creating account...");
  }
}

$.validator.addMethod(
  "usernameCharacters",
  function (value, element) {
    return this.optional(element) || /^[a-zA-Z0-9_.-]+$/.test(value);
  },
  "Use letters, numbers, periods, underscores or hyphens only."
);

configureValidation(
  $registerForm,
  {
    username: {
      required: true,
      minlength: 3,
      maxlength: 50,
      usernameCharacters: true,
    },
    email: {
      required: true,
      email: true,
    },
    password: {
      required: true,
      minlength: 8,
      maxlength: 50,
    },
    role: {
      required: true,
    },
  },
  {
    username: {
      required: "Username is required.",
      minlength: "Username must be at least 3 characters.",
      maxlength: "Username cannot exceed 50 characters.",
    },
    email: {
      required: "Work email is required.",
      email: "Enter a valid email address.",
    },
    password: {
      required: "Password is required.",
      minlength: "Password must be at least 8 characters.",
      maxlength: "Password cannot exceed 50 characters.",
    },
    role: {
      required: "Choose Employee or Trainer.",
    },
  }
);

configureValidation(
  $loginForm,
  {
    username: {
      required: true,
    },
    password: {
      required: true,
    },
  },
  {
    username: {
      required: "Username is required.",
    },
    password: {
      required: "Password is required.",
    },
  }
);

$registerForm.on("submit", function (event) {
  event.preventDefault();
  if ($registerForm.valid()) {
    void submitRegistration();
  }
});

$loginForm.on("submit", function (event) {
  event.preventDefault();
  if ($loginForm.valid()) {
    void submitLogin();
  }
});

$("#registerModal").on("hidden.bs.modal", () => {
  resetForm($registerForm, registerFormElement, "Create account");
});
$("#loginModal").on("hidden.bs.modal", () => {
  resetForm($loginForm, loginFormElement, "Log in");
});

$(document).on("click", "[data-open-modal]", function () {
  const target = document.getElementById($(this).data("open-modal"));
  if (target) {
    bootstrap.Modal.getOrCreateInstance(target).show();
  }
});

$(document).on("click", "[data-switch-modal]", function () {
  const target = document.getElementById($(this).data("switch-modal"));
  const source = this.closest(".modal");
  if (!target || !source) {
    return;
  }

  const showTarget = () => bootstrap.Modal.getOrCreateInstance(target).show();
  source.addEventListener("hidden.bs.modal", showTarget, { once: true });
  bootstrap.Modal.getOrCreateInstance(source).hide();
});

void restoreSession();
