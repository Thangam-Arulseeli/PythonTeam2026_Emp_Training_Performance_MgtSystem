import authApi from "../api/auth/auth_api.js";
import attendanceRecordApi from "../api/attendance/attendance_record_api.js";
import attendanceSessionApi from "../api/attendance/attendance_session_api.js";
import enrollmentApi from "../api/enrollment/enrollment_api.js";
import batchApi from "../api/batch/batch_api.js";
import trainerApi from "../api/trainer/trainer_api.js";
import { getDashboardPathForRole, normalizeRole, clearSession, logout } from "../utils/auth_guard.js";
import { getApiErrorMessage } from "../utils/error_handler.js";

const PAGE_SIZE = 20;
const state = { role: "", userId: null, offset: 0, total: 0, sessions: [], selectedSession: null, roster: [], records: [], batches: [], loading: false };
const $ = (selector) => window.jQuery(selector);
let sessionModal;
let sessionDetailsModal;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function apiError(error) {
  return getApiErrorMessage(error, { textStatus: error?.statusText || "" });
}

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function statusBadge(status) {
  const value = String(status || "unmarked").toLowerCase();
  return `<span class="status-pill status-${escapeHtml(value)}">${escapeHtml(value)}</span>`;
}

function showPageError(error) {
  $("#pageError").text(apiError(error)).removeClass("d-none");
}

async function initialize() {
  $("[data-logout]").on("click", async () => {
    const confirmation = await Swal.fire({
      icon: "question",
      title: "Log out?",
      text: "Are you sure you want to log out?",
      showCancelButton: true,
      confirmButtonText: "Log out",
      cancelButtonText: "Stay logged in",
    });
    if (confirmation.isConfirmed) await logout();
  });
  try {
    if (!sessionStorage.getItem("access_token") && !sessionStorage.getItem("refresh_token")) {
      window.location.href = "../index.html";
      return;
    }
    const profile = await authApi.getProfile();
    state.role = normalizeRole(profile.role);
    state.userId = Number(profile.user_id);
    if (!["admin", "trainer", "employee"].includes(state.role)) {
      const path = getDashboardPathForRole(state.role);
      if (path) window.location.href = `./${path}`;
      else {
        clearSession();
        window.location.href = "../index.html";
      }
      return;
    }
    sessionStorage.setItem("role", state.role);
    $("#attendanceRole").text(profile.username || profile.email || "Account");
    if (state.role === "employee") {
      $(".admin-attendance-view").addClass("d-none");
      $("#employeeHistory").removeClass("d-none");
      $(".metric-label").eq(0).text("Total records");
      $(".metric-label").eq(1).text("Present records");
      $(".metric-label").eq(2).text("Absent records");
      $(".metric-label").eq(3).text("Unmarked records");
      $(".metric-note").eq(0).text("Attendance history");
      $(".metric-note").slice(1).text("Current page");
      $("#refreshAttendance").on("click", () => void loadEmployeeHistory());
      $("#historyPrev").on("click", () => { if (state.offset > 0) { state.offset = Math.max(0, state.offset - PAGE_SIZE); void loadEmployeeHistory(); } });
      $("#historyNext").on("click", () => { if (state.offset + PAGE_SIZE < state.total) { state.offset += PAGE_SIZE; void loadEmployeeHistory(); } });
      await loadEmployeeHistory();
      return;
    }
    bindEvents();
    sessionModal = bootstrap.Modal.getOrCreateInstance(document.getElementById("sessionModal"));
    sessionDetailsModal = bootstrap.Modal.getOrCreateInstance(document.getElementById("sessionDetailsModal"));
    await loadBatches();
    await loadSessions();
  } catch (error) {
    showPageError(error);
    $("#sessionRows").html(`<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(apiError(error))}</td></tr>`);
  }
}

