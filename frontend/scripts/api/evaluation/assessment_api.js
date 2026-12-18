import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";
import { fileClient } from "../core/file_client.js";

class AssessmentAPI extends BaseAPI {
  constructor() {
    super("assessment");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getById(assessmentId) {
    return this.get(String(assessmentId));
  }

  getMine() {
    return this.get("my-assessments");
  }

  getResultById(resultId) {
    return this.get(`results/${resultId}`);
  }

  getResultsByAssessmentId(assessmentId) {
    return this.get(`${assessmentId}/results`);
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  update(assessmentId, data) {
    return this.patch(String(assessmentId), data);
  }

  updateActivation(assessmentId, data) {
    return this.patch(`${assessmentId}/activation`, data);
  }

  assign(assessmentId) {
    return this.post(`${assessmentId}/assign`);
  }

  submitResult(resultId, file) {
    const formData = new FormData();
    if (file) {
      formData.append("file", file);
    }
    return fileClient.upload({
      url: this.buildPath(`results/${resultId}/submit`),
      formData,
    });
  }

  gradeResult(resultId, data) {
    return this.post(`results/${resultId}/grade`, data);
  }

  cancelResult(resultId, data) {
    return this.patch(`results/${resultId}/cancel`, data);
  }
}

export default new AssessmentAPI();
