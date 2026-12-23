import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";

class BatchAPI extends BaseAPI {
  constructor() {
    super("batches");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getById(batchId) {
    return this.get(String(batchId));
  }

  getByCourse(courseId) {
    return this.get(`course/${courseId}`);
  }

  getByTrainer(trainerId) {
    return this.get(`trainer/${trainerId}`);
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  update(batchId, data) {
    return this.put(String(batchId), data);
  }

  updateStatus(batchId, data) {
    return this.patch(`${batchId}/status`, data);
  }

  updateEndDate(batchId, data) {
    return this.patch(`${batchId}/end-date`, data);
  }

  activate(batchId) {
    return this.patch(`${batchId}/activate`);
  }

  remove(batchId) {
    return this.delete(String(batchId));
  }
  getMyEnrolled() {
    return this.get("my-enrolled");
  }
}

export default new BatchAPI();