async function loadEmployeeHistory() {
  $("#pageError").addClass("d-none");
  $("#historyRows").html('<tr><td colspan="3" class="text-center text-muted py-4">Loading attendance history…</td></tr>');
  try {
    const response = await attendanceRecordApi.getMine({ limit: PAGE_SIZE, offset: state.offset });
    const records = response.results || [];
    state.total = response.summary?.total ?? records.length;
    $("#sessionTotal").text(state.total);
    $("#summaryPresent").text(records.filter((record) => record.status === "present").length);
    $("#summaryAbsent").text(records.filter((record) => record.status === "absent").length);
    $("#summaryUnmarked").text(records.filter((record) => record.status === "unmarked").length);
    $("#historyCount").text(`${state.total} attendance record${state.total === 1 ? "" : "s"}`);
    if (!records.length) $("#historyRows").html('<tr><td colspan="3" class="text-center text-muted py-4">No attendance records yet.</td></tr>');
    else $("#historyRows").html(records.map((record) => {
      const markedAt = record.marked_at ? new Date(record.marked_at).toLocaleString() : "—";
      return `<tr><td>Session #${record.session_id}</td><td>${statusBadge(record.status)}</td><td>${escapeHtml(markedAt)}</td></tr>`;
    }).join(""));
    $("#historyPageLabel").text(state.total ? `Showing ${state.offset + 1}–${Math.min(state.offset + records.length, state.total)} of ${state.total}` : "");
    $("#historyPrev").prop("disabled", state.offset === 0);
    $("#historyNext").prop("disabled", state.offset + PAGE_SIZE >= state.total);
  } catch (error) {
    $("#historyRows").html(`<tr><td colspan="3" class="text-center text-danger py-4">${escapeHtml(apiError(error))}</td></tr>`);
    showPageError(error);
  }
}

function bindEvents() {
  $("#refreshAttendance").on("click", () => void refreshAll());
  $("#applyFilters").on("click", () => { state.offset = 0; void loadSessions(); });
  $("#sessionSearch").on("keydown", (event) => { if (event.key === "Enter") { state.offset = 0; void loadSessions(); } });
  $("#sessionPrev").on("click", () => { if (state.offset > 0) { state.offset = Math.max(0, state.offset - PAGE_SIZE); void loadSessions(); } });
  $("#sessionNext").on("click", () => { if (state.offset + PAGE_SIZE < state.total) { state.offset += PAGE_SIZE; void loadSessions(); } });
  $("#sessionRows").on("click", "[data-session-id]", (event) => {
    if (event.target.closest("[data-session-action]")) return;
    const row = $(event.currentTarget);
    const session = state.sessions.find((item) => item.id === Number(row.data("session-id")));
    if (session) void selectSession(session);
  });
  $("#sessionRows").on("click", "[data-session-action]", (event) => {
    event.stopPropagation();
    const session = state.sessions.find((item) => item.id === Number(event.currentTarget.dataset.id));
    if (!session) return;
    if (event.currentTarget.dataset.sessionAction === "edit") openSessionForm(session);
    if (event.currentTarget.dataset.sessionAction === "cancel") void cancelSession(session);
    if (event.currentTarget.dataset.sessionAction === "details") openSessionDetails(session);
  });
  $("#createSession").on("click", () => openSessionForm());
  $("#sessionForm").on("submit", (event) => void saveSession(event));
  $("#employeeSearch").on("input", renderRoster);
  $("#attendanceStatusFilter").on("change", renderRoster);
  $("#reloadRoster").on("click", () => { if (state.selectedSession) void loadRoster(state.selectedSession); });
  $("#rosterRows").on("click", "[data-save-enrollment]", (event) => void saveAttendance(Number(event.currentTarget.dataset.saveEnrollment)));
  $("#completeSession").on("click", () => void finalizeSession());
}

async function loadBatches() {
  try {
    if (state.role === "trainer") {
      const trainer = await trainerApi.getMe();
      const response = await batchApi.getByTrainer(trainer.trainer_id);
      state.batches = response.items || [];
    } else {
      const [activeBatches, inactiveBatches] = await Promise.all([
        loadAdminBatches(true),
        loadAdminBatches(false),
      ]);
      state.batches = [...activeBatches, ...inactiveBatches];
    }
    $("#sessionBatch").html('<option value="">Select a batch</option>' + state.batches.map((batch) => `<option value="${batch.id}">${escapeHtml(batch.batch_name)} · #${batch.id}${batch.is_active === false ? " · Inactive" : ""}</option>`).join(""));
    $("#saveSession").prop("disabled", state.batches.length === 0);
    if (!state.batches.length) {
      $("#sessionBatchHelp").text("No batches are available for this account.");
      $("#noBatchNotice").removeClass("d-none");
    }
  } catch (error) {
    $("#saveSession").prop("disabled", true);
    $("#sessionBatchHelp").text("Batch options could not be loaded. Refresh and try again.");
    $("#noBatchNotice").text("The available batches could not be loaded, so this session cannot be saved yet.").removeClass("d-none");
    showPageError(error);
  }
}

