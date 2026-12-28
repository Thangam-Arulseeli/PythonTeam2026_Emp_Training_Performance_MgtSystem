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

  // Download employee assessment submission
  downloadResultFile(resultId, fileName = "assessment_submission") {
    return apiClient.request({
      method: "GET",
      url: this.buildPath(`results/${resultId}/file`),
      responseType: "blob",
    }).then((blob) => {
      const fileBlob = blob instanceof Blob
        ? blob
        : new Blob([blob]);

      const downloadUrl = window.URL.createObjectURL(fileBlob);

      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);

      link.click();

      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      return true;
    });
  }

  viewResultFile(resultId) {
    return apiClient.request({
        method: "GET",
        url: this.buildPath(`results/${resultId}/file`),
        responseType: "blob"
    }).then(blob => {
        const fileBlob = blob instanceof Blob ? blob : new Blob([blob]);
        const fileUrl = window.URL.createObjectURL(fileBlob);
        window.open(fileUrl, "_blank");
        setTimeout(() => window.URL.revokeObjectURL(fileUrl), 60000);
    });
  }

  downloadResultFile(resultId, fileName) {
    return apiClient.request({
        method: "GET",
        url: this.buildPath(`results/${resultId}/file`),
        responseType: "blob"
    }).then(blob => {
        const fileBlob = blob instanceof Blob ? blob : new Blob([blob]);
        const fileUrl = window.URL.createObjectURL(fileBlob);
        const link = document.createElement("a");
        link.href = fileUrl;
        link.download = fileName || "assessment_submission";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(fileUrl);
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
