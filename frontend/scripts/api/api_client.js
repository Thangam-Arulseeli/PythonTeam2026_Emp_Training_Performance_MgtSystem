//creates one shared object, apiClient, that sends all your AJAX requests

import { API_BASE_URL } from "../config.js";

const JSON_CONTENT_TYPE = "application/json";
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";

function buildUrl(path) 
{
  /*
    Removes / at the end of the base address
    Removes / at the start of the path
    Joins them with exactly one /.
  */
  return `${API_BASE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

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

  request( { method = "GET", url, data, params } = {} ) 
  {
    const isFormData = data instanceof URLSearchParams; //check if its a form data

    return $.ajax(
    {
      url: buildUrl(url),
      method,
      data: method.toUpperCase() === "GET"? params //For GET, sends the query parameters
        : isFormData ? data.toString()  
        : serializeJson(data), //For anything else, sends JSON.
      contentType: isFormData ? FORM_CONTENT_TYPE : JSON_CONTENT_TYPE, //Tells the backend which format the body is in.
      processData: !isFormData, //Controls whether jQuery converts the data
      timeout: 30000,
      
      //Runs just before each request
      beforeSend(xhr) {
        const token = sessionStorage.getItem("access_token"); //Reads the saved login token
        if (token) {
          xhr.setRequestHeader("Authorization", `Bearer ${token}`); //Attaches the token, to the header
        }
      },
    });
  },
};