async function loadAdminBatches(isActive) {
  const batches = [];
  let skip = 0;
  let total = 0;
  do {
    const response = await batchApi.getAll({ skip, limit: 100, is_active: isActive });
    batches.push(...(response.items || []));
    total = response.total ?? batches.length;
    skip += 100;
  } while (skip < total);
  return batches;
}

function canManageSession(session) {
  return state.role === "admin" || Number(session.created_by_user_id) === state.userId;
}

function openSessionForm(session = null) {
  const form = document.getElementById("sessionForm");
  if (session) state.selectedSession = session;
  form.reset();
  $("#sessionFormError").addClass("d-none").text("");
  $("#sessionModalTitle").text(session ? "Edit attendance session" : "Create attendance session");
  $("#sessionStatusField").toggleClass("d-none", !session);
  if (session) renderSessions();
  $("#saveSession").text(session ? "Save changes" : "Create session");
  $("#saveSession").prop("disabled", !session && state.batches.length === 0);
  $("#noBatchNotice").toggleClass("d-none", Boolean(session) || state.batches.length > 0);
  $(form.elements.session_id).val(session?.id || "");
  $(form.elements.batch_id).val(session?.batch_id || "").prop("disabled", Boolean(session));
  $("#sessionBatchHelp").toggleClass("d-none", Boolean(session));
  $(form.elements.topic).val(session?.topic || "");
  $(form.elements.status).val(session?.status || "scheduled");
  $(form.elements.session_date).val(session?.session_date || "");
  $(form.elements.start_time).val(session?.start_time?.slice(0, 5) || "");
  $(form.elements.end_time).val(session?.end_time?.slice(0, 5) || "");
  $(form.elements.description).val(session?.description || "");
  sessionModal.show();
}

function openSessionDetails(session) {
  state.selectedSession = session;
  renderSessions();
  $("#sessionDetailsTitle").text(session.topic);
  const details = [
    ["Date", dateLabel(session.session_date)],
    ["Time", `${session.start_time} – ${session.end_time}`],
    ["Batch ID", `#${session.batch_id}`],
    ["Status", session.status],
    ["Description", session.description || "No description provided."],
    ["Created by", session.created_by_user_id == null ? "Legacy session" : `User #${session.created_by_user_id}`],
  ];
  $("#sessionDetailsBody").html(`<dl class="row mb-0">${details.map(([label, value]) => `<dt class="col-sm-4">${escapeHtml(label)}</dt><dd class="col-sm-8">${escapeHtml(value)}</dd>`).join("")}</dl>`);
  sessionDetailsModal.show();
}

async function saveSession(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const values = Object.fromEntries(new FormData(form).entries());
  if (values.end_time <= values.start_time) {
    $("#sessionFormError").text("End time must be later than start time.").removeClass("d-none");
    return;
  }
  const sessionId = values.session_id;
  if (!sessionId && !state.batches.length) {
    $("#noBatchNotice").removeClass("d-none");
    return;
  }
  const payload = {
    topic: values.topic.trim(),
    session_date: values.session_date,
    start_time: values.start_time,
    end_time: values.end_time,
    description: values.description.trim() || null,
  };
  const session = sessionId ? state.sessions.find((item) => item.id === Number(sessionId)) : null;
  const finalizeAfterUpdate = Boolean(session && values.status === "completed" && session.status !== "completed");
  if (!sessionId) {
    payload.batch_id = Number(values.batch_id);
    payload.status = "scheduled";
  } else if (!finalizeAfterUpdate && values.status !== "completed") {
    payload.status = values.status;
  }
  $("#saveSession").prop("disabled", true);
  try {
    if (sessionId) {
      await attendanceSessionApi.update(sessionId, payload);
      if (finalizeAfterUpdate) await attendanceSessionApi.complete(sessionId);
    }
    else await attendanceSessionApi.create(payload);
    sessionModal.hide();
    await loadSessions();
    if (sessionId) {
      const refreshedSession = state.sessions.find((item) => item.id === Number(sessionId));
      if (refreshedSession) await selectSession(refreshedSession);
    }
    await Swal.fire({ icon: "success", title: sessionId ? "Session updated" : "Session created", timer: 1300, showConfirmButton: false });
  } catch (error) {
    $("#sessionFormError").text(apiError(error)).removeClass("d-none");
  } finally {
    $("#saveSession").prop("disabled", !sessionId && state.batches.length === 0);
  }
}

