import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";
import { fileClient } from "../core/file_client.js";

class EmployeeAPI extends BaseAPI {
  constructor() {
    super("employees");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getInactive(params) {
    return this.get("inactive_employee", params);
  }

  search(params) {
    return this.get("search", params);
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  update(employeeId, data) {
    return this.patch(String(employeeId), data);
  }

  remove(employeeId) {
    return this.delete(String(employeeId));
  }

  reactivate(employeeId) {
    return this.put(`${employeeId}/reactivate`);
  }

  uploadDocuments(employeeId, { profilePicture, resume } = {}) {
    const formData = new FormData();
    if (profilePicture) {
      formData.append("profile_picture", profilePicture);
    }
    if (resume) {
      formData.append("resume", resume);
    }
    return fileClient.upload({
      url: this.buildPath(`${employeeId}/documents`),
      formData,
    });
  }

  getDocuments(employeeId) {
    return this.get(`${employeeId}/documents`);
  }
}

export default new EmployeeAPI();
