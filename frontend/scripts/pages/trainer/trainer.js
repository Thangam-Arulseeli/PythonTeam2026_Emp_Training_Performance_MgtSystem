import attendanceApi from "../../api/trainer/attendance_api.js";
import authApi from "../../api/auth_api.js";
import batchApi from "../../api/trainer/batch_api.js";
import courseApi from "../../api/trainer/course_api.js";
import enrollmentApi from "../../api/trainer/enrollment_api.js";
import trainerApi from "../../api/trainer/trainer_api.js";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const LOGIN_REDIRECT_URL = "../../index.html";

let trainerId = null;
let trainerName = "";
let myBatches = [];
const courseCache = new Map();
let selectedModalBatchId = null;
let editingEnrollmentId = null;
let editingSessionId = null;
let activeDetailSession = null;
let activeSessionRecordsByEnrollment = new Map();

const $navbarTrainerName = $("#navbarTrainerName");
const $logoutButton = $("#logoutButton");
const $logoutLabel = $logoutButton.find(".logout-label");
const $logoutSpinner = $logoutButton.find(".spinner-border");
const sidebarElement = document.getElementById("trainerSidebar");

const $statMyBatches = $("#statMyBatches");
const $statActiveBatches = $("#statActiveBatches");
const $statTotalTrainees = $("#statTotalTrainees");
const $statUpcomingSessions = $("#statUpcomingSessions");

const $batchSearchInput = $("#batchSearchInput");
const $batchStatusFilter = $("#batchStatusFilter");
const $batchesLoading = $("#batchesLoading");
const $batchesEmpty = $("#batchesEmpty");
const $batchesEmptyText = $("#batchesEmptyText");
const $batchesGrid = $("#batchesGrid");

const $traineesBatchSelect = $("#traineesBatchSelect");
const $traineesCountLabel = $("#traineesCountLabel");
const $traineesLoading = $("#traineesLoading");
const $traineesEmpty = $("#traineesEmpty");
const $traineesEmptyText = $("#traineesEmptyText");
const $traineesTableCard = $("#traineesTableCard");
const $traineesTableBody = $("#traineesTableBody");

const batchDetailModalEl = document.getElementById("batchDetailModal");
const batchDetailModal = bootstrap.Modal.getOrCreateInstance(batchDetailModalEl);
const $batchDetailLoading = $("#batchDetailLoading");
const $batchDetailContent = $("#batchDetailContent");
const $viewBatchTraineesBtn = $("#viewBatchTraineesBtn");

const enrollmentStatusModalEl = document.getElementById("enrollmentStatusModal");
const enrollmentStatusModal = bootstrap.Modal.getOrCreateInstance(enrollmentStatusModalEl);
const $enrollmentStatusForm = $("#enrollmentStatusForm");
const $enrollmentTraineeName = $("#enrollmentTraineeName");
const $enrollmentStatusSelect = $("#enrollmentStatusSelect");
const $enrollmentRemarksInput = $("#enrollmentRemarksInput");
const $saveEnrollmentStatusBtn = $("#saveEnrollmentStatusBtn");
const $saveEnrollmentLabel = $saveEnrollmentStatusBtn.find(".submit-label");
const $saveEnrollmentSpinner = $saveEnrollmentStatusBtn.find(".spinner-border");

const $attendanceBatchSelect = $("#attendanceBatchSelect");
const $attendanceStatusFilter = $("#attendanceStatusFilter");
const $attendanceCountLabel = $("#attendanceCountLabel");
const $attendanceLoading = $("#attendanceLoading");
const $attendanceEmpty = $("#attendanceEmpty");
const $attendanceEmptyText = $("#attendanceEmptyText");
const $attendanceSessionsTableCard = $("#attendanceSessionsTableCard");
const $attendanceSessionsTableBody = $("#attendanceSessionsTableBody");
const $newSessionBtn = $("#newSessionBtn");

const sessionModalEl = document.getElementById("sessionModal");
const sessionModal = bootstrap.Modal.getOrCreateInstance(sessionModalEl);
const $sessionForm = $("#sessionForm");
const $sessionModalLabel = $("#sessionModalLabel");
const $sessionBatchSelect = $("#sessionBatchSelect");
const $sessionDateInput = $("#sessionDateInput");
const $sessionStartTimeInput = $("#sessionStartTimeInput");
const $sessionEndTimeInput = $("#sessionEndTimeInput");
const $sessionTopicInput = $("#sessionTopicInput");
const $sessionStatusSelect = $("#sessionStatusSelect");
const $sessionDescriptionInput = $("#sessionDescriptionInput");
const $saveSessionBtn = $("#saveSessionBtn");
const $saveSessionLabel = $saveSessionBtn.find(".submit-label");
const $saveSessionSpinner = $saveSessionBtn.find(".spinner-border");