async function cancelSession(session) {
  const confirmation = await Swal.fire({
    icon: "warning",
    title: "Cancel this session?",
    text: `“${session.topic}” will remain in the session list as cancelled.`,
    showCancelButton: true,
    confirmButtonText: "Cancel session",
  });
  if (!confirmation.isConfirmed) return;
  try {
    await attendanceSessionApi.update(session.id, { status: "cancelled" });
    await loadSessions();
    if (state.selectedSession?.id === session.id) await selectSession(state.sessions.find((item) => item.id === session.id));
    await Swal.fire({ icon: "success", title: "Session cancelled", timer: 1300, showConfirmButton: false });
  } catch (error) {
    await Swal.fire({ icon: "error", title: "Could not cancel session", text: apiError(error) });
  }
}

async function refreshAll() {
  $("#pageError").addClass("d-none");
  await loadSessions();
  if (state.selectedSession) await loadRoster(state.selectedSession);
}

async function loadSessions() {
  if (state.loading) return;
  state.loading = true;
  $("#pageError").addClass("d-none");
  $("#sessionRows").html('<tr><td colspan="6" class="text-center text-muted py-4">Loading sessions…</td></tr>');
  const params = { offset: state.offset, limit: PAGE_SIZE };
  const date = $("#dateFilter").val();
  const status = $("#sessionStatus").val();
  const topic = $("#sessionSearch").val().trim();
  const batchId = $("#batchIdFilter").val();
  if (date) params.session_date = date;
  if (status) params.status = status;
  if (topic.length >= 2) params.topic = topic;
  if (batchId) params.batch_id = Number(batchId);
  try {
    const response = await attendanceSessionApi.getAll(params);
    state.sessions = response.results || [];
    state.total = response.summary?.total ?? state.sessions.length;
    $("#sessionTotal").text(state.total);
    $("#sessionCount").text(`${state.total} session${state.total === 1 ? "" : "s"}`);
    renderSessions();
    $("#sessionPageLabel").text(state.total ? `Showing ${state.offset + 1}–${Math.min(state.offset + state.sessions.length, state.total)} of ${state.total}` : "");
    $("#sessionPrev").prop("disabled", state.offset === 0);
    $("#sessionNext").prop("disabled", state.offset + PAGE_SIZE >= state.total);
    if (state.selectedSession && !state.sessions.some((session) => session.id === state.selectedSession.id)) clearSelectedSession();
  } catch (error) {
    state.sessions = [];
    $("#sessionRows").html(`<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(apiError(error))}</td></tr>`);
    showPageError(error);
  } finally {
    state.loading = false;
  }
}

