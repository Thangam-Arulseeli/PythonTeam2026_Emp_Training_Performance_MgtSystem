import { apiClient } from "./api_client.js";

export default class BaseAPI 
{
  constructor(resourcePath = "") {
    this.resourcePath = resourcePath.replace(/^\/+|\/+$/g, "");
  }

  buildPath(path = "") {
    const endpoint = path.replace(/^\/+|\/+$/g, "");
    return [this.resourcePath, endpoint].filter(Boolean).join("/");
  }

  //Reading data, with optional query parameters
  async get(path = "", params) {
    return await apiClient.request({
      method: "GET",
      url: this.buildPath(path),
      params,
    });
  }

  //POST
  async post(path = "", data) {
    return await apiClient.request({
      method: "POST",
      url: this.buildPath(path),
      data,
    });
  }

  //PUT
  async put(path = "", data) {
    return await apiClient.request({
      method: "PUT",
      url: this.buildPath(path),
      data,
    });
  }

  //PATCH
  async patch(path = "", data) {
    return await apiClient.request({
      method: "PATCH",
      url: this.buildPath(path),
      data,
    });
  }

  //DELETE
  async delete(path = "", data) {
    return await apiClient.request({
      method: "DELETE",
      url: this.buildPath(path),
      data,
    });
  }
}
