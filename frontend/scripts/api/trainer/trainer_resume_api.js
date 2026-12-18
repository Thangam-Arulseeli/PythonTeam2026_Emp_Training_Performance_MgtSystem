import BaseAPI from "../core/base_api.js";
import { fileClient } from "../core/file_client.js";

class TrainerResumeAPI extends BaseAPI {
  constructor() {
    super("trainers");
  }

  getByTrainerId(trainerId) {
    return this.get(`${trainerId}/resume`);
  }

  upload(trainerId, file) {
    const formData = new FormData();
    formData.append("file", file);
    return fileClient.upload({
      url: this.buildPath(`${trainerId}/resume`),
      formData,
    });
  }
}

export default new TrainerResumeAPI();
