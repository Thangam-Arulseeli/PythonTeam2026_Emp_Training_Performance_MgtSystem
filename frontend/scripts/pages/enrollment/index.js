import authApi from "../../api/auth/auth_api.js";
import { getDashboardPathForRole } from "../../utils/auth_guard.js";
import { showApiError } from "../../utils/error_handler.js";
import { loadNavbarUserName } from "../../utils/profile.js";
import { bindBatchSelector, loadBatches } from "./batches.js";
import {
  bindEmployeesDirectoryEvents,
  loadEmployees,
  setEnrollmentContext,
} from "./employees_directory.js";
import {
  bindEnrolledStudentsEvents,
  loadBatchEnrollments,
} from "./enrolled_students.js";

let selectedBatchId = null;

function handleEnrolledSetChanged(enrolledIds) {
  setEnrollmentContext(selectedBatchId, enrolledIds);
}

bindBatchSelector(async (batchId) => {
  selectedBatchId = batchId;
  await loadBatchEnrollments(selectedBatchId, 1, handleEnrolledSetChanged);
});

bindEnrolledStudentsEvents({
  getSelectedBatchId: () => selectedBatchId,
  onEnrolledSetChanged: handleEnrolledSetChanged,
});

bindEmployeesDirectoryEvents({
  onEnrolled: () => loadBatchEnrollments(selectedBatchId, 1, handleEnrolledSetChanged),
});

async function initEnrollmentPage() {
  try {
    const profile = await authApi.getProfile();
    if (profile) {
      try {
        await loadNavbarUserName({ profile });
      } catch (error) {
        await showApiError(error);
      }
      const dashPath = getDashboardPathForRole(profile.role);
      if (dashPath) {
        $("#backToDashboardLink").attr("href", `./${dashPath}`);
      }
      $("#backToDashboardLink").addClass("nav-link");
    }

    await Promise.allSettled([loadBatches(), loadEmployees(0)]);
  } catch (error) {
    await showApiError(error);
  }
}

void initEnrollmentPage();
