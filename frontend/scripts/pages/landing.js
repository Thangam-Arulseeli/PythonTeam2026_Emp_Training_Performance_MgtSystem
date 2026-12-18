import authApi from "../api/auth_api.js";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";

const $loginForm = $("#loginForm");
const $loginButton = $loginForm.find('button[type="submit"]');
const $submitLabel = $loginButton.find(".submit-label");
const $spinner = $loginButton.find(".spinner-border");
const loginModalElement = document.getElementById("loginModal");
const loginModal = bootstrap.Modal.getOrCreateInstance(loginModalElement);

//Store the tokens in sessionStorage
function saveTokens(tokens) {
  sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.access_token);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
}

//remove the tokens in sessionStorage
function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
}

//resuable SweetAlert popup
function showMessage(title, text, icon) {
  return Swal.fire({ title, text, icon });
}

//Chooses the message based on the status 
function requestFailureMessage(xhr, textStatus) {
  if (textStatus === "timeout" || xhr.statusText === "timeout") {
    return {
      title: "Request timed out",
      text: "The server took too long to respond. Please try again.",
      icon: "warning",
    };
  }

  if (!navigator.onLine) {
    return {
      title: "No internet connection",
      text: "Check your internet connection and try again.",
      icon: "warning",
    };
  }

  if (xhr.status === 0) {
    return {
      title: "Server not reachable",
      text: "Could not connect to SkillTrack. Check that the backend is running.",
      icon: "error",
    };
  }

  const detail = xhr.responseJSON?.detail;
  const detailText = typeof detail === "string" ? detail : "";

  if (xhr.status === 401 && /does not exist|unknown user/i.test(detailText)) {
    return {
      title: "User does not exist",
      text: "No account was found for that username.",
      icon: "error",
    };
  }

  if (xhr.status === 401) {
    return {
      title: "Wrong username or password",
      text: "Check your username and password and try again.",
      icon: "error",
    };
  }

  if (xhr.status === 403 && /inactive|blocked|unavailable/i.test(detailText)) {
    return {
      title: "Account inactive or blocked",
      text: "This account cannot sign in. Contact an administrator for help.",
      icon: "warning",
    };
  }

  if (xhr.status === 422) {
    return {
      title: "Invalid login details",
      text: "Enter a valid username and password.",
      icon: "warning",
    };
  }

  if (xhr.status === 429) {
    return {
      title: "Too many attempts",
      text: "Please wait a while before trying again.",
      icon: "warning",
    };
  }

  if (xhr.status >= 500) {
    return {
      title: "Server error",
      text: "SkillTrack could not complete the request. Please try again later.",
      icon: "error",
    };
  }

  return {
    title: "Login failed",
    text: detailText || "The login request could not be completed.",
    icon: "error",
  };
}

//Shows that message
function showRequestFailure(xhr, textStatus) {
  const message = requestFailureMessage(xhr, textStatus);
  return showMessage(message.title, message.text, message.icon);
}

// Redirect user to the dashboard matching their role
function redirectByRole(role) {
  if (role === "trainer") {
    window.location.href = "./pages/trainer/trainer.html";
    return;
  }
  window.location.href = "./pages/admin.html";
}

//Checks a saved token by calling /me
async function restoreSession() {
  const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);
  
  if (!accessToken && !refreshToken) {
    return;
  }

  try {
    const profile = await authApi.getProfile();
    redirectByRole(profile.role);
  } 
  catch (error) {
    if (error.status === 401) {
      clearSession();
      await showMessage(
        "Session expired",
        "Your session has expired. Please log in again.",
        "info"
      );
      return;
    }

    await showRequestFailure(error, error.statusText);
  }
}

//Disables the button and shows the spinner while waiting
function setLoginPending(isPending) {
  $loginButton.prop("disabled", isPending);
  $spinner.toggleClass("d-none", !isPending);
  $submitLabel.text(isPending ? "Signing in..." : "Log in");
}

async function submitLogin() {
  setLoginPending(true);
  try {
    const username = $("#loginUsername").val();
    const password = $("#loginPassword").val();
    const tokens = await authApi.login(username, password);
    saveTokens(tokens);
    const profile = await authApi.getProfile();
    loginModal.hide();
    $loginForm[0].reset();
    $loginForm.validate().resetForm();
    $loginForm.find(".is-invalid").removeClass("is-invalid");
    await Swal.fire({
      title: "Login successful",
      text: "Welcome back to SkillTrack.",
      icon: "success",
      timer: 1500,
      timerProgressBar: true,
      showConfirmButton: false,
    });
    redirectByRole(profile.role);
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  } finally {
    setLoginPending(false);
  }
}

//Both fields are required, and the username can't be only spaces
$.validator.addMethod(
  "notOnlySpaces",
  (value) => /\S/.test(value),
  "Username cannot contain only spaces."
);
$.validator.addMethod(
  "requiredWithoutTrimming",
  (value) => value.length > 0,
  "Password is required."
);

$loginForm.validate({
  errorElement: "div",
  errorClass: "invalid-feedback",
  highlight(element) {
    $(element).addClass("is-invalid");
  },
  unhighlight(element) {
    $(element).removeClass("is-invalid");
  },
  rules: {
    username: {
      required: true,
      notOnlySpaces: true,
    },
    password: {
      requiredWithoutTrimming: true,
    },
  },
  messages: {
    username: {
      required: "Username is required.",
    },
  },
  submitHandler() {
    void submitLogin();
    return false;
  },
});

$(document).on("click", "[data-open-modal]", function () {
  const target = document.getElementById($(this).data("open-modal"));
  if (target) {
    bootstrap.Modal.getOrCreateInstance(target).show();
  }
});

$(document).on("click", "[data-switch-modal]", function () {
  const target = document.getElementById($(this).data("switch-modal"));
  if (target) {
    loginModal.hide();
    bootstrap.Modal.getOrCreateInstance(target).show();
  }
});

void restoreSession();
