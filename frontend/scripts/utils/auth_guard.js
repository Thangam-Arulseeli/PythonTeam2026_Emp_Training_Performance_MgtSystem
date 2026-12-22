import authApi from "../api/auth/auth_api.js";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const ROLE_KEY = "role";

export const ROLE_DASHBOARD_PATHS = {
  admin: "admin.html",
  employee: "employee.html",
  trainer: "trainer.html",
};

export function normalizeRole(role) {
  return typeof role === "string" ? role.trim().toLowerCase() : "";
}

export function getDashboardPathForRole(role) {
  const normalizedRole = normalizeRole(role);
  return Object.prototype.hasOwnProperty.call(
    ROLE_DASHBOARD_PATHS,
    normalizedRole
  )
    ? ROLE_DASHBOARD_PATHS[normalizedRole]
    : null;
}

export function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  sessionStorage.removeItem(ROLE_KEY);
}

export async function guardDashboard(expectedRole) {
  const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);

  if (!accessToken && !refreshToken) {
    window.location.href = "../index.html";
    return false;
  }

  let profile;
  try {
    profile = await authApi.getProfile();
  } catch {
    return false;
  }

  const role = normalizeRole(profile.role);
  const dashboardPath = getDashboardPathForRole(role);
  if (!dashboardPath) {
    clearSession();
    await Swal.fire({
      icon: "error",
      title: "Unable to identify account",
      text: "Your account role is missing or unsupported.",
    });
    window.location.href = "../index.html";
    return false;
  }

  sessionStorage.setItem(ROLE_KEY, role);
  const allowedRoles = Array.isArray(expectedRole)
    ? expectedRole.map(normalizeRole)
    : String(expectedRole || "")
        .split(",")
        .map(normalizeRole)
        .filter(Boolean);

  if (!allowedRoles.includes(role)) {
    window.location.href = `./${dashboardPath}`;
    return false;
  }

  return true;
}

export async function logout() {
  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);

  try {
    if (refreshToken) {
      await authApi.logout(refreshToken);
    }
  } catch {
    // The API client reports the request failure; local credentials are cleared below.
  } finally {
    clearSession();
    window.location.href = "../index.html";
  }
}
