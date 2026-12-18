import BaseAPI from "../base_api.js";

class CourseAPI extends BaseAPI {
  constructor() {
    // config.js base URL ends with /api, while the /courses router has no /api prefix.
    // The browser normalises /api/../courses to /courses.
    super("/../courses");
  }

  getById(courseId) {
    return this.get(`/${courseId}`);
  }
}

export default new CourseAPI();
