import attendanceRecordApi from "../../api/attendance/attendance_record_api.js";
import attendanceSessionApi from "../../api/attendance/attendance_session_api.js";
import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import { showApiError } from "../../utils/error_handler.js";
import {
  escapeHtml,
  formatDate,
  formatTime,
  renderSessionStatusBadge,
} from "../../utils/trainer/formatters.js";
import { trainerState } from "./state.js";

const $attendanceBatchSelect = $("#attendanceBatchSelect");
const $newSessionBtn = $("#newSessionBtn");
const $attendanceLoading = $("#attendanceLoading");
const $attendanceEmpty = $("#attendanceEmpty");
const $attendanceEmptyText = $("#attendanceEmptyText");
const $attendanceTableWrap = $("#attendanceTableWrap");
const $attendanceTableBody = $("#attendanceTableBody");
const $statUpcomingSessions = $("#statUpcomingSessions");

const sessionFormModalEl = document.getElementById("sessionFormModal");
const sessionFormModal = sessionFormModalEl
  ? bootstrap.Modal.getOrCreateInstance(sessionFormModalEl)
  : null;
const $sessionForm = $("#sessionForm");
const $sessionFormTitle = $("#sessionFormModalLabel");
const $sessionIdInput = $("#sessionIdInput");
const $sessionBatchIdInput = $("#sessionBatchIdInput");
const $sessionDateInput = $("#sessionDateInput");
const $sessionStartTimeInput = $("#sessionStartTimeInput");
const $sessionEndTimeInput = $("#sessionEndTimeInput");
const $sessionTopicInput = $("#sessionTopicInput");
const $sessionStatusSelect = $("#sessionStatusSelect");
const $sessionDescriptionInput = $("#sessionDescriptionInput");

const sessionAttendanceModalEl = document.getElementById("sessionAttendanceModal");
const sessionAttendanceModal = sessionAttendanceModalEl
  ? bootstrap.Modal.getOrCreateInstance(sessionAttendanceModalEl)
  : null;
const $sessionAttendanceLoading = $("#sessionAttendanceLoading");
const $sessionAttendanceContent = $("#sessionAttendanceContent");
const $attendanceRecordsBody = $("#attendanceRecordsBody");

let allMySessions = [];
let currentBatchId = null;
let activeSession = null;
let recordsByEnrollmentId = {};

// Toggle loading, empty, and table states in the Attendance section.
function setAttendanceViewState({ loading = false, empty = false, emptyMessage = "" }) {
  $attendanceLoading.toggleClass("d-none", !loading);
  $attendanceEmpty.toggleClass("d-none", !empty);
  $attendanceTableWrap.toggleClass("d-none", loading || empty);
  if (emptyMessage) {
    $attendanceEmptyText.text(emptyMessage);
  }
}

// Toggle the spinner and disabled state on the session form submit button.
function setSessionSubmitPending(isPending) {
  const $btn = $sessionForm.find('button[type="submit"]');
  $btn.prop("disabled", isPending);
  $btn.find(".spinner-border").toggleClass("d-none", !isPending);
  $btn.find(".submit-label").text(isPending ? "Saving..." : "Save session");
}

// Update the Upcoming Sessions card in Overview using scheduled sessions.
function updateUpcomingSessionsStat() {
  const upcomingCount = allMySessions.filter(
    (session) => session.status === "scheduled"
  ).length;
  $statUpcomingSessions.text(String(upcomingCount));
}

