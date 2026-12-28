import { escapeHtml, formatDate, formatTimeRange } from "../../utils/formatters.js";

const ENROLLMENT_BADGE_CLASSES = {
  Enrolled: "bg-success",
  Paused: "bg-warning text-dark",
  Completed: "bg-primary",
  Cancelled: "bg-secondary",
};

const SESSION_BADGE_CLASSES = {
  scheduled: "bg-primary",
  completed: "bg-success",
  cancelled: "bg-secondary",
};

function renderEnrollmentCard(enrollment) {
  const batch = enrollment.batch || {};
  const course = batch.course || {};
  const trainer = batch.trainer || {};
  const status = enrollment.status || "Enrolled";
  const badgeClass = ENROLLMENT_BADGE_CLASSES[status] || "bg-secondary";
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

export function renderEnrollments(enrollments) {
  const $list = $("#enrollmentsList");
  const activeCount = enrollments.filter((item) => item.status === "Enrolled").length;
  $("#statActiveCourses").text(activeCount);

  if (!enrollments.length) {
    $list.html('<p class="text-muted mb-0">You are not enrolled in any batches yet.</p>');
    return;
  }

  $list.html(enrollments.map(renderEnrollmentCard).join(""));
}

export function renderUpcomingSessions(sessions) {
  const $list = $("#upcomingSessionsList");
  const scheduled = sessions.filter((s) => s.status === "scheduled");
  const displaySessions = scheduled.length ? scheduled : sessions;

  if (!displaySessions.length) {
    $list.html('<p class="text-muted mb-0">No sessions scheduled.</p>');
    return;
  }

  $list.html(
    displaySessions
      .slice(0, 5)
      .map((session) => {
        const badgeClass = SESSION_BADGE_CLASSES[session.status] || "bg-secondary";
        return `
          <div class="border rounded-3 p-3 mb-2">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
              <h3 class="h6 fw-semibold mb-0">${escapeHtml(session.topic)}</h3>
              <span class="badge ${badgeClass} text-capitalize">${escapeHtml(session.status)}</span>
            </div>
            <p class="text-muted small mb-0">
              ${escapeHtml(formatDate(session.session_date))} &middot;
              ${escapeHtml(formatTimeRange(session.start_time, session.end_time))}
            </p>
          </div>
        `;
      })
      .join("")
  );
}
