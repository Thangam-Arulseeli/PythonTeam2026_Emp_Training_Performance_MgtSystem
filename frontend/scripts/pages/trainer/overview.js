import attendanceSessionApi from "../../api/attendance/attendance_session_api.js";
import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import assessmentApi from "../../api/evaluation/assessment_api.js";
import batchApi from "../../api/trainer/batch_local_api.js";
import courseApi from "../../api/trainer/course_local_api.js";
import { showApiError } from "../../utils/error_handler.js";
import {
  escapeHtml,
  formatDate,
  formatTime,
} from "../../utils/trainer/formatters.js";
import { cacheCourse, setTrainerBatches, trainerState } from "./state.js";

const $welcomeHeading = $("#overviewWelcomeHeading");
const $todayDate = $("#overviewTodayDate");

const $statMyBatches = $("#statMyBatches");
const $statActiveBatches = $("#statActiveBatches");
const $statTotalTrainees = $("#statTotalTrainees");
const $statUpcomingSessions = $("#statUpcomingSessions");
const $statActiveAssessments = $("#statActiveAssessments");
const $statPendingGrading = $("#statPendingGrading");

const $upcomingSessionsLoading = $("#upcomingSessionsLoading");
const $upcomingSessionsEmpty = $("#upcomingSessionsEmpty");
const $upcomingSessionsList = $("#upcomingSessionsList");

const chartInstances = {
  trainees: null,
  attendance: null,
  assessments: null,
  sessionsLine: null,
};

// Destroy an existing Chart.js instance before recreating it.
function destroyChart(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    chartInstances[key] = null;
  }
}

// Show or hide a chart canvas vs its empty state message.
function setChartEmptyState(canvasId, emptyId, loadingId, hasData) {
  $(`#${loadingId}`).addClass("d-none");
  $(`#${canvasId}`).toggleClass("d-none", !hasData);
  $(`#${emptyId}`).toggleClass("d-none", hasData);
}

// Update the Overview header with the trainer's name and today's date.
export function renderOverviewHeader() {
  const name = trainerState.trainer_name || "Trainer";
  $welcomeHeading.text(`Welcome back, ${name}`);
  $todayDate.text(
    new Date().toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    })
  );
}

// Preload course details so batch dropdowns can display course names.
async function preloadCourses(batches) {
  const uniqueCourseIds = [...new Set(batches.map((b) => b.course_id).filter(Boolean))];
  await Promise.all(
    uniqueCourseIds.map(async (courseId) => {
      if (trainerState.coursesById[courseId]) {
        return;
      }
      try {
        const course = await courseApi.getById(courseId);
        cacheCourse(course);
      } catch {
        // Ignore individual course lookup failures.
      }
    })
  );
}

// Render the Trainees per Batch bar chart.
function renderTraineesChart(batches, traineeCountsByBatch) {
  const canvas = document.getElementById("traineesPerBatchChart");
  destroyChart("trainees");
  const hasData = batches.length > 0 && Boolean(canvas) && typeof Chart !== "undefined";
  setChartEmptyState("traineesPerBatchChart", "traineesChartEmpty", "traineesChartLoading", hasData);
  if (!hasData) {
    return;
  }

  chartInstances.trainees = new Chart(canvas, {
    type: "bar",
    data: {
      labels: batches.map((b) => b.batch_name),
      datasets: [
        {
          label: "Enrolled Trainees",
          data: batches.map((b) => traineeCountsByBatch[b.id] ?? 0),
          backgroundColor: "#723e31",
          hoverBackgroundColor: "#d9b18e",
          borderRadius: 6,
          maxBarThickness: 44,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: { color: "#33231e" },
        },
        tooltip: { enabled: true },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { precision: 0, color: "#33231e" },
          grid: { color: "rgba(217, 177, 142, 0.25)" },
        },
        x: {
          ticks: { color: "#33231e" },
          grid: { display: false },
        },
      },
    },
  });
}

// Render the Attendance Overview (Present vs Absent) doughnut chart.
function renderAttendanceChart(presentCount, absentCount) {
  const canvas = document.getElementById("attendanceOverviewChart");
  destroyChart("attendance");
  const hasData = (presentCount > 0 || absentCount > 0) && Boolean(canvas) && typeof Chart !== "undefined";
  setChartEmptyState("attendanceOverviewChart", "attendanceChartEmpty", "attendanceChartLoading", hasData);
  if (!hasData) {
    return;
  }

  chartInstances.attendance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: ["Present", "Absent"],
      datasets: [
        {
          data: [presentCount, absentCount],
          backgroundColor: ["#723e31", "#d9b18e"],
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#33231e", padding: 16 },
        },
        tooltip: { enabled: true },
      },
    },
  });
}

