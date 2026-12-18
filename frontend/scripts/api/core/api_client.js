//creates one shared object, apiClient, that sends all your AJAX requests

import { buildApiUrl } from "./api_url.js";
import { retryAfterTokenRefresh } from "./token_refresh.js";

const JSON_CONTENT_TYPE = "application/json";
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";

//turns the object into JSON text.
function serializeJson(data) 
{
  if (data == null || typeof data === "string") {
    return data;
  }

  return JSON.stringify(data);
}

// Shared jQuery AJAX client with per-request authentication.
export const apiClient = {
  request({ method = "GET", url, data, params, dataType, responseType, converters } = {})
  {
    if (data instanceof FormData) {
      throw new TypeError("FormData must be sent with fileClient.upload().");
    }

    const isUrlEncodedForm = data instanceof URLSearchParams;
    let accessTokenUsed = null;

    const request = () => $.ajax({
      url: buildApiUrl(url),
      method,
      data: method.toUpperCase() === "GET"? params //For GET, sends the query parameters
        : isUrlEncodedForm ? data.toString()
        : serializeJson(data), //For anything else, sends JSON.
      contentType: isUrlEncodedForm ? FORM_CONTENT_TYPE : JSON_CONTENT_TYPE, //Tells the backend which format the body is in.
      processData: !isUrlEncodedForm, //Controls whether jQuery converts the data
      timeout: 30000,
      dataType,
      converters,
      xhrFields: responseType ? { responseType } : undefined,

      //Runs just before each request
      beforeSend(xhr) {
        const token = sessionStorage.getItem("access_token"); //Reads the saved login token
        accessTokenUsed = token;
        if (token) {
          xhr.setRequestHeader("Authorization", `Bearer ${token}`); //Attaches the token, to the header
        }
      },
    });

    const send = (hasRetried = false) =>
      request().catch((error) => {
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