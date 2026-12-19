import authApi from "../api/auth/auth_api.js";
import employeeApi from "../api/employee/employee_api.js";
import enrollmentApi from "../api/enrollment/enrollment_api.js";
import { showApiError } from "../utils/error_handler.js";

const STATUS_BADGE_CLASSES = {
  Enrolled: "bg-success",
  Paused: "bg-warning text-dark",
  Completed: "bg-primary",
  Cancelled: "bg-secondary",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(value) {
  if (!value) {
    return "--";
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString();
}

function renderEnrollmentCard(enrollment) {
  const batch = enrollment.batch || {};
  const course = batch.course || {};
  const trainer = batch.trainer || {};
  const status = enrollment.status || "Enrolled";
  const badgeClass = STATUS_BADGE_CLASSES[status] || "bg-secondary";
  const duration =
    course.duration_value && course.duration_unit
      ? `${course.duration_value} ${course.duration_unit}`
      : "--";

  return `
    <div class="border rounded-3 p-3 mb-3">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
        <div>
          <h3 class="h6 fw-bold mb-1">${escapeHtml(course.course_name || "Untitled Course")}</h3>
          <p class="text-muted small mb-0">
            Batch: <span class="fw-medium">${escapeHtml(batch.batch_name || "--")}</span>
            &middot; Trainer: ${escapeHtml(trainer.trainer_name || "--")}
          </p>
        </div>
        <span class="badge ${badgeClass}">${escapeHtml(status)}</span>
      </div>
      <div class="d-flex flex-wrap gap-3 text-muted small">
        <span>Duration: ${escapeHtml(duration)}</span>
        <span>Schedule: ${escapeHtml(formatDate(batch.start_date))} – ${escapeHtml(formatDate(batch.end_date))}</span>
        <span>Enrolled: ${escapeHtml(formatDate(enrollment.enrollment_date))}</span>
      </div>
      ${
        enrollment.remarks
          ? `<p class="small text-muted mt-2 mb-0">Remarks: ${escapeHtml(enrollment.remarks)}</p>`
          : ""
      }
    </div>
  `;
}

function renderEnrollments(enrollments) {
  const $list = $("#enrollmentsList");
  const activeCount = enrollments.filter((item) => item.status === "Enrolled").length;
  $("#statActiveCourses").text(activeCount);

  if (!enrollments.length) {
    $list.html('<p class="text-muted mb-0">You are not enrolled in any batches yet.</p>');
    return;
  }

  $list.html(enrollments.map(renderEnrollmentCard).join(""));
}

async function initEnrollmentSection() {
  try {
    const profile = await authApi.getProfile();
    if (!profile?.email) {
      return;
    }

    const employeeResult = await employeeApi.search({ email: profile.email });
    const employee = Array.isArray(employeeResult) ? employeeResult[0] : employeeResult;

    const displayName = employee?.full_name || profile.username || profile.email;
    $("#employeeNameNav").text(displayName);
    $("#welcomeHeading").text(`Welcome back, ${displayName}`);

    if (!employee?.employee_id) {
      $("#statActiveCourses").text("0");
      $("#enrollmentsList").html(
        '<p class="text-muted mb-0">No active employee profile found for your account.</p>'
      );
      return;
    }

    const enrollments = await enrollmentApi.getByEmployee(employee.employee_id);
    renderEnrollments(Array.isArray(enrollments) ? enrollments : []);
  } catch (error) {
    $("#enrollmentsList").html(
      '<p class="text-danger mb-0">Unable to load enrollments right now.</p>'
    );
    await showApiError(error);
  }
}

void initEnrollmentSection();