// Render sessions belonging to the currently selected batch.
function renderSessionsForSelectedBatch() {
  if (!trainerState.batches.length) {
    setAttendanceViewState({ empty: true, emptyMessage: "No batches assigned yet." });
    return;
  }

  if (!currentBatchId) {
    setAttendanceViewState({
      empty: true,
      emptyMessage: "Select a batch to view attendance sessions.",
    });
    return;
  }

  const batchSessions = allMySessions
    .filter((session) => Number(session.batch_id) === Number(currentBatchId))
    .sort((a, b) => String(b.session_date).localeCompare(String(a.session_date)));

  if (!batchSessions.length) {
    setAttendanceViewState({
      empty: true,
      emptyMessage: "No attendance sessions for this batch yet.",
    });
    return;
  }

  const rowsHtml = batchSessions
    .map((session) => {
      const completeBtn =
        session.status === "scheduled"
          ? `<button type="button" class="btn btn-outline-primary btn-sm rounded-pill js-complete-session-btn" data-session-id="${session.id}">Mark complete</button>`
          : "";
      return `
        <tr>
          <td class="fw-semibold">${escapeHtml(formatDate(session.session_date))}</td>
          <td>${escapeHtml(formatTime(session.start_time))} - ${escapeHtml(formatTime(session.end_time))}</td>
          <td>${escapeHtml(session.topic)}</td>
          <td>${renderSessionStatusBadge(session.status)}</td>
          <td class="text-end">
            <div class="d-inline-flex flex-wrap justify-content-end gap-1">
              <button
                type="button"
                class="btn btn-primary btn-sm rounded-pill js-mark-attendance-btn"
                data-session-id="${session.id}"
              >
                Attendance
              </button>
              <button
                type="button"
                class="btn btn-outline-primary btn-sm rounded-pill js-edit-session-btn"
                data-session-id="${session.id}"
              >
                Edit
              </button>
              ${completeBtn}
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  $attendanceTableBody.html(rowsHtml);
  setAttendanceViewState({ loading: false, empty: false });
}

// Populate the batch dropdown in the Attendance section.
export function populateAttendanceBatchDropdown() {
  const batches = trainerState.batches;

  if (!batches.length) {
    $attendanceBatchSelect.html('<option value="">No batches assigned yet</option>');
    $attendanceBatchSelect.prop("disabled", true);
    $newSessionBtn.prop("disabled", true);
    currentBatchId = null;
    renderSessionsForSelectedBatch();
    return;
  }

  $attendanceBatchSelect.prop("disabled", false);
  $newSessionBtn.prop("disabled", false);

  const optionsHtml = batches
    .map((batch) => {
      const courseName =
        trainerState.coursesById[batch.course_id]?.course_name || `Course #${batch.course_id}`;
      return `<option value="${batch.id}">${escapeHtml(batch.batch_name)} (${escapeHtml(courseName)})</option>`;
    })
    .join("");

  $attendanceBatchSelect.html(optionsHtml);
  if (!currentBatchId || !batches.some((b) => b.id === currentBatchId)) {
    currentBatchId = batches[0].id;
  }
  $attendanceBatchSelect.val(String(currentBatchId));
  renderSessionsForSelectedBatch();
}

// Fetch all attendance sessions for the logged-in trainer.
export async function loadMySessions() {
  setAttendanceViewState({ loading: true });

  try {
    const sessions = await attendanceSessionApi.getMine();
    allMySessions = Array.isArray(sessions) ? sessions : [];
    updateUpcomingSessionsStat();
    renderSessionsForSelectedBatch();
  } catch (xhr) {
    setAttendanceViewState({ empty: true, emptyMessage: "Unable to load sessions." });
    await showApiError(xhr);
  }
}

// Open the New Session modal for the currently selected batch.
function openNewSessionModal() {
  if (!sessionFormModal || !currentBatchId) {
    return;
  }
  $sessionForm[0].reset();
  const validator = $sessionForm.data("validator");
  if (validator) {
    validator.resetForm();
  }
  $sessionFormTitle.text("New Attendance Session");
  $sessionIdInput.val("");
  $sessionBatchIdInput.val(String(currentBatchId));
  $sessionStatusSelect.val("scheduled");
  sessionFormModal.show();
}

// Open the Edit Session modal populated from GET /api/attendance/session/{id}.
async function openEditSessionModal(sessionId) {
  if (!sessionFormModal) {
    return;
  }

  try {
    const session = await attendanceSessionApi.getById(sessionId);
    const validator = $sessionForm.data("validator");
    if (validator) {
      validator.resetForm();
    }
    $sessionFormTitle.text("Edit Attendance Session");
    $sessionIdInput.val(String(session.id));
    $sessionBatchIdInput.val(String(session.batch_id));
    $sessionDateInput.val(session.session_date || "");
    $sessionStartTimeInput.val(formatTime(session.start_time));
    $sessionEndTimeInput.val(formatTime(session.end_time));
    $sessionTopicInput.val(session.topic || "");
    $sessionStatusSelect.val(session.status || "scheduled");
    $sessionDescriptionInput.val(session.description || "");
    sessionFormModal.show();
  } catch (xhr) {
    await showApiError(xhr);
  }
}