// Render the Assessment Status (Pending / Submitted / Graded) doughnut chart.
function renderAssessmentStatusChart(statusCounts) {
  const canvas = document.getElementById("assessmentStatusChart");
  destroyChart("assessments");
  const total = statusCounts.Pending + statusCounts.Submitted + statusCounts.Graded;
  const hasData = total > 0 && Boolean(canvas) && typeof Chart !== "undefined";
  setChartEmptyState("assessmentStatusChart", "assessmentChartEmpty", "assessmentChartLoading", hasData);
  if (!hasData) {
    return;
  }

  chartInstances.assessments = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: ["Pending", "Submitted", "Graded"],
      datasets: [
        {
          data: [statusCounts.Pending, statusCounts.Submitted, statusCounts.Graded],
          backgroundColor: ["#d9b18e", "#a67564", "#723e31"],
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#33231e", padding: 16 },
        },
        tooltip: { enabled: true },
      },
    },
  });
}

// Render the Sessions Over Time line chart.
function renderSessionsOverTimeChart(sessions) {
  const canvas = document.getElementById("sessionsOverTimeChart");
  destroyChart("sessionsLine");
  const hasData = sessions.length > 0 && Boolean(canvas) && typeof Chart !== "undefined";
  setChartEmptyState("sessionsOverTimeChart", "sessionsLineChartEmpty", "sessionsLineChartLoading", hasData);
  if (!hasData) {
    return;
  }

  const countsByDate = {};
  sessions.forEach((session) => {
    const key = session.session_date;
    if (key) {
      countsByDate[key] = (countsByDate[key] || 0) + 1;
    }
  });

  const sortedDates = Object.keys(countsByDate).sort();

  chartInstances.sessionsLine = new Chart(canvas, {
    type: "line",
    data: {
      labels: sortedDates.map((d) => formatDate(d)),
      datasets: [
        {
          label: "Sessions",
          data: sortedDates.map((d) => countsByDate[d]),
          borderColor: "#723e31",
          backgroundColor: "rgba(217, 177, 142, 0.35)",
          pointBackgroundColor: "#723e31",
          pointBorderColor: "#ffffff",
          pointRadius: 4,
          tension: 0.3,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: { color: "#33231e" },
        },
        tooltip: { enabled: true },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { precision: 0, color: "#33231e" },
          grid: { color: "rgba(217, 177, 142, 0.25)" },
        },
        x: {
          ticks: { color: "#33231e" },
          grid: { display: false },
        },
      },
    },
  });
}

// Render the next 5 upcoming scheduled sessions, each linking to the attendance page.
function renderUpcomingSessionsList(sessions, batchNameById) {
  $upcomingSessionsLoading.addClass("d-none");

  const todayIso = new Date().toISOString().slice(0, 10);
  const upcoming = sessions
    .filter((s) => s.status === "scheduled" && (!s.session_date || s.session_date >= todayIso))
    .sort((a, b) => {
      const dateCmp = String(a.session_date || "").localeCompare(String(b.session_date || ""));
      if (dateCmp !== 0) {
        return dateCmp;
      }
      return String(a.start_time || "").localeCompare(String(b.start_time || ""));
    })
    .slice(0, 5);

  if (!upcoming.length) {
    $upcomingSessionsList.addClass("d-none");
    $upcomingSessionsEmpty.removeClass("d-none");
    return;
  }

  $upcomingSessionsEmpty.addClass("d-none");
  const itemsHtml = upcoming
    .map((session) => {
      const batchName = batchNameById[session.batch_id] || `Batch #${session.batch_id}`;
      return `
        <a href="./attendance.html" class="upcoming-session-item list-group-item list-group-item-action d-flex justify-content-between align-items-center gap-3 px-3 py-3">
          <div class="min-w-0">
            <div class="fw-semibold text-truncate">${escapeHtml(session.topic || "Session")}</div>
            <div class="small text-muted">${escapeHtml(batchName)}</div>
          </div>
          <div class="text-end flex-shrink-0">
            <div class="small fw-semibold">${escapeHtml(formatDate(session.session_date))}</div>
            <div class="small text-muted">${escapeHtml(formatTime(session.start_time))} - ${escapeHtml(formatTime(session.end_time))}</div>
          </div>
        </a>
      `;
    })
    .join("");

  $upcomingSessionsList.html(itemsHtml).removeClass("d-none");
}

