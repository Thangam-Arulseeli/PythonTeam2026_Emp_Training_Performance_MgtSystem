import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";

class AttendanceSessionAPI extends BaseAPI {
  constructor() {
    super("attendance/session");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getMine() {
    return this.get("my-sessions");
  }

  getById(sessionId) {
    return this.get(String(sessionId));
  }

  getByTrainerId(trainerId) {
    return this.get(`${trainerId}/trainer`);
  }

  getSummary(sessionId) {
    return this.get(`${sessionId}/summary`);
  }

  create(data) {
    return this.post("create", data);
  }

  update(sessionId, data) {
    return this.patch(`${sessionId}/update-session`, data);
  }

  complete(sessionId) {
    return this.patch(`${sessionId}/complete`);
  }
}

export default new AttendanceSessionAPI();
