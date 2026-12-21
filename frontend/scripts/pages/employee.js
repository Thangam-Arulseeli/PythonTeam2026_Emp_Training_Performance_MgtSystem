import authApi from "../api/auth/auth_api.js";
import attendanceRecordApi from "../api/attendance/attendance_record_api.js";
import attendanceSessionApi from "../api/attendance/attendance_session_api.js";
import employeeApi from "../api/employee/employee_api.js";
import enrollmentApi from "../api/enrollment/enrollment_api.js";
import assessmentApi from "../api/evaluation/assessment_api.js";
import performanceApi from "../api/evaluation/performance_api.js";
import { showApiError } from "../utils/error_handler.js";

const ENROLLMENT_BADGE_CLASSES = {
  Enrolled: "bg-success",
  Paused: "bg-warning text-dark",
  Completed: "bg-primary",
  Cancelled: "bg-secondary",
};

const ATTENDANCE_BADGE_CLASSES = {
  present: "bg-success",
  absent: "bg-danger",
  unmarked: "bg-secondary",
};

const SESSION_BADGE_CLASSES = {
  scheduled: "bg-primary",
  completed: "bg-success",
  cancelled: "bg-secondary",
};

const ATTENDANCE_PAGE_SIZE = 10;
let attendanceOffset = 0;
let assessmentChartInstance = null;
let performanceChartInstance = null;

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

