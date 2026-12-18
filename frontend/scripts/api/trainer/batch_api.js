import BaseAPI from "../base_api.js";

class BatchAPI extends BaseAPI {
  constructor() {
    // config.js base URL ends with /api, while the /batches router has no /api prefix.
    // The browser normalises /api/../batches to /batches.
    super("/../batches");
  }

  getByTrainer(trainerId) {
    return this.get(`/trainer/${trainerId}`);
  }

  getById(batchId) {
    return this.get(`/${batchId}`);
  }
}

export default new BatchAPI();
