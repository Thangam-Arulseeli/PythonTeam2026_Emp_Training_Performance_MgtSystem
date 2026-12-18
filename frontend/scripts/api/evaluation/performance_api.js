import BaseAPI from "../core/base_api.js";

class PerformanceAPI extends BaseAPI {
  constructor() {
    super("performance");
  }

  getPreview(enrollmentId) {
    return this.get(`preview/${enrollmentId}`);
  }

  evaluate(data) {
    return this.post("evaluate", data);
  }

  updateEvaluation(evaluationId, data) {
    return this.patch(`evaluate/${evaluationId}`, data);
  }

  getByEnrollmentId(enrollmentId) {
    return this.get(`enrollment/${enrollmentId}`);
  }
}

export default new PerformanceAPI();
