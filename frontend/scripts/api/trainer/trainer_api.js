import BaseAPI from "../base_api.js";

class TrainerAPI extends BaseAPI {
  constructor() {
    // config.js base URL ends with /api, while the /trainers router has no /api prefix.
    // The browser normalises /api/../trainers to /trainers.
    super("/../trainers");
  }

  getMe() {
    return this.get("/me");
  }
}

export default new TrainerAPI();