const sessionDetailModalEl = document.getElementById("sessionDetailModal");
const sessionDetailModal = bootstrap.Modal.getOrCreateInstance(sessionDetailModalEl);
const $sessionDetailLoading = $("#sessionDetailLoading");
const $sessionDetailBody = $("#sessionDetailBody");
const $sessionDetailModalLabel = $("#sessionDetailModalLabel");
const $sessionDetailMeta = $("#sessionDetailMeta");
const $sessionDetailDescription = $("#sessionDetailDescription");
const $summaryTotalEnrolled = $("#summaryTotalEnrolled");
const $summaryPresent = $("#summaryPresent");
const $summaryAbsent = $("#summaryAbsent");
const $summaryPercentage = $("#summaryPercentage");
const $sessionRecordsEmpty = $("#sessionRecordsEmpty");
const $sessionRecordsTableCard = $("#sessionRecordsTableCard");
const $sessionRecordsTableBody = $("#sessionRecordsTableBody");

// Clear both auth tokens from sessionStorage
function clearSession() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
}

// Redirect back to the landing/login page
function redirectToLogin() {
  window.location.href = LOGIN_REDIRECT_URL;
}

// Reusable SweetAlert popup
function showMessage(title, text, icon) {
  return Swal.fire({ title, text, icon });
}

