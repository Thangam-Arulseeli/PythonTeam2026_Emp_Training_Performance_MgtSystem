import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";

class AttendanceRecordAPI extends BaseAPI {
  constructor() {
    super("attendance/record");
  }

  getMine(params) {
    return this.get("my-attendance", params);
  }

  getBySessionId(sessionId) {
    return this.get(`${sessionId}/records`);
  }

  getById(recordId) {
    return this.get(String(recordId));
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  update(recordId, data) {
    return this.patch(String(recordId), data);
  }
}

export default new AttendanceRecordAPI();