function renderSessions() {
  if (!state.sessions.length) {
    $("#sessionRows").html('<tr><td colspan="6" class="text-center text-muted py-4">No sessions match these filters.</td></tr>');
    return;
  }
  $("#sessionRows").html(state.sessions.map((session) => {
    const selected = state.selectedSession?.id === session.id ? " is-selected" : "";
    const owner = session.created_by_user_id == null ? "Legacy session" : Number(session.created_by_user_id) === state.userId ? "You" : `User #${session.created_by_user_id}`;
    const actions = [`<button class="btn btn-sm btn-outline-primary" type="button">View</button>`];
    if (canManageSession(session)) {
      actions.push(`<button class="btn btn-sm btn-outline-primary" type="button" data-session-action="edit" data-id="${session.id}">Edit</button>`);
      if (session.status === "scheduled") actions.push(`<button class="btn btn-sm btn-outline-danger" type="button" data-session-action="cancel" data-id="${session.id}">Cancel</button>`);
    }
    actions.push(`<button class="btn btn-sm btn-outline-secondary" type="button" data-session-action="details" data-id="${session.id}">View details</button>`);
    return `<tr class="${selected}" data-session-id="${session.id}" tabindex="0"><td><strong>${escapeHtml(session.topic)}</strong><div class="small text-muted">Session #${session.id}</div></td><td>${dateLabel(session.session_date)}<div class="small text-muted">${escapeHtml(session.start_time)} – ${escapeHtml(session.end_time)}</div></td><td>Batch #${session.batch_id}</td><td>${escapeHtml(owner)}</td><td>${statusBadge(session.status)}</td><td class="text-end"><div class="d-flex justify-content-end flex-wrap gap-1">${actions.join("")}</div></td></tr>`;
  }).join(""));
}

