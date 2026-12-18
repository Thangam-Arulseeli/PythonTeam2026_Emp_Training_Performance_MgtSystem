import BaseAPI from "../core/base_api.js";

// Local copy of TrainerAPI because config.js ends with /api, while the backend
// trainer_router uses prefix="/trainers" without /api. Using "../trainers"
// resolves /api/../trainers to /trainers in the browser.
class TrainerLocalAPI extends BaseAPI {
  constructor() {
    super("../trainers");
  }

  // Fetch the currently logged-in trainer's profile details.
  getMe() {
    return this.get("me");
  }
}

export default new TrainerLocalAPI();