// Escape HTML special characters before inserting text into templates
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Format ISO date or datetime strings for display
function formatDate(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Format time strings (e.g. "09:30:00" -> "09:30")
function formatTime(value) {
  if (!value) {
    return "-";
  }
  return String(value).slice(0, 5);
}

// Choose soft badge class for attendance session status
function getSessionStatusBadgeClass(status) {
  if (status === "completed") {
    return "badge-status-success";
  }
  if (status === "scheduled") {
    return "badge-status-warning";
  }
  return "badge-status-danger";
}

// Choose soft badge class for batch status
function getBatchStatusBadgeClass(status) {
  return status === "Completed" ? "badge-status-success" : "badge-status-warning";
}

// Choose soft badge class for enrollment status
function getEnrollmentStatusBadgeClass(status) {
  if (status === "Enrolled" || status === "Completed") {
    return "badge-status-success";
  }
  if (status === "Paused") {
    return "badge-status-warning";
  }
  return "badge-status-danger";
}

// Choose a user-friendly error message based on HTTP status and network state
function requestFailureMessage(xhr, textStatus) {
  if (textStatus === "timeout" || xhr?.statusText === "timeout") {
    return {
      title: "Request timed out",
      text: "The server took too long to respond. Please try again.",
      icon: "warning",
    };
  }

  if (!navigator.onLine) {
    return {
      title: "No internet connection",
      text: "Check your internet connection and try again.",
      icon: "warning",
    };
  }

  if (!xhr || xhr.status === 0) {
    return {
      title: "Server not reachable",
      text: "Could not connect to SkillTrack. Check that the backend is running.",
      icon: "error",
    };
  }

  const detail = xhr.responseJSON?.detail;
  const detailText = typeof detail === "string" ? detail : "";

  if (xhr.status === 401) {
    return {
      title: "Session expired",
      text: "Your session has expired. Please log in again.",
      icon: "info",
    };
  }

  if (xhr.status === 403) {
    return {
      title: "Access denied",
      text: detailText || "You do not have permission to perform this action.",
      icon: "warning",
    };
  }

  if (xhr.status === 422) {
    return {
      title: "Invalid request",
      text: detailText || "Please check your input and try again.",
      icon: "warning",
    };
  }

  if (xhr.status === 429) {
    return {
      title: "Too many attempts",
      text: "Please wait a while before trying again.",
      icon: "warning",
    };
  }

  if (xhr.status >= 500) {
    return {
      title: "Server error",
      text: "SkillTrack could not complete the request. Please try again later.",
      icon: "error",
    };
  }

  return {
    title: "Request failed",
    text: detailText || "The request could not be completed.",
    icon: "error",
  };
}

// Show the formatted error message in a SweetAlert popup
function showRequestFailure(xhr, textStatus) {
  const message = requestFailureMessage(xhr, textStatus);
  return showMessage(message.title, message.text, message.icon);
}

// Disable the logout button and show a spinner while signing out
function setLogoutPending(isPending) {
  $logoutButton.prop("disabled", isPending);
  $logoutSpinner.toggleClass("d-none", !isPending);
  $logoutLabel.text(isPending ? "Logging out..." : "Logout");
}

// Disable the save status button and show a spinner while updating enrollment
function setEnrollmentSavePending(isPending) {
  $saveEnrollmentStatusBtn.prop("disabled", isPending);
  $saveEnrollmentSpinner.toggleClass("d-none", !isPending);
  $saveEnrollmentLabel.text(isPending ? "Saving..." : "Save status");
}

// Disable the save session button and show a spinner while saving a session
function setSessionSavePending(isPending) {
  $saveSessionBtn.prop("disabled", isPending);
  $saveSessionSpinner.toggleClass("d-none", !isPending);
  $saveSessionLabel.text(isPending ? "Saving..." : "Save session");
}

// Switch visible dashboard section and update active sidebar item
function showSection(sectionName) {
  const $target = $(`section[data-section="${sectionName}"]`);
  if (!$target.length) {
    return;
  }

  $("main section[data-section]").addClass("d-none");
  $target.removeClass("d-none");

  $(".trainer-nav-link").removeClass("active");
  $(`.trainer-nav-link[data-section-target="${sectionName}"]`).addClass("active");

  if (sidebarElement) {
    const offcanvasInstance = bootstrap.Offcanvas.getInstance(sidebarElement);
    if (offcanvasInstance) {
      offcanvasInstance.hide();
    }
  }
}

// Fetch a course by ID and cache it to avoid duplicate requests
async function fetchCourseCached(courseId) {
  if (courseCache.has(courseId)) {
    return courseCache.get(courseId);
  }
  const course = await courseApi.getById(courseId);
  courseCache.set(courseId, course);
  return course;
}

// Update the Overview stat cards for batches and total trainees
async function updateOverviewStats() {
  $statMyBatches.text(myBatches.length);
  const activeCount = myBatches.filter((batch) => batch.is_active).length;
  $statActiveBatches.text(activeCount);

  if (myBatches.length === 0) {
    $statTotalTrainees.text(0);
    return;
  }

  const results = await Promise.allSettled(
    myBatches.map((batch) => enrollmentApi.getByBatch(batch.id, { page: 1, size: 1 }))
  );

  let totalTrainees = 0;
  for (const result of results) {
    if (result.status === "fulfilled") {
      totalTrainees += result.value.total || 0;
    }
  }
  $statTotalTrainees.text(totalTrainees);

  try {
    const mySessions = await attendanceApi.getMySessions();
    const upcomingCount = Array.isArray(mySessions)
      ? mySessions.filter((session) => session.status === "scheduled").length
      : 0;
    $statUpcomingSessions.text(upcomingCount);
  } catch {
    $statUpcomingSessions.text("-");
  }
}

// Populate batch dropdowns in Trainees and Attendance sections
function populateTraineesBatchSelect() {
  const selects = [$traineesBatchSelect, $attendanceBatchSelect, $sessionBatchSelect];
  for (const $select of selects) {
    $select.empty();
  }

  if (myBatches.length === 0) {
    $traineesBatchSelect.append('<option value="">No batches assigned yet</option>').prop("disabled", true);
    $attendanceBatchSelect.append('<option value="">No batches assigned yet</option>').prop("disabled", true);
    $sessionBatchSelect.append('<option value="">No batches assigned yet</option>').prop("disabled", true);
    $newSessionBtn.prop("disabled", true);

    $traineesCountLabel.text("");
    $traineesTableCard.addClass("d-none");
    $traineesEmptyText.text("No batches assigned yet");
    $traineesEmpty.removeClass("d-none");

    $attendanceCountLabel.text("");
    $attendanceSessionsTableCard.addClass("d-none");
    $attendanceEmptyText.text("No batches assigned yet");
    $attendanceEmpty.removeClass("d-none");
    return;
  }

  $traineesBatchSelect.prop("disabled", false);
  $attendanceBatchSelect.prop("disabled", false);
  $sessionBatchSelect.prop("disabled", false);
  $newSessionBtn.prop("disabled", false);

  for (const batch of myBatches) {
    const course = courseCache.get(batch.course_id);
    const courseLabel = course ? ` (${course.course_name})` : "";
    const optionHtml = `<option value="${batch.id}">${escapeHtml(batch.batch_name + courseLabel)}</option>`;
    $traineesBatchSelect.append(optionHtml);
    $attendanceBatchSelect.append(optionHtml);
    $sessionBatchSelect.append(optionHtml);
  }
}

// Render the filtered batch cards in the My Batches section
function renderBatches() {
  const searchTerm = ($batchSearchInput.val() || "").trim().toLowerCase();
  const statusFilter = $batchStatusFilter.val() || "";

  $batchesGrid.empty();

  if (myBatches.length === 0) {
    $batchesEmptyText.text("No batches assigned yet");
    $batchesEmpty.removeClass("d-none");
    return;
  }

  const filtered = myBatches.filter((batch) => {
    const course = courseCache.get(batch.course_id);
    const courseName = course ? course.course_name.toLowerCase() : "";
    const batchName = (batch.batch_name || "").toLowerCase();
    const matchesSearch =
      !searchTerm || batchName.includes(searchTerm) || courseName.includes(searchTerm);
    const matchesStatus = !statusFilter || batch.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (filtered.length === 0) {
    $batchesEmptyText.text("No batches match your search or filter.");
    $batchesEmpty.removeClass("d-none");
    return;
  }

  $batchesEmpty.addClass("d-none");

  for (const batch of filtered) {
    const course = courseCache.get(batch.course_id);
    const courseName = course ? course.course_name : `Course #${batch.course_id}`;
    const statusBadgeClass = getBatchStatusBadgeClass(batch.status);
    const activeBadgeClass = batch.is_active ? "badge-status-success" : "badge-status-danger";
    const activeLabel = batch.is_active ? "Active" : "Inactive";

    const cardHtml = `
      <div class="col-12 col-md-6 col-xl-4">
        <div class="card trainer-card batch-card h-100" role="button" tabindex="0" data-batch-id="${batch.id}">
          <div class="card-body d-flex flex-column">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
              <h2 class="h5 fw-bold mb-0">${escapeHtml(batch.batch_name)}</h2>
              <span class="badge rounded-pill ${activeBadgeClass}">${activeLabel}</span>
            </div>
            <p class="small fw-semibold text-muted mb-3">${escapeHtml(courseName)}</p>
            <div class="mt-auto pt-2 border-top d-flex justify-content-between align-items-center gap-2">
              <span class="small text-muted">
                ${escapeHtml(formatDate(batch.start_date))} &ndash; ${escapeHtml(formatDate(batch.end_date))}
              </span>
              <span class="badge rounded-pill ${statusBadgeClass}">${escapeHtml(batch.status)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
    $batchesGrid.append(cardHtml);
  }
}

// Load trainer batches and associated course details
async function loadMyBatches() {
  $batchesLoading.removeClass("d-none");
  $batchesEmpty.addClass("d-none");
  $batchesGrid.empty();

  try {
    const response = await batchApi.getByTrainer(trainerId);
    myBatches = response.items || [];

    const uniqueCourseIds = [...new Set(myBatches.map((batch) => batch.course_id))];
    await Promise.allSettled(uniqueCourseIds.map((courseId) => fetchCourseCached(courseId)));

    renderBatches();
    populateTraineesBatchSelect();
    await updateOverviewStats();

    if (myBatches.length > 0) {
      const firstBatchId = myBatches[0].id;
      $traineesBatchSelect.val(String(firstBatchId));
      $attendanceBatchSelect.val(String(firstBatchId));
      $sessionBatchSelect.val(String(firstBatchId));
      await Promise.all([
        loadTraineesForBatch(firstBatchId),
        loadAttendanceSessions(firstBatchId),
      ]);
    }
  } catch (error) {
    if (error.status === 401) {
      throw error;
    }
    $batchesEmptyText.text("Could not load batches.");
    $batchesEmpty.removeClass("d-none");
    await showRequestFailure(error, error.statusText);
  } finally {
    $batchesLoading.addClass("d-none");
  }
}

// Open the batch detail modal and load full batch + course info
async function openBatchDetailModal(batchId) {
  selectedModalBatchId = batchId;
  $batchDetailContent.empty();
  $batchDetailLoading.removeClass("d-none");
  $viewBatchTraineesBtn.prop("disabled", true);
  batchDetailModal.show();

  try {
    const batch = await batchApi.getById(batchId);
    const course = await fetchCourseCached(batch.course_id);
    $("#batchDetailModalLabel").text(batch.batch_name);

    const statusBadgeClass = getBatchStatusBadgeClass(batch.status);
    const activeBadgeClass = batch.is_active ? "badge-status-success" : "badge-status-danger";
    const activeLabel = batch.is_active ? "Active" : "Inactive";

    const contentsHtml =
      Array.isArray(course.course_contents) && course.course_contents.length > 0
        ? `<ul class="mb-0 ps-3">${course.course_contents
            .map((item) => `<li>${escapeHtml(item)}</li>`)
            .join("")}</ul>`
        : '<p class="text-muted mb-0">No course topics listed.</p>';

    const remarkHtml = batch.end_date_remark
      ? `<div class="col-12"><p class="mb-0 small"><strong>End Date Remark:</strong> ${escapeHtml(batch.end_date_remark)}</p></div>`
      : "";

    $batchDetailContent.html(`
      <div class="row g-3 mb-3">
        <div class="col-sm-6">
          <p class="small text-muted mb-1">Status</p>
          <span class="badge rounded-pill ${statusBadgeClass}">${escapeHtml(batch.status)}</span>
          <span class="badge rounded-pill ${activeBadgeClass} ms-1">${activeLabel}</span>
        </div>
        <div class="col-sm-6">
          <p class="small text-muted mb-1">Schedule</p>
          <p class="fw-semibold mb-0">${escapeHtml(formatDate(batch.start_date))} &ndash; ${escapeHtml(formatDate(batch.end_date))}</p>
        </div>
        ${remarkHtml}
      </div>
      <div class="card trainer-card">
        <div class="card-body">
          <p class="section-eyebrow text-uppercase small fw-semibold mb-1">Course Information</p>
          <h3 class="h5 fw-bold mb-1">${escapeHtml(course.course_name)}</h3>
          <p class="small text-muted mb-2">Duration: ${escapeHtml(course.duration)}</p>
          <p class="mb-3">${escapeHtml(course.description || "No description provided.")}</p>
          <p class="small fw-semibold mb-1">Course Contents</p>
          ${contentsHtml}
        </div>
      </div>
    `);
    $viewBatchTraineesBtn.prop("disabled", false);
  } catch (error) {
    batchDetailModal.hide();
    await showRequestFailure(error, error.statusText);
  } finally {
    $batchDetailLoading.addClass("d-none");
  }
}

// Load enrolled trainees for the selected batch
async function loadTraineesForBatch(batchId) {
  if (!batchId) {
    $traineesTableCard.addClass("d-none");
    $traineesEmptyText.text("Select a batch to view enrolled trainees.");
    $traineesEmpty.removeClass("d-none");
    $traineesCountLabel.text("");
    return;
  }

  $traineesLoading.removeClass("d-none");
  $traineesEmpty.addClass("d-none");
  $traineesTableCard.addClass("d-none");
  $traineesTableBody.empty();

  try {
    const response = await enrollmentApi.getByBatch(batchId, { page: 1, size: 100 });
    const items = response.items || [];
    $traineesCountLabel.text(`${response.total ?? items.length} trainee(s)`);

    if (items.length === 0) {
      $traineesEmptyText.text("No trainees enrolled in this batch yet");
      $traineesEmpty.removeClass("d-none");
      return;
    }

    for (const item of items) {
      const badgeClass = getEnrollmentStatusBadgeClass(item.status);
      const rowHtml = `
        <tr>
          <td>#${escapeHtml(item.employee.employee_id)}</td>
          <td class="fw-semibold">${escapeHtml(item.employee.full_name)}</td>
          <td>${escapeHtml(item.employee.email)}</td>
          <td>${escapeHtml(formatDate(item.enrollment_date))}</td>
          <td><span class="badge rounded-pill ${badgeClass}">${escapeHtml(item.status)}</span></td>
          <td class="small text-muted">${escapeHtml(item.remarks || "-")}</td>
          <td class="text-end">
            <button
              type="button"
              class="btn btn-outline-primary btn-sm px-3 update-enrollment-btn"
              data-enrollment-id="${item.enrollment_id}"
            >
              Update status
            </button>
          </td>
        </tr>
      `;
      $traineesTableBody.append(rowHtml);
    }

    $traineesTableCard.removeClass("d-none");
  } catch (error) {
    $traineesEmptyText.text("Could not load trainees for this batch.");
    $traineesEmpty.removeClass("d-none");
    await showRequestFailure(error, error.statusText);
  } finally {
    $traineesLoading.addClass("d-none");
  }
}

// Open the enrollment status update modal with current enrollment details
async function openEnrollmentStatusModal(enrollmentId) {
  editingEnrollmentId = enrollmentId;

  try {
    const enrollment = await enrollmentApi.getById(enrollmentId);
    $enrollmentTraineeName.text(enrollment.employee.full_name);
    $enrollmentStatusSelect.val(enrollment.status);
    $enrollmentRemarksInput.val(enrollment.remarks || "");
    $enrollmentStatusForm.validate().resetForm();
    $enrollmentStatusForm.find(".is-invalid").removeClass("is-invalid");
    enrollmentStatusModal.show();
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  }
}

// Confirm and submit an enrollment status update
async function submitEnrollmentStatus() {
  if (!editingEnrollmentId) {
    return;
  }

  const nextStatus = $enrollmentStatusSelect.val();
  const remarksValue = ($enrollmentRemarksInput.val() || "").trim();

  const confirmation = await Swal.fire({
    title: "Update enrollment status?",
    text: `Change status to "${nextStatus}"?`,
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Yes, update",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#723e31",
  });

  if (!confirmation.isConfirmed) {
    return;
  }

  setEnrollmentSavePending(true);
  try {
    await enrollmentApi.updateStatus(editingEnrollmentId, {
      status: nextStatus,
      remarks: remarksValue || null,
    });

    enrollmentStatusModal.hide();
    await showMessage("Status updated", "Trainee enrollment status has been updated.", "success");

    const currentBatchId = Number($traineesBatchSelect.val());
    if (currentBatchId) {
      await loadTraineesForBatch(currentBatchId);
    }
    await updateOverviewStats();
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  } finally {
    setEnrollmentSavePending(false);
  }
}

// Load attendance sessions for the selected batch and status filter
async function loadAttendanceSessions(batchId) {
  if (!batchId) {
    $attendanceSessionsTableCard.addClass("d-none");
    $attendanceEmptyText.text("Select a batch to view attendance sessions.");
    $attendanceEmpty.removeClass("d-none");
    $attendanceCountLabel.text("");
    return;
  }

  $attendanceLoading.removeClass("d-none");
  $attendanceEmpty.addClass("d-none");
  $attendanceSessionsTableCard.addClass("d-none");
  $attendanceSessionsTableBody.empty();

  const statusFilter = $attendanceStatusFilter.val();
  const params = { batch_id: batchId, limit: 100 };
  if (statusFilter) {
    params.status = statusFilter;
  }

  try {
    const response = await attendanceApi.getSessions(params);
    const sessions = response.results || [];
    const total = response.summary?.total ?? sessions.length;
    $attendanceCountLabel.text(`${total} session(s)`);

    if (sessions.length === 0) {
      $attendanceEmptyText.text("No attendance sessions found for this batch.");
      $attendanceEmpty.removeClass("d-none");
      return;
    }

    for (const session of sessions) {
      const badgeClass = getSessionStatusBadgeClass(session.status);
      const isCompletedOrCancelled =
        session.status === "completed" || session.status === "cancelled";

      const completeButton = isCompletedOrCancelled
        ? ""
        : `<button
            type="button"
            class="btn btn-primary btn-sm px-2 complete-session-btn"
            data-session-id="${session.id}"
          >
            Mark complete
          </button>`;

      const rowHtml = `
        <tr>
          <td>${escapeHtml(formatDate(session.session_date))}</td>
          <td>${escapeHtml(formatTime(session.start_time))} &ndash; ${escapeHtml(formatTime(session.end_time))}</td>
          <td>
            <div class="fw-semibold">${escapeHtml(session.topic)}</div>
            ${session.description ? `<div class="small text-muted">${escapeHtml(session.description)}</div>` : ""}
          </td>
          <td><span class="badge rounded-pill ${badgeClass} text-capitalize">${escapeHtml(session.status)}</span></td>
          <td class="text-end">
            <div class="d-inline-flex flex-wrap gap-1 justify-content-end">
              <button
                type="button"
                class="btn btn-outline-primary btn-sm px-2 view-session-btn"
                data-session-id="${session.id}"
              >
                Attendance
              </button>
              <button
                type="button"
                class="btn btn-outline-primary btn-sm px-2 edit-session-btn"
                data-session-id="${session.id}"
              >
                Edit
              </button>
              ${completeButton}
            </div>
          </td>
        </tr>
      `;
      $attendanceSessionsTableBody.append(rowHtml);
    }

    $attendanceSessionsTableCard.removeClass("d-none");
  } catch (error) {
    $attendanceEmptyText.text("Could not load attendance sessions.");
    $attendanceEmpty.removeClass("d-none");
    await showRequestFailure(error, error.statusText);
  } finally {
    $attendanceLoading.addClass("d-none");
  }
}

// Open the modal to create a new attendance session
function openNewSessionModal() {
  editingSessionId = null;
  $sessionModalLabel.text("New Session");
  $sessionForm[0].reset();
  $sessionForm.validate().resetForm();
  $sessionForm.find(".is-invalid").removeClass("is-invalid");

  const currentBatchId = $attendanceBatchSelect.val();
  if (currentBatchId) {
    $sessionBatchSelect.val(currentBatchId);
  }
  $sessionBatchSelect.prop("disabled", false);
  $sessionStatusSelect.val("scheduled");
  sessionModal.show();
}

// Open the modal to edit an existing attendance session
async function openEditSessionModal(sessionId) {
  editingSessionId = sessionId;
  $sessionModalLabel.text("Edit Session");
  $sessionForm.validate().resetForm();
  $sessionForm.find(".is-invalid").removeClass("is-invalid");

  try {
    const session = await attendanceApi.getSessionById(sessionId);
    $sessionBatchSelect.val(String(session.batch_id)).prop("disabled", true);
    $sessionDateInput.val(session.session_date);
    $sessionStartTimeInput.val(formatTime(session.start_time));
    $sessionEndTimeInput.val(formatTime(session.end_time));
    $sessionTopicInput.val(session.topic);
    $sessionStatusSelect.val(session.status);
    $sessionDescriptionInput.val(session.description || "");
    sessionModal.show();
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  }
}

// Submit new or edited attendance session
async function submitSessionForm() {
  setSessionSavePending(true);
  const payload = {
    session_date: $sessionDateInput.val(),
    start_time: $sessionStartTimeInput.val(),
    end_time: $sessionEndTimeInput.val(),
    topic: ($sessionTopicInput.val() || "").trim(),
    status: $sessionStatusSelect.val(),
    description: ($sessionDescriptionInput.val() || "").trim() || null,
  };

  try {
    if (editingSessionId) {
      await attendanceApi.updateSession(editingSessionId, payload);
      await showMessage("Session updated", "Attendance session has been updated.", "success");
    } else {
      payload.batch_id = Number($sessionBatchSelect.val());
      await attendanceApi.createSession(payload);
      await showMessage("Session created", "New attendance session has been created.", "success");
    }

    sessionModal.hide();
    const activeBatchId = Number($attendanceBatchSelect.val()) || payload.batch_id;
    if (activeBatchId) {
      $attendanceBatchSelect.val(String(activeBatchId));
      await loadAttendanceSessions(activeBatchId);
    }
    await updateOverviewStats();
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  } finally {
    setSessionSavePending(false);
  }
}

// Mark an attendance session as completed after SweetAlert confirmation
async function handleCompleteSession(sessionId) {
  const confirmation = await Swal.fire({
    title: "Mark session complete?",
    text: "This will mark the attendance session as completed.",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Yes, complete",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#723e31",
  });

  if (!confirmation.isConfirmed) {
    return;
  }

  try {
    await attendanceApi.completeSession(sessionId);
    await showMessage("Session completed", "The session has been marked as completed.", "success");
    const activeBatchId = Number($attendanceBatchSelect.val());
    if (activeBatchId) {
      await loadAttendanceSessions(activeBatchId);
    }
    await updateOverviewStats();
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  }
}

// Refresh summary counts and percentage inside the session detail modal
async function refreshSessionSummary(sessionId) {
  try {
    const summary = await attendanceApi.getSessionSummary(sessionId);
    $summaryTotalEnrolled.text(summary.total_enrolled ?? 0);
    $summaryPresent.text(summary.present ?? 0);
    $summaryAbsent.text(summary.absent ?? 0);
    const pct =
      summary.attendance_percentage != null
        ? `${Number(summary.attendance_percentage).toFixed(0)}%`
        : "-";
    $summaryPercentage.text(pct);
  } catch {
    $summaryTotalEnrolled.text("-");
    $summaryPresent.text("-");
    $summaryAbsent.text("-");
    $summaryPercentage.text("-");
  }
}

// Render the trainee attendance rows in the session detail modal
function renderSessionTraineeRows(enrollments) {
  $sessionRecordsTableBody.empty();

  if (enrollments.length === 0) {
    $sessionRecordsTableCard.addClass("d-none");
    $sessionRecordsEmpty.removeClass("d-none");
    return;
  }

  $sessionRecordsEmpty.addClass("d-none");

  const statuses = [
    { value: "present", label: "Present" },
    { value: "absent", label: "Absent" },
    { value: "unmarked", label: "Unmarked" },
  ];

  for (const item of enrollments) {
    const record = activeSessionRecordsByEnrollment.get(item.enrollment_id);
    const currentStatus = record ? record.status : "unmarked";
    const enrollmentBadge = getEnrollmentStatusBadgeClass(item.status);

    const buttonsHtml = statuses
      .map((st) => {
        const isActive = currentStatus === st.value;
        const btnClass = isActive ? "btn-primary" : "btn-outline-primary";
        return `
          <button
            type="button"
            class="btn btn-sm ${btnClass} mark-attendance-btn"
            data-enrollment-id="${item.enrollment_id}"
            data-status="${st.value}"
          >
            ${st.label}
          </button>
        `;
      })
      .join("");

    const rowHtml = `
      <tr>
        <td class="fw-semibold">${escapeHtml(item.employee.full_name)}</td>
        <td>${escapeHtml(item.employee.email)}</td>
        <td><span class="badge rounded-pill ${enrollmentBadge}">${escapeHtml(item.status)}</span></td>
        <td class="text-end">
          <div class="btn-group btn-group-sm" role="group" aria-label="Attendance status">
            ${buttonsHtml}
          </div>
        </td>
      </tr>
    `;
    $sessionRecordsTableBody.append(rowHtml);
  }

  $sessionRecordsTableCard.removeClass("d-none");
}

// Open session detail modal with summary and trainee attendance toggles
async function openSessionDetailModal(sessionId) {
  $sessionDetailBody.addClass("d-none");
  $sessionDetailLoading.removeClass("d-none");
  sessionDetailModal.show();

  try {
    const session = await attendanceApi.getSessionById(sessionId);
    activeDetailSession = session;
    $sessionDetailModalLabel.text(session.topic);
    $sessionDetailMeta.text(
      `${formatDate(session.session_date)} | ${formatTime(session.start_time)} - ${formatTime(session.end_time)} | Status: ${session.status}`
    );
    $sessionDetailDescription.text(session.description || "No description provided.");

    const [enrollmentsRes, records] = await Promise.all([
      enrollmentApi.getByBatch(session.batch_id, { page: 1, size: 100 }),
      attendanceApi.getRecordsBySession(session.id),
    ]);

    activeSessionRecordsByEnrollment = new Map(
      (records || []).map((rec) => [rec.enrollment_id, rec])
    );

    renderSessionTraineeRows(enrollmentsRes.items || []);
    await refreshSessionSummary(session.id);

    $sessionDetailBody.removeClass("d-none");
  } catch (error) {
    sessionDetailModal.hide();
    await showRequestFailure(error, error.statusText);
  } finally {
    $sessionDetailLoading.addClass("d-none");
  }
}

// Create or update an attendance record when a status toggle button is clicked
async function handleMarkAttendance(enrollmentId, status, $button) {
  if (!activeDetailSession) {
    return;
  }

  const $groupButtons = $button.closest(".btn-group").find("button");
  $groupButtons.prop("disabled", true);

  try {
    const existingRecord = activeSessionRecordsByEnrollment.get(enrollmentId);
    let savedRecord;
    if (existingRecord) {
      savedRecord = await attendanceApi.updateRecord(existingRecord.id, { status });
    } else {
      savedRecord = await attendanceApi.createRecord({
        session_id: activeDetailSession.id,
        enrollment_id: enrollmentId,
        status,
      });
    }

    activeSessionRecordsByEnrollment.set(enrollmentId, savedRecord);

    $groupButtons.removeClass("btn-primary").addClass("btn-outline-primary");
    $button.removeClass("btn-outline-primary").addClass("btn-primary");

    await refreshSessionSummary(activeDetailSession.id);
  } catch (error) {
    await showRequestFailure(error, error.statusText);
  } finally {
    $groupButtons.prop("disabled", false);
  }
}

// Verify login token, trainer role, and load trainer profile details
async function initTrainerDashboard() {
  const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  if (!accessToken) {
    redirectToLogin();
    return;
  }

  try {
    const profile = await authApi.getProfile();
    if (profile.role !== "trainer") {
      await showMessage(
        "Access denied",
        "This dashboard is only available for trainers.",
        "error"
      );
      redirectToLogin();
      return;
    }

    const trainer = await trainerApi.getMe();
    trainerId = trainer.trainer_id;
    trainerName = trainer.trainer_name || profile.username || "Trainer";
    $navbarTrainerName.text(trainerName);

    await loadMyBatches();
  } catch (error) {
    if (error.status === 401) {
      clearSession();
      await showMessage(
        "Session expired",
        "Your session has expired. Please log in again.",
        "info"
      );
      redirectToLogin();
      return;
    }

    await showRequestFailure(error, error.statusText);
  }
}

// Log out the trainer, clear tokens, and return to the landing page
async function handleLogout() {
  setLogoutPending(true);
  const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);

  try {
    if (refreshToken) {
      await authApi.logout(refreshToken);
    }
  } catch (error) {
    if (error.status && error.status !== 401) {
      await showRequestFailure(error, error.statusText);
    }
  } finally {
    clearSession();
    setLogoutPending(false);
    redirectToLogin();
  }
}

// Validate that session end_time is later than start_time
$.validator.addMethod(
  "greaterThanStartTime",
  (value) => {
    const start = $sessionStartTimeInput.val();
    if (!start || !value) {
      return true;
    }
    return value > start;
  },
  "End time must be later than start time."
);

// Validate the attendance session create/edit form
$sessionForm.validate({
  errorElement: "div",
  errorClass: "invalid-feedback",
  highlight(element) {
    $(element).addClass("is-invalid");
  },
  unhighlight(element) {
    $(element).removeClass("is-invalid");
  },
  rules: {
    batch_id: {
      required: true,
    },
    session_date: {
      required: true,
    },
    start_time: {
      required: true,
    },
    end_time: {
      required: true,
      greaterThanStartTime: true,
    },
    topic: {
      required: true,
      minlength: 2,
      maxlength: 200,
    },
    status: {
      required: true,
    },
  },
  submitHandler() {
    void submitSessionForm();
    return false;
  },
});

// Validate the enrollment status update form
$enrollmentStatusForm.validate({
  errorElement: "div",
  errorClass: "invalid-feedback",
  highlight(element) {
    $(element).addClass("is-invalid");
  },
  unhighlight(element) {
    $(element).removeClass("is-invalid");
  },
  rules: {
    status: {
      required: true,
    },
    remarks: {
      maxlength: 1500,
    },
  },
  submitHandler() {
    void submitEnrollmentStatus();
    return false;
  },
});

// Handle sidebar navigation clicks
$(document).on("click", ".trainer-nav-link", function () {
  const sectionName = $(this).data("section-target");
  if (sectionName) {
    showSection(sectionName);
  }
});

// Filter batches on search input or status change
$batchSearchInput.on("input", renderBatches);
$batchStatusFilter.on("change", renderBatches);

// Open batch detail modal on card click or Enter key
$(document).on("click", ".batch-card", function () {
  const batchId = Number($(this).data("batch-id"));
  if (batchId) {
    void openBatchDetailModal(batchId);
  }
});

$(document).on("keydown", ".batch-card", function (event) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const batchId = Number($(this).data("batch-id"));
    if (batchId) {
      void openBatchDetailModal(batchId);
    }
  }
});

// Jump from batch detail modal to Trainees section with that batch selected
$viewBatchTraineesBtn.on("click", () => {
  if (!selectedModalBatchId) {
    return;
  }
  const targetBatchId = selectedModalBatchId;
  batchDetailModal.hide();
  showSection("trainees");
  $traineesBatchSelect.val(String(targetBatchId));
  void loadTraineesForBatch(targetBatchId);
});

// Reload trainees when the batch dropdown changes
$traineesBatchSelect.on("change", function () {
  const batchId = Number($(this).val());
  void loadTraineesForBatch(batchId || null);
});

// Open enrollment status update modal
$(document).on("click", ".update-enrollment-btn", function () {
  const enrollmentId = Number($(this).data("enrollment-id"));
  if (enrollmentId) {
    void openEnrollmentStatusModal(enrollmentId);
  }
});

// Reload attendance sessions when batch or status filter changes
$attendanceBatchSelect.on("change", function () {
  const batchId = Number($(this).val());
  void loadAttendanceSessions(batchId || null);
});

$attendanceStatusFilter.on("change", function () {
  const batchId = Number($attendanceBatchSelect.val());
  void loadAttendanceSessions(batchId || null);
});

// Open New Session modal
$newSessionBtn.on("click", openNewSessionModal);

// Open Edit Session modal
$(document).on("click", ".edit-session-btn", function () {
  const sessionId = Number($(this).data("session-id"));
  if (sessionId) {
    void openEditSessionModal(sessionId);
  }
});

// Mark session complete
$(document).on("click", ".complete-session-btn", function () {
  const sessionId = Number($(this).data("session-id"));
  if (sessionId) {
    void handleCompleteSession(sessionId);
  }
});

// Open Session Detail & Attendance marking modal
$(document).on("click", ".view-session-btn", function () {
  const sessionId = Number($(this).data("session-id"));
  if (sessionId) {
    void openSessionDetailModal(sessionId);
  }
});

// Mark individual trainee attendance status
$(document).on("click", ".mark-attendance-btn", function () {
  const $btn = $(this);
  const enrollmentId = Number($btn.data("enrollment-id"));
  const status = $btn.data("status");
  if (enrollmentId && status) {
    void handleMarkAttendance(enrollmentId, status, $btn);
  }
});

// Handle logout button click
$logoutButton.on("click", () => {
  void handleLogout();
});

// Run auth guard and load trainer details on startup
void initTrainerDashboard();
