import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";

class CourseAPI extends BaseAPI {
  constructor() {
    super("courses");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getById(courseId) {
    return this.get(String(courseId));
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  update(courseId, data) {
    return this.put(String(courseId), data);
  }

  remove(courseId) {
    return this.delete(String(courseId));
  }
}

export default new CourseAPI();