// Create or update an attendance session from the modal form.
async function submitSessionForm() {
  const sessionId = $sessionIdInput.val();
  const payload = {
    session_date: $sessionDateInput.val(),
    start_time: $sessionStartTimeInput.val(),
    end_time: $sessionEndTimeInput.val(),
    topic: ($sessionTopicInput.val() || "").trim(),
    status: $sessionStatusSelect.val(),
    description: ($sessionDescriptionInput.val() || "").trim() || null,
  };

  setSessionSubmitPending(true);
  try {
    if (sessionId) {
      await attendanceSessionApi.update(Number(sessionId), payload);
    } else {
      await attendanceSessionApi.create({
        ...payload,
        batch_id: Number($sessionBatchIdInput.val()),
      });
    }

    if (sessionFormModal) {
      sessionFormModal.hide();
    }
    await Swal.fire({
      icon: "success",
      title: sessionId ? "Session updated" : "Session created",
      text: "Attendance session saved successfully.",
      confirmButtonColor: "#723e31",
    });
    await loadMySessions();
  } catch (xhr) {
    await showApiError(xhr);
  } finally {
    setSessionSubmitPending(false);
  }
}

// Confirm with SweetAlert2 and mark a session as completed.
async function handleCompleteSession(sessionId, $button) {
  const confirmation = await Swal.fire({
    icon: "question",
    title: "Mark session complete?",
    text: "This will mark the attendance session as completed.",
    showCancelButton: true,
    confirmButtonText: "Yes, complete",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#723e31",
  });

  if (!confirmation.isConfirmed) {
    return;
  }

  $button.prop("disabled", true);
  try {
    await attendanceSessionApi.complete(sessionId);
    await Swal.fire({
      icon: "success",
      title: "Session completed",
      text: "The attendance session has been marked complete.",
      confirmButtonColor: "#723e31",
    });
    await loadMySessions();
  } catch (xhr) {
    $button.prop("disabled", false);
    await showApiError(xhr);
  }
}

// Refresh the summary counts and percentage inside the Session Attendance modal.
async function refreshSessionSummary(sessionId) {
  try {
    const summary = await attendanceSessionApi.getSummary(sessionId);
    $("#summaryPresent").text(String(summary.present ?? 0));
    $("#summaryAbsent").text(String(summary.absent ?? 0));
    $("#summaryUnmarked").text(String(summary.unmarked ?? 0));
    const pct =
      summary.attendance_percentage != null
        ? `${Number(summary.attendance_percentage).toFixed(1)}%`
        : "0%";
    $("#summaryPercentage").text(pct);
  } catch {
    // Keep previous summary values if summary lookup fails.
  }
}

// Render the attendance status button group for a single trainee row.
function renderStatusToggleButtons(enrollmentId, currentStatus) {
  const statuses = [
    { value: "present", label: "Present" },
    { value: "absent", label: "Absent" },
    { value: "unmarked", label: "Unmarked" },
  ];

  return statuses
    .map((item) => {
      const activeClass =
        currentStatus === item.value ? "btn-primary" : "btn-outline-primary";
      return `
        <button
          type="button"
          class="btn btn-sm ${activeClass} js-toggle-attendance-btn"
          data-enrollment-id="${enrollmentId}"
          data-status="${item.value}"
        >
          ${item.label}
        </button>
      `;
    })
    .join("");
}

