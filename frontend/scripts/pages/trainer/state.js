// Shared state for the trainer dashboard sections.
export const trainerState = {
  trainer: null,
  trainer_id: null,
  trainer_name: "",
  batches: [],
  coursesById: {},
};

// Save the logged-in trainer's profile, ID, and name for use across sections.
export function setTrainerInfo(trainer) {
  trainerState.trainer = trainer ?? null;
  trainerState.trainer_id = trainer?.trainer_id ?? null;
  trainerState.trainer_name = trainer?.trainer_name ?? "";
}

// Store the trainer's assigned batches.
export function setTrainerBatches(batches) {
  trainerState.batches = Array.isArray(batches) ? batches : [];
}

// Cache a course object by its ID to avoid duplicate lookups.
export function cacheCourse(course) {
  if (course && course.id != null) {
    trainerState.coursesById[course.id] = course;
  }
}
