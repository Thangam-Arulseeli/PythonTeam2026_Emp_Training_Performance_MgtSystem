import BaseAPI from "../core/base_api.js";
import { apiClient } from "../core/api_client.js";

class TrainerAPI extends BaseAPI {
  constructor() {
    super("trainers");
  }

  getAll(params) {
    return apiClient.request({
      method: "GET",
      url: `${this.resourcePath}/`,
      params,
    });
  }

  getMe() {
    return this.get("me");
  }

  getById(trainerId) {
    return this.get(String(trainerId));
  }

  create(data) {
    return apiClient.request({
      method: "POST",
      url: `${this.resourcePath}/`,
      data,
    });
  }

  update(trainerId, data) {
    return this.patch(String(trainerId), data);
  }

  deactivate(trainerId) {
    return this.patch(`${trainerId}/inactive`);
  }

  activate(trainerId) {
    return this.patch(`${trainerId}/active`);
  }
}

export default new TrainerAPI();