// Hide all Overview loading spinners and show empty states when data cannot load.
function showOverviewEmptyStates() {
  renderTraineesChart([], {});
  renderAttendanceChart(0, 0);
  renderAssessmentStatusChart({ Pending: 0, Submitted: 0, Graded: 0 });
  renderSessionsOverTimeChart([]);
  renderUpcomingSessionsList([], {});
}

// Load summary cards, Chart.js charts, and upcoming sessions in parallel.
export async function loadOverview({ onBatchesLoaded } = {}) {
  renderOverviewHeader();

  if (!trainerState.trainer_id) {
    showOverviewEmptyStates();
    return;
  }

  try {
    const [batchRes, sessionsRes] = await Promise.all([
      batchApi.getByTrainer(trainerState.trainer_id),
      attendanceSessionApi.getMine().catch(() => []),
    ]);

    const batches = batchRes?.items || [];
    const sessions = Array.isArray(sessionsRes) ? sessionsRes : [];
    setTrainerBatches(batches);

    const batchNameById = {};
    batches.forEach((b) => {
      batchNameById[b.id] = b.batch_name;
    });

    $statMyBatches.text(String(batches.length));
    $statActiveBatches.text(String(batches.filter((b) => b.is_active).length));

    const todayIso = new Date().toISOString().slice(0, 10);
    const upcomingCount = sessions.filter(
      (s) => s.status === "scheduled" && (!s.session_date || s.session_date >= todayIso)
    ).length;
    $statUpcomingSessions.text(String(upcomingCount));

    const traineeCountsByBatch = {};
    const assessmentsById = {};

    const [, enrollmentCounts, sessionSummaries, assessmentLists] = await Promise.all([
      preloadCourses(batches),
      Promise.all(
        batches.map(async (batch) => {
          const res = await enrollmentApi
            .getByBatch(batch.id, { page: 1, size: 1 })
            .catch(() => null);
          const count = Number(res?.total) || 0;
          traineeCountsByBatch[batch.id] = count;
          return count;
        })
      ),
      Promise.all(
        sessions.map((session) =>
          attendanceSessionApi.getSummary(session.id).catch(() => null)
        )
      ),
      Promise.all(
        batches.map((batch) =>
          assessmentApi.getAll({ batch_id: batch.id, limit: 100 }).catch(() => null)
        )
      ),
    ]);

    const totalTrainees = enrollmentCounts.reduce((sum, count) => sum + count, 0);
    $statTotalTrainees.text(String(totalTrainees));

    let presentTotal = 0;
    let absentTotal = 0;
    sessionSummaries.forEach((summary) => {
      if (summary) {
        presentTotal += Number(summary.present) || 0;
        absentTotal += Number(summary.absent) || 0;
      }
    });

    assessmentLists.forEach((listRes) => {
      const items = listRes?.assessments || [];
      items.forEach((item) => {
        assessmentsById[item.id] = item;
      });
    });

    const allAssessments = Object.values(assessmentsById);
    const activeAssessmentsCount = allAssessments.filter((a) => a.is_active).length;
    $statActiveAssessments.text(String(activeAssessmentsCount));

    const resultLists = await Promise.all(
      allAssessments.map((assessment) =>
        assessmentApi.getResultsByAssessmentId(assessment.id).catch(() => [])
      )
    );

    const statusCounts = { Pending: 0, Submitted: 0, Graded: 0 };
    resultLists.forEach((results) => {
      (Array.isArray(results) ? results : []).forEach((res) => {
        if (Object.prototype.hasOwnProperty.call(statusCounts, res.status)) {
          statusCounts[res.status] += 1;
        }
      });
    });

    $statPendingGrading.text(String(statusCounts.Submitted));

    renderTraineesChart(batches, traineeCountsByBatch);
    renderAttendanceChart(presentTotal, absentTotal);
    renderAssessmentStatusChart(statusCounts);
    renderSessionsOverTimeChart(sessions);
    renderUpcomingSessionsList(sessions, batchNameById);

    if (typeof onBatchesLoaded === "function") {
      onBatchesLoaded(batches);
    }
  } catch (xhr) {
    showOverviewEmptyStates();
    await showApiError(xhr);
  }
}
