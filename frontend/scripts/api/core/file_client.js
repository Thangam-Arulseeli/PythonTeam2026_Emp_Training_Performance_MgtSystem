// Shared jQuery AJAX client for file uploads only (multipart/form-data)

import { buildApiUrl } from "./api_url.js";
import { retryAfterTokenRefresh } from "./token_refresh.js";

export const fileClient = {
  upload(options = {}) {
    const { method = "POST", url, formData, onProgress } = options;
    let accessTokenUsed = null;
    const send = (hasRetried = false) =>
      $.ajax({
        url: buildApiUrl(url),
        method,
        data: formData,
        contentType: false,   // the browser adds multipart/form-data and the boundary
        processData: false,   // send the FormData as it is
        timeout: 120000,      // uploads get 2 minutes

        beforeSend(xhr) {
          const token = sessionStorage.getItem("access_token");
          accessTokenUsed = token;
          if (token) {
            xhr.setRequestHeader("Authorization", `Bearer ${token}`);
          }
        },

        // Optional upload progress, for a progress bar
        xhr() {
          const xhr = $.ajaxSettings.xhr();
          if (onProgress && xhr.upload) {
            xhr.upload.addEventListener("progress", (e) => {
              if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
            });
          }
          return xhr;
        },
      }).catch((error) => {
        if (error.status !== 401 || hasRetried) {
          throw error;
        }

        return retryAfterTokenRefresh(
          error,
          url,
          () => send(true),
          accessTokenUsed
        );
      });

    return send();
  },
};