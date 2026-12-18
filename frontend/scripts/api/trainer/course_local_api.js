import BaseAPI from "../core/base_api.js";

// Local copy of CourseAPI because config.js ends with /api, while the backend
// course router uses prefix="/courses" without /api. Using "../courses"
// resolves /api/../courses to /courses in the browser.
class CourseLocalAPI extends BaseAPI {
  constructor() {
    super("../courses");
  }

  // Fetch a single course by its ID.
  getById(courseId) {
    return this.get(String(courseId));
  }
}

export default new CourseLocalAPI();
