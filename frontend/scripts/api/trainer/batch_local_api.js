import BaseAPI from "../core/base_api.js";

// Local copy of BatchAPI because config.js ends with /api, while the backend
// batch router uses prefix="/batches" without /api. Using "../batches"
// resolves /api/../batches to /batches in the browser.
class BatchLocalAPI extends BaseAPI {
  constructor() {
    super("../batches");
  }

  // Fetch all batches assigned to a specific trainer.
  getByTrainer(trainerId) {
    return this.get(`trainer/${trainerId}`);
  }

  // Fetch a single batch by its ID.
  getById(batchId) {
    return this.get(String(batchId));
  }
}

export default new BatchLocalAPI();