async function selectSession(session) {
  state.selectedSession = session;
  $("#rosterTitle").text(session.topic);
  $("#rosterMeta").text(`${dateLabel(session.session_date)} · ${session.start_time}–${session.end_time} · Batch #${session.batch_id} · ${session.status}`);
  $("#reloadRoster").removeClass("d-none");
  const canManage = canManageSession(session);
  $("#completeSession").toggleClass("d-none", session.status !== "scheduled" || !canManage).prop("disabled", false);
  $("#employeeSearch").val("");
  $("#summaryPresent, #summaryAbsent, #summaryUnmarked").text("—");
  renderSessions();
  await loadRoster(session);
  document.getElementById("rosterPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearSelectedSession() {
  state.selectedSession = null;
  state.roster = [];
  state.records = [];
  $("#rosterTitle").text("Choose a session");
  $("#rosterMeta").text("Select a session to load its enrolled employees.");
  $("#rosterRows").html('<tr><td colspan="4" class="text-center text-muted py-4">Choose a session to see the roster.</td></tr>');
  $("#reloadRoster, #completeSession").addClass("d-none");
  $("#summaryPresent, #summaryAbsent, #summaryUnmarked").text("—");
  renderSessions();
}

async function loadRoster(session) {
  $("#rosterRows").html('<tr><td colspan="4" class="text-center text-muted py-4">Loading enrolled employees and attendance…</td></tr>');
  $("#rosterCount").text("");
  try {
    const [enrollments, records, summary] = await Promise.all([
      loadBatchEnrollments(session.batch_id),
      attendanceRecordApi.getBySessionId(session.id),
      attendanceSessionApi.getSummary(session.id),
    ]);
    if (state.selectedSession?.id !== session.id) return;
    state.roster = enrollments;
    state.records = Array.isArray(records) ? records : [];
    updateSummary(summary);
    renderRoster();
    $("#completeSession").prop("disabled", session.status !== "scheduled");
  } catch (error) {
    $("#rosterRows").html(`<tr><td colspan="4" class="text-center text-danger py-4">${escapeHtml(apiError(error))}</td></tr>`);
    showPageError(error);
  }
}

async function loadBatchEnrollments(batchId) {
  const first = await enrollmentApi.getByBatch(batchId, { page: 1, size: 100 });
  const enrollments = [...(first.items || [])];
  const pages = Math.ceil((first.total || enrollments.length) / 100);
  for (let page = 2; page <= pages; page += 1) {
    const response = await enrollmentApi.getByBatch(batchId, { page, size: 100 });
    enrollments.push(...(response.items || []));
  }
  return enrollments;
}

function updateSummary(summary) {
  $("#summaryPresent").text(summary?.present ?? "—");
  $("#summaryAbsent").text(summary?.absent ?? "—");
  $("#summaryUnmarked").text(summary?.unmarked ?? summary?.["unmarked"] ?? "—");
}

function renderRoster() {
  const query = $("#employeeSearch").val().trim().toLowerCase();
  const statusFilter = $("#attendanceStatusFilter").val();
  const recordsByEnrollment = new Map(state.records.map((record) => [record.enrollment_id, record]));
  const enrollments = state.roster.filter((enrollment) => {
    const employee = enrollment.employee || {};
    const matchesSearch = `${employee.full_name || ""} ${employee.email || ""} ${enrollment.enrollment_id}`.toLowerCase().includes(query);
    const matchesStatus = !statusFilter || (recordsByEnrollment.get(enrollment.enrollment_id)?.status || "unmarked") === statusFilter;
    return matchesSearch && matchesStatus;
  });
  $("#rosterCount").text(`${enrollments.length} of ${state.roster.length} enrolled employee${state.roster.length === 1 ? "" : "s"}`);
  if (!enrollments.length) {
    $("#rosterRows").html(`<tr><td colspan="4" class="text-center text-muted py-4">${state.roster.length ? "No employees match this search." : "No enrolled employees were found for this batch."}</td></tr>`);
    return;
  }
  const canEdit = state.selectedSession?.status === "scheduled" && canManageSession(state.selectedSession);
  $("#rosterRows").html(enrollments.map((enrollment) => {
    const employee = enrollment.employee || {};
    const record = recordsByEnrollment.get(enrollment.enrollment_id);
    const currentStatus = record?.status || "unmarked";
    const selector = `<select class="form-select form-select-sm attendance-status" aria-label="Attendance for ${escapeHtml(employee.full_name)}" data-status-for="${enrollment.enrollment_id}" ${canEdit ? "" : "disabled"}><option value="present" ${currentStatus === "present" ? "selected" : ""}>Present</option><option value="absent" ${currentStatus === "absent" ? "selected" : ""}>Absent</option>${currentStatus === "unmarked" ? '<option value="unmarked" selected>Unmarked</option>' : ""}</select>`;
    const action = canEdit ? `<button class="btn btn-sm btn-outline-primary" type="button" data-save-enrollment="${enrollment.enrollment_id}">${record ? "Update" : "Mark"}</button>` : '<span class="attendance-note">Read only</span>';
    return `<tr><td><strong>${escapeHtml(employee.full_name || "Employee")}</strong><div class="small text-muted">${escapeHtml(employee.email || "")} · #${enrollment.enrollment_id}</div></td><td>${escapeHtml(enrollment.status || "Enrolled")}</td><td>${selector}<div class="mt-1">${statusBadge(currentStatus)}</div></td><td class="text-end">${action}</td></tr>`;
  }).join(""));
}

async function saveAttendance(enrollmentId) {
  const session = state.selectedSession;
  const select = document.querySelector(`[data-status-for="${enrollmentId}"]`);
  if (!session || !select || !["present", "absent"].includes(select.value)) return;
  const record = state.records.find((item) => item.enrollment_id === enrollmentId);
  try {
    if (record) await attendanceRecordApi.update(record.id, { status: select.value });
    else await attendanceRecordApi.create({ session_id: session.id, enrollment_id: enrollmentId, status: select.value });
    await loadRoster(session);
    await Swal.fire({ icon: "success", title: "Attendance saved", timer: 1200, showConfirmButton: false });
  } catch (error) {
    await Swal.fire({ icon: "error", title: "Could not save attendance", text: apiError(error) });
  }
}

async function finalizeSession() {
  const session = state.selectedSession;
  if (!session) return;
  const confirmation = await Swal.fire({
    icon: "warning",
    title: "Finalize attendance?",
    text: "The backend fills any unmarked attendance as present. Attendance can still be edited afterward.",
    showCancelButton: true,
    confirmButtonText: "Finalize attendance",
  });
  if (!confirmation.isConfirmed) return;
  try {
    await attendanceSessionApi.complete(session.id);
    await Swal.fire({ icon: "success", title: "Attendance finalized", timer: 1400, showConfirmButton: false });
    await loadSessions();
    const updated = state.sessions.find((item) => item.id === session.id) || { ...session, status: "completed" };
    await selectSession(updated);
  } catch (error) {
    await Swal.fire({ icon: "error", title: "Could not finalize attendance", text: apiError(error) });
  }
}

void initialize();
