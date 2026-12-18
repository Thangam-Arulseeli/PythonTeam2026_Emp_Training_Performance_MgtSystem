import BaseAPI from "../base_api.js";

class AttendanceAPI extends BaseAPI {
  constructor() {
    // Both attendance routers are mounted under /api/attendance/*, matching config.js base URL.
    super("/attendance");
  }

  createSession(payload) {
    return this.post("/session/create", payload);
  }

  getSessions(filters) {
    return this.get("/session/", filters);
  }

  getMySessions() {
    return this.get("/session/my-sessions");
  }

  getSessionById(sessionId) {
    return this.get(`/session/${sessionId}`);
  }

  updateSession(sessionId, payload) {
    return this.patch(`/session/${sessionId}/update-session`, payload);
  }

  completeSession(sessionId) {
    return this.patch(`/session/${sessionId}/complete`);
  }

  getSessionSummary(sessionId) {
    return this.get(`/session/${sessionId}/summary`);
  }

  createRecord(payload) {
    return this.post("/record/", payload);
  }

  getRecordsBySession(sessionId) {
    return this.get(`/record/${sessionId}/records`);
  }

  updateRecord(recordId, payload) {
    return this.patch(`/record/${recordId}`, payload);
  }
}

export default new AttendanceAPI();
