function getValidationField(detail) {
  if (!Array.isArray(detail)) {
    return null;
  }

  for (const error of detail) {
    const location = Array.isArray(error?.loc) ? error.loc : [];
    const field = location.filter((part) => typeof part === "string").pop();
    if (field && field !== "body" && field !== "query" && field !== "path") {
      return field;
    }
  }

  return null;
}

function getBackendDetail(xhr) {
  const detail = xhr.responseJSON?.detail;
  return typeof detail === "string" ? detail : null;
}

export function getApiErrorMessage(xhr, { isLogin = false, textStatus = "" } = {}) {
  if (textStatus === "timeout" || xhr.statusText === "timeout") {
    return "The server took too long to respond.";
  }

  if (xhr.status === 0) {
    return "Could not connect to the server.";
  }

  if (isLogin && xhr.status === 401) {
    return "Incorrect email or password.";
  }

  if ([400, 403, 404, 409].includes(xhr.status)) {
    return getBackendDetail(xhr) || "The request could not be completed.";
  }

  if (xhr.status === 422) {
    const field = getValidationField(xhr.responseJSON?.detail);
    return field ? `Invalid value for ${field}.` : "Please check the submitted fields.";
  }

  if (xhr.status >= 500) {
    return "Server error. Please try again later.";
  }

  return getBackendDetail(xhr) || "The request could not be completed.";
}

export function showApiError(xhr, options = {}) {
  return Swal.fire({
    icon: "error",
    title: "Request failed",
    text: getApiErrorMessage(xhr, options),
  });
}