// Open the Session Attendance modal with trainee list, toggles, and summary.
async function openSessionAttendanceModal(sessionId) {
  if (!sessionAttendanceModal) {
    return;
  }

  $sessionAttendanceLoading.removeClass("d-none");
  $sessionAttendanceContent.addClass("d-none");
  sessionAttendanceModal.show();

  try {
    const session = await attendanceSessionApi.getById(sessionId);
    activeSession = session;

    $("#attModalTopic").text(session.topic || "-");
    $("#attModalMeta").text(
      `${formatDate(session.session_date)} | ${formatTime(session.start_time)} - ${formatTime(session.end_time)}`
    );
    $("#attModalStatusBadge").html(renderSessionStatusBadge(session.status));

    const [enrollmentsRes, records] = await Promise.all([
      enrollmentApi.getByBatch(session.batch_id, { page: 1, size: 100 }),
      attendanceRecordApi.getBySessionId(sessionId),
      refreshSessionSummary(sessionId),
    ]);

    recordsByEnrollmentId = {};
    (Array.isArray(records) ? records : []).forEach((rec) => {
      recordsByEnrollmentId[rec.enrollment_id] = rec;
    });

    const trainees = enrollmentsRes?.items || [];
    if (!trainees.length) {
      $attendanceRecordsBody.html(
        '<tr><td colspan="3" class="text-center text-muted py-3">No trainees enrolled in this batch.</td></tr>'
      );
    } else {
      const rowsHtml = trainees
        .map((item) => {
          const existingRecord = recordsByEnrollmentId[item.enrollment_id];
          const currentStatus = existingRecord?.status || "unmarked";
          const employee = item.employee || {};
          return `
            <tr data-enrollment-id="${item.enrollment_id}">
              <td>
                <div class="fw-semibold">${escapeHtml(employee.full_name || "-")}</div>
                <div class="small text-muted">${escapeHtml(employee.email || "-")}</div>
              </td>
              <td class="text-capitalize fw-semibold js-record-status-text">${escapeHtml(currentStatus)}</td>
              <td class="text-end">
                <div class="btn-group btn-group-sm" role="group" aria-label="Attendance status">
                  ${renderStatusToggleButtons(item.enrollment_id, currentStatus)}
                </div>
              </td>
            </tr>
          `;
        })
        .join("");
      $attendanceRecordsBody.html(rowsHtml);
    }

    $sessionAttendanceLoading.addClass("d-none");
    $sessionAttendanceContent.removeClass("d-none");
  } catch (xhr) {
    sessionAttendanceModal.hide();
    await showApiError(xhr);
  }
}

// Create or update an attendance record when a trainee status button is clicked.
async function handleToggleAttendance($button) {
  if (!activeSession) {
    return;
  }

  const enrollmentId = Number($button.data("enrollment-id"));
  const newStatus = $button.data("status");
  const $row = $button.closest("tr");
  const $rowButtons = $row.find(".js-toggle-attendance-btn");

  $rowButtons.prop("disabled", true);

  try {
    const existingRecord = recordsByEnrollmentId[enrollmentId];
    let savedRecord;
    if (existingRecord) {
      savedRecord = await attendanceRecordApi.update(existingRecord.id, {
        status: newStatus,
      });
    } else {
      savedRecord = await attendanceRecordApi.create({
        session_id: activeSession.id,
        enrollment_id: enrollmentId,
        status: newStatus,
      });
    }

    recordsByEnrollmentId[enrollmentId] = savedRecord;
    $row.find(".js-record-status-text").text(savedRecord.status);
    $row.find(".btn-group").html(renderStatusToggleButtons(enrollmentId, savedRecord.status));
    await refreshSessionSummary(activeSession.id);
  } catch (xhr) {
    $rowButtons.prop("disabled", false);
    await showApiError(xhr);
  }
}

// Initialize Attendance section events and jQuery Validation rules.
export function initAttendanceSection() {
  $.validator.addMethod(
    "greaterThanStart",
    function (value) {
      const start = $sessionStartTimeInput.val();
      return !start || !value || value > start;
    },
    "End time must be later than start time."
  );

  $attendanceBatchSelect.on("change", function () {
    currentBatchId = Number($(this).val());
    renderSessionsForSelectedBatch();
  });

  $newSessionBtn.on("click", openNewSessionModal);

  $attendanceTableBody.on("click", ".js-edit-session-btn", function () {
    const sessionId = Number($(this).data("session-id"));
    if (sessionId) {
      void openEditSessionModal(sessionId);
    }
  });

  $attendanceTableBody.on("click", ".js-complete-session-btn", function () {
    const sessionId = Number($(this).data("session-id"));
    if (sessionId) {
      void handleCompleteSession(sessionId, $(this));
    }
  });

  $attendanceTableBody.on("click", ".js-mark-attendance-btn", function () {
    const sessionId = Number($(this).data("session-id"));
    if (sessionId) {
      void openSessionAttendanceModal(sessionId);
    }
  });

  $attendanceRecordsBody.on("click", ".js-toggle-attendance-btn", function () {
    void handleToggleAttendance($(this));
  });

  $sessionForm.validate({
    rules: {
      session_date: { required: true },
      start_time: { required: true },
      end_time: { required: true, greaterThanStart: true },
      topic: { required: true, minlength: 2, maxlength: 200 },
      status: { required: true },
    },
    errorClass: "is-invalid",
    validClass: "is-valid",
    errorElement: "div",
    errorPlacement(error, element) {
      error.addClass("invalid-feedback");
      error.insertAfter(element);
    },
    submitHandler() {
      void submitSessionForm();
      return false;
    },
  });
}
