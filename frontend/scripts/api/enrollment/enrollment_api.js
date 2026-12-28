import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";

class EnrollmentAPI extends BaseAPI {
  constructor() {
    super("enrollments");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getById(enrollmentId) {
    return this.get(String(enrollmentId));
  }

  getByBatch(batchId, params) {
    return this.get(`batch/${batchId}`, params);
  }

  getByEmployee(employeeId) {
    return this.get(`employee/${employeeId}`);
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  updateStatus(enrollmentId, data) {
    return this.patch(`${enrollmentId}/status`, data);
  }
}

export default new EnrollmentAPI();