function formatDateTime(value) {
  if (!value) {
    return "--";
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString();
}

function formatTimeRange(startTime, endTime) {
  if (!startTime && !endTime) {
    return "--";
  }
  const formatPart = (timeStr) => String(timeStr || "").slice(0, 5);
  return `${formatPart(startTime)} – ${formatPart(endTime)}`;
}

// ---------- Enrollments ----------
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

// ---------- Upcoming Sessions ----------
function renderUpcomingSessions(sessions) {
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

// ---------- Assessments Summary ----------
function renderAssessmentChart(pending, submitted, graded, cancelled) {
  const canvas = document.getElementById("assessmentSummaryChart");
  if (!canvas || typeof Chart === "undefined") {
    return;
  }

  if (assessmentChartInstance) {
    assessmentChartInstance.destroy();
  }

  const hasData = pending + submitted + graded + cancelled > 0;
  assessmentChartInstance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: hasData
        ? ["Pending", "Submitted", "Graded", "Cancelled"]
        : ["No Assessments"],
      datasets: [
        {
          data: hasData ? [pending, submitted, graded, cancelled] : [1],
          backgroundColor: hasData
            ? ["#d9b18e", "#a67564", "#723e31", "#adb5bd"]
            : ["#e9ecef"],
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "65%",
      plugins: {
        legend: { display: false },
        tooltip: { enabled: hasData },
      },
    },
  });
}

function renderAssessmentSummary(assessments) {
  const total = assessments.length;
  const pending = assessments.filter((a) => a.status === "Pending").length;
  const submitted = assessments.filter((a) => a.status === "Submitted").length;
  const graded = assessments.filter((a) => a.status === "Graded").length;
  const cancelled = assessments.filter((a) => a.status === "Cancelled").length;

  $("#statPendingAssessments").text(pending);
  $("#assessmentCountPending").text(pending);
  $("#assessmentCountSubmitted").text(submitted);
  $("#assessmentCountGraded").text(graded);
  $("#assessmentCountTotal").text(total);

  renderAssessmentChart(pending, submitted, graded, cancelled);

  if (!total) {
    $("#assessmentSummaryBadge").text("0 Assigned");
    $("#assessmentSummaryText")
      .removeClass("d-none")
      .text("No assessments assigned yet.");
    return;
  }

  $("#assessmentSummaryBadge").text(`${pending} Pending`);
  $("#assessmentSummaryText").addClass("d-none").text("");
}

// ---------- Performance Summary ----------
function renderPerformanceChart(evaluation) {
  const canvas = document.getElementById("performanceSummaryChart");
  if (!canvas || typeof Chart === "undefined") {
    return;
  }

  if (performanceChartInstance) {
    performanceChartInstance.destroy();
  }

  const values = evaluation
    ? [
        Number(evaluation.assessment_score_pct ?? 0),
        Number(evaluation.attendance_pct ?? 0),
        Number(evaluation.communication_score ?? 0),
        Number(evaluation.behaviour_score ?? 0),
        Number(evaluation.teamwork_score ?? 0),
      ]
    : [0, 0, 0, 0, 0];

  performanceChartInstance = new Chart(canvas, {
    type: "bar",
    data: {
      labels: ["Assessment", "Attendance", "Comm.", "Behaviour", "Teamwork"],
      datasets: [
        {
          data: values,
          backgroundColor: "#723e31",
          borderRadius: 4,
          barThickness: 14,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { min: 0, max: 100, ticks: { stepSize: 50, font: { size: 10 } } },
        y: { ticks: { font: { size: 11 } }, grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
      },
    },
  });
}

async function loadPerformanceSummary(enrollments) {
  if (!enrollments.length) {
    $("#statLatestGrade").text("--");
    $("#performanceSummaryBadge").text("No Enrollments");
    $("#performanceScoreValue").text("--");
    $("#performanceGradeText").text("Grade: --");
    $("#performanceSummaryText").text("Enroll in a batch to receive evaluations.");
    renderPerformanceChart(null);
    return;
  }

  const results = await Promise.allSettled(
    enrollments.map((item) => performanceApi.getByEnrollmentId(item.enrollment_id))
  );

  const evaluations = results
    .filter((res) => res.status === "fulfilled" && res.value)
    .map((res) => res.value);

  if (!evaluations.length) {
    $("#statLatestGrade").text("--");
    $("#performanceSummaryBadge").text("Not Evaluated");
    $("#performanceScoreValue").text("--");
    $("#performanceGradeText").text("Grade: --");
    $("#performanceSummaryText").text("No evaluation published yet.");
    renderPerformanceChart(null);
    return;
  }

  evaluations.sort((a, b) => new Date(b.evaluated_at || b.created_at) - new Date(a.evaluated_at || a.created_at));
  const latest = evaluations[0];

  $("#statLatestGrade").text(latest.grade || "--");
  $("#performanceSummaryBadge").text(latest.is_certified ? "Certified" : "Evaluated");
  $("#performanceScoreValue").text(`${latest.final_score}%`);
  $("#performanceGradeText").text(`Grade: ${latest.grade || "--"}`);
  $("#performanceSummaryText").text(
    latest.feedback ? `"${latest.feedback}"` : "Evaluation completed."
  );
  renderPerformanceChart(latest);
}

// ---------- Attendance ----------
function renderAttendanceSummaryAndStat(records) {
  const present = records.filter((r) => r.status === "present").length;
  const absent = records.filter((r) => r.status === "absent").length;
  const unmarked = records.filter((r) => r.status === "unmarked").length;
  const markedTotal = present + absent;
  const rate = markedTotal > 0 ? `${Math.round((present / markedTotal) * 100)}%` : "--";

  $("#statAttendanceRate").text(rate);
  $("#attendanceSummary").html(`
    <span class="badge bg-success">Present: ${present}</span>
    <span class="badge bg-danger">Absent: ${absent}</span>
    <span class="badge bg-secondary">Unmarked: ${unmarked}</span>
  `);
}

function renderAttendanceTable(data) {
  const records = Array.isArray(data?.results) ? data.results : [];
  const summary = data?.summary || {};
  const total = Number(summary.total ?? records.length);
  const limit = Number(summary.limit ?? ATTENDANCE_PAGE_SIZE);
  const offset = Number(summary.offset ?? attendanceOffset);

  const $tbody = $("#attendanceTableBody");

  if (!records.length) {
    $tbody.html(
      '<tr><td colspan="4" class="text-center text-muted py-4">No attendance records found.</td></tr>'
    );
    $("#attendancePageInfo").text("0 records");
    $("#attendancePrevBtn").prop("disabled", true);
    $("#attendanceNextBtn").prop("disabled", true);
    return;
  }

  $tbody.html(
    records
      .map((record) => {
        const badgeClass = ATTENDANCE_BADGE_CLASSES[record.status] || "bg-secondary";
        return `
          <tr>
            <td>#${escapeHtml(record.session_id)}</td>
            <td>${escapeHtml(formatDate(record.marked_at))}</td>
            <td><span class="badge ${badgeClass} text-capitalize">${escapeHtml(record.status)}</span></td>
            <td>${escapeHtml(formatDateTime(record.marked_at))}</td>
          </tr>
        `;
      })
      .join("")
  );

  const start = offset + 1;
  const end = Math.min(offset + records.length, total);
  $("#attendancePageInfo").text(`Showing ${start}–${end} of ${total}`);
  $("#attendancePrevBtn").prop("disabled", offset <= 0);
  $("#attendanceNextBtn").prop("disabled", offset + limit >= total);
}

async function loadAttendancePage(offset) {
  attendanceOffset = Math.max(0, offset);
  const data = await attendanceRecordApi.getMine({
    limit: ATTENDANCE_PAGE_SIZE,
    offset: attendanceOffset,
  });
  renderAttendanceTable(data);
}

// ---------- Profile & Documents ----------
function renderProfile(employee, userProfile) {
  const rows = [
    ["Employee ID", employee?.employee_id ?? "--"],
    ["Full Name", employee?.full_name || userProfile?.username || "--"],
    ["Email", employee?.email || userProfile?.email || "--"],
    ["Department", employee?.department || "--"],
    ["Phone", employee?.phone || "--"],
    ["Joining Date", formatDate(employee?.joining_date)],
    ["Date of Birth", formatDate(employee?.date_of_birth)],
  ];

  $("#employeeProfileDetails").html(`
    <dl class="row mb-0">
      ${rows
        .map(
          ([label, val]) => `
            <dt class="col-sm-4 text-muted fw-normal small mb-2">${escapeHtml(label)}</dt>
            <dd class="col-sm-8 fw-medium mb-2">${escapeHtml(val)}</dd>
          `
        )
        .join("")}
    </dl>
  `);
}

function renderDocuments(docResponse) {
  const docs = Array.isArray(docResponse?.documents) ? docResponse.documents : [];
  const $list = $("#employeeDocumentsList");

  if (!docs.length) {
    $list.html('<p class="text-muted mb-0">No documents uploaded yet.</p>');
    return;
  }

  $list.html(
    docs
      .map((doc) => {
        const label =
          doc.document_type === "profile_picture" ? "Profile Picture" : "Resume";
        const fileName = String(doc.file_path || "").split(/[\\/]/).pop() || doc.file_path;
        return `
          <div class="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center gap-2">
            <div>
              <p class="fw-semibold mb-0">${escapeHtml(label)}</p>
              <p class="text-muted small mb-0">${escapeHtml(fileName)}</p>
            </div>
            <span class="text-muted small">${escapeHtml(formatDate(doc.uploaded_at))}</span>
          </div>
        `;
      })
      .join("")
  );
}

// ---------- Bootstrap Dashboard ----------
async function initEmployeeDashboard() {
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
    renderProfile(employee, profile);

    if (!employee?.employee_id) {
      $("#statActiveCourses").text("0");
      $("#enrollmentsList").html(
        '<p class="text-muted mb-0">No active employee profile found for your account.</p>'
      );
      $("#employeeDocumentsList").html(
        '<p class="text-muted mb-0">No documents available.</p>'
      );
      return;
    }

    const [
      enrollmentsRes,
      sessionsRes,
      assessmentsRes,
      attendanceSummaryRes,
      attendancePageRes,
      documentsRes,
    ] = await Promise.allSettled([
      enrollmentApi.getByEmployee(employee.employee_id),
      attendanceSessionApi.getMine(),
      assessmentApi.getMine(),
      attendanceRecordApi.getMine({ limit: 100, offset: 0 }),
      attendanceRecordApi.getMine({ limit: ATTENDANCE_PAGE_SIZE, offset: 0 }),
      employeeApi.getDocuments(employee.employee_id),
    ]);

    const enrollments =
      enrollmentsRes.status === "fulfilled" && Array.isArray(enrollmentsRes.value)
        ? enrollmentsRes.value
        : [];
    renderEnrollments(enrollments);
    void loadPerformanceSummary(enrollments);

    if (sessionsRes.status === "fulfilled" && Array.isArray(sessionsRes.value)) {
      renderUpcomingSessions(sessionsRes.value);
    } else {
      $("#upcomingSessionsList").html(
        '<p class="text-muted mb-0">Unable to load upcoming sessions.</p>'
      );
    }

    if (assessmentsRes.status === "fulfilled" && Array.isArray(assessmentsRes.value)) {
      renderAssessmentSummary(assessmentsRes.value);
    } else {
      $("#statPendingAssessments").text("0");
      $("#assessmentSummaryBadge").text("Unavailable");
      $("#assessmentSummaryText").text("Unable to load assessment summary right now.");
    }

    if (attendanceSummaryRes.status === "fulfilled") {
      const allRecords = Array.isArray(attendanceSummaryRes.value?.results)
        ? attendanceSummaryRes.value.results
        : [];
      renderAttendanceSummaryAndStat(allRecords);
    }

    if (attendancePageRes.status === "fulfilled") {
      renderAttendanceTable(attendancePageRes.value);
    } else {
      $("#attendanceTableBody").html(
        '<tr><td colspan="4" class="text-center text-danger py-4">Unable to load attendance records.</td></tr>'
      );
    }

    if (documentsRes.status === "fulfilled") {
      renderDocuments(documentsRes.value);
    } else {
      $("#employeeDocumentsList").html(
        '<p class="text-muted mb-0">Unable to load documents.</p>'
      );
    }
  } catch (error) {
    await showApiError(error);
  }
}

$("#attendancePrevBtn").on("click", () => {
  void loadAttendancePage(attendanceOffset - ATTENDANCE_PAGE_SIZE).catch((error) =>
    showApiError(error)
  );
});

$("#attendanceNextBtn").on("click", () => {
  void loadAttendancePage(attendanceOffset + ATTENDANCE_PAGE_SIZE).catch((error) =>
    showApiError(error)
  );
});

void initEmployeeDashboard();
