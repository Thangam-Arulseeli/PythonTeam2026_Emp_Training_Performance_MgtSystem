import BaseAPI from "../base_api.js";

class EnrollmentAPI extends BaseAPI {
  constructor() {
    // The enrollments router is mounted at /api/enrollments, matching config.js base URL.
    super("/enrollments");
  }

  getByBatch(batchId, params) {
    return this.get(`/batch/${batchId}`, params);
  }

  getById(enrollmentId) {
    return this.get(`/${enrollmentId}`);
  }

  updateStatus(enrollmentId, payload) {
    return this.patch(`/${enrollmentId}/status`, payload);
  }
}

export default new EnrollmentAPI();
