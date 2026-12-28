import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";
import { fileClient } from "../core/file_client.js";

class CourseContentAPI extends BaseAPI {
  constructor() {
    super("courses");
  }

  upload(courseId, file) {
    const formData = new FormData();
    formData.append("file", file);
    return fileClient.upload({
      url: this.buildPath(`${courseId}/contents`),
      formData,
    });
  }

  getAll(courseId) {
    return this.get(`${courseId}/contents`);
  }

  download(contentId) {
    return apiClient.request({
      method: "GET",
      url: this.buildPath(`contents/${contentId}/download`),
      dataType: "blob",
      responseType: "blob",
      converters: { "binary blob": true },
    });
  }

  remove(contentId) {
    return this.delete(`contents/${contentId}`);
  }
}

export default new CourseContentAPI();
