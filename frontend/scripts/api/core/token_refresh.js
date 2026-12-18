import { buildApiUrl } from "./api_url.js";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";

let refreshPromise = null;
let sessionExpiryHandled = false;

function isExcludedEndpoint(url) {
  const endpoint = String(url || "").split(/[?#]/, 1)[0];
  return /(?:^|\/)auth\/(?:login|register|refresh)\/?$/i.test(endpoint);
}

function clearSessionAndRedirect() {
  if (sessionExpiryHandled) {
    return;
  }

  sessionExpiryHandled = true;
  sessionStorage.clear();
  const indexPath = window.location.pathname.includes("/pages/")
    ? "../index.html"
    : "./index.html";

  void Swal.fire({
    icon: "warning",
    title: "Session expired",
    text: "Your session has expired. Please log in again.",
  }).then(() => {
    window.location.href = indexPath;
  });
}

function requestNewTokens(refreshToken) {
  return new Promise((resolve, reject) => {
    $.ajax({
      url: buildApiUrl("auth/refresh"),
      method: "POST",
      data: JSON.stringify({ refresh_token: refreshToken }),
      contentType: "application/json",
      processData: false,
      timeout: 30000,
    })
      .done(resolve)
      .fail(reject);
  }).then((tokens) => {
    if (
      typeof tokens?.access_token !== "string" ||
      typeof tokens?.refresh_token !== "string"
    ) {
      throw new Error("The refresh response did not contain replacement tokens.");
    }

    sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.access_token);
    sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
    sessionExpiryHandled = false;
    return tokens;
  });
}

function getSharedRefreshPromise(refreshToken) {
  if (refreshPromise) {
    return refreshPromise;
  }

  const currentPromise = requestNewTokens(refreshToken);
  refreshPromise = currentPromise;
  currentPromise.then(
    () => {
      if (refreshPromise === currentPromise) {
        refreshPromise = null;
      }
    },
    () => {
      if (refreshPromise === currentPromise) {
        refreshPromise = null;
      }
    }
  );
  return currentPromise;
}

export function retryAfterTokenRefresh(xhr, url, retryRequest, accessTokenUsed) {
  if (xhr?.status !== 401 || isExcludedEndpoint(url)) {
    return Promise.reject(xhr);
  }

  const currentAccessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  if (accessTokenUsed && currentAccessToken && currentAccessToken !== accessTokenUsed) {
    return Promise.resolve().then(retryRequest);
  }

  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) {
    return Promise.reject(xhr);
  }

  return getSharedRefreshPromise(refreshToken).then(
    () => retryRequest(),
    (refreshError) => {
      if (refreshError?.status >= 400 && refreshError.status < 500) {
        clearSessionAndRedirect();
      }

      return Promise.reject(xhr);
    }
  );
}
