import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import { showApiError } from "../../utils/error_handler.js";
import {
  escapeHtml,
  formatDate,
  renderEnrollmentStatusBadge,
} from "../../utils/trainer/formatters.js";
import { trainerState } from "./state.js";

const $traineeBatchSelect = $("#traineeBatchSelect");
const $traineesLoading = $("#traineesLoading");
const $traineesEmpty = $("#traineesEmpty");
const $traineesEmptyText = $("#traineesEmptyText");
const $traineesTableWrap = $("#traineesTableWrap");
const $traineesTableBody = $("#traineesTableBody");

const statusModalEl = document.getElementById("enrollmentStatusModal");
const statusModal = statusModalEl
  ? bootstrap.Modal.getOrCreateInstance(statusModalEl)
  : null;
const $statusModalLoading = $("#enrollmentStatusLoading");
const $statusForm = $("#enrollmentStatusForm");
const $enrollmentIdInput = $("#enrollmentIdInput");
const $enrollmentEmployeeName = $("#enrollmentEmployeeName");
const $enrollmentEmployeeEmail = $("#enrollmentEmployeeEmail");
const $enrollmentStatusSelect = $("#enrollmentStatusSelect");
const $enrollmentRemarksInput = $("#enrollmentRemarksInput");

let currentBatchId = null;

// Toggle loading, empty, and table views in the Trainees section.
function setTraineesViewState({ loading = false, empty = false, emptyMessage = "" }) {
  $traineesLoading.toggleClass("d-none", !loading);
  $traineesEmpty.toggleClass("d-none", !empty);
  $traineesTableWrap.toggleClass("d-none", loading || empty);
  if (emptyMessage) {
    $traineesEmptyText.text(emptyMessage);
  }
}

// Toggle the spinner and disabled state on the status-update submit button.
function setStatusSubmitPending(isPending) {
  const $btn = $statusForm.find('button[type="submit"]');
  $btn.prop("disabled", isPending);
  $btn.find(".spinner-border").toggleClass("d-none", !isPending);
  $btn.find(".submit-label").text(isPending ? "Updating..." : "Update status");
}

// Populate the batch dropdown from the trainer's assigned batches.
export function populateTraineesBatchDropdown(selectedBatchId = null) {
  const batches = trainerState.batches;

  if (!batches.length) {
    $traineeBatchSelect.html('<option value="">No batches assigned yet</option>');
    $traineeBatchSelect.prop("disabled", true);
    currentBatchId = null;
    setTraineesViewState({ empty: true, emptyMessage: "No batches assigned yet." });
    return;
  }

  $traineeBatchSelect.prop("disabled", false);
  const optionsHtml = batches
    .map((batch) => {
      const courseName =
        trainerState.coursesById[batch.course_id]?.course_name || `Course #${batch.course_id}`;
      return `<option value="${batch.id}">${escapeHtml(batch.batch_name)} (${escapeHtml(courseName)})</option>`;
    })
    .join("");

  $traineeBatchSelect.html(optionsHtml);

  const targetId = selectedBatchId || currentBatchId || batches[0].id;
  $traineeBatchSelect.val(String(targetId));
  void loadTraineesForBatch(Number(targetId));
}

// Select a specific batch in the dropdown and load its trainees.
export function selectBatchAndLoadTrainees(batchId) {
  if (!batchId) {
    return;
  }
  $traineeBatchSelect.val(String(batchId));
  void loadTraineesForBatch(Number(batchId));
}

// Fetch and render all enrolled employees for the selected batch.
export async function loadTraineesForBatch(batchId) {
  if (!batchId) {
    setTraineesViewState({ empty: true, emptyMessage: "Select a batch to view trainees." });
    return;
  }

  currentBatchId = batchId;
  setTraineesViewState({ loading: true });

  try {
    const response = await enrollmentApi.getByBatch(batchId, { page: 1, size: 100 });
    const items = response?.items || [];

    if (!items.length) {
      setTraineesViewState({
        empty: true,
        emptyMessage: "No trainees enrolled in this batch yet.",
      });
      return;
    }

    const rowsHtml = items
      .map((item) => {
        const employee = item.employee || {};
        return `
          <tr>
            <td class="fw-semibold">${escapeHtml(employee.full_name || "-")}</td>
            <td>${escapeHtml(employee.email || "-")}</td>
            <td>${escapeHtml(formatDate(item.enrollment_date))}</td>
            <td>${renderEnrollmentStatusBadge(item.status)}</td>
            <td class="small text-muted">${escapeHtml(item.remarks || "-")}</td>
            <td class="text-end">
              <button
                type="button"
                class="btn btn-outline-primary btn-sm rounded-pill js-update-enrollment-btn"
                data-enrollment-id="${item.enrollment_id}"
              >
                Update status
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    $traineesTableBody.html(rowsHtml);
    setTraineesViewState({ loading: false, empty: false });
  } catch (xhr) {
    setTraineesViewState({ empty: true, emptyMessage: "Unable to load trainees." });
    await showApiError(xhr);
  }
}

// Open the status-update modal and load the latest enrollment details.
async function openEnrollmentStatusModal(enrollmentId) {
  if (!statusModal) {
    return;
  }

  $statusModalLoading.removeClass("d-none");
  $statusForm.addClass("d-none");
  const validator = $statusForm.data("validator");
  if (validator) {
    validator.resetForm();
  }
  statusModal.show();

  try {
    const enrollment = await enrollmentApi.getById(enrollmentId);
    $enrollmentIdInput.val(String(enrollment.enrollment_id));
    $enrollmentEmployeeName.text(enrollment.employee?.full_name || "-");
    $enrollmentEmployeeEmail.text(enrollment.employee?.email || "-");
    $enrollmentStatusSelect.val(enrollment.status || "Enrolled");
    $enrollmentRemarksInput.val(enrollment.remarks || "");

    $statusModalLoading.addClass("d-none");
    $statusForm.removeClass("d-none");
  } catch (xhr) {
    statusModal.hide();
    await showApiError(xhr);
  }
}

// Confirm with SweetAlert2 and submit the enrollment status update.
async function submitEnrollmentStatusUpdate() {
  const enrollmentId = Number($enrollmentIdInput.val());
  const status = $enrollmentStatusSelect.val();
  const remarks = ($enrollmentRemarksInput.val() || "").trim();

  const confirmation = await Swal.fire({
    icon: "question",
    title: "Update enrollment status?",
    text: `Change status to "${status}"?`,
    showCancelButton: true,
    confirmButtonText: "Yes, update",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#723e31",
  });

  if (!confirmation.isConfirmed) {
    return;
  }

  setStatusSubmitPending(true);
  try {
    await enrollmentApi.updateStatus(enrollmentId, {
      status,
      remarks: remarks || null,
    });
    if (statusModal) {
      statusModal.hide();
    }
    await Swal.fire({
      icon: "success",
      title: "Status updated",
      text: `Enrollment status changed to ${status}.`,
      confirmButtonColor: "#723e31",
    });
    await loadTraineesForBatch(currentBatchId);
  } catch (xhr) {
    await showApiError(xhr);
  } finally {
    setStatusSubmitPending(false);
  }
}

// Initialize dropdown, table action, and form validation for Trainees.
export function initTraineesSection() {
  $traineeBatchSelect.on("change", function () {
    const batchId = Number($(this).val());
    void loadTraineesForBatch(batchId);
  });

  $traineesTableBody.on("click", ".js-update-enrollment-btn", function () {
    const enrollmentId = $(this).data("enrollment-id");
    if (enrollmentId) {
      void openEnrollmentStatusModal(enrollmentId);
    }
  });

  $statusForm.validate({
    rules: {
      status: { required: true },
      remarks: { maxlength: 1500 },
    },
    errorClass: "is-invalid",
    validClass: "is-valid",
    errorElement: "div",
    errorPlacement(error, element) {
      error.addClass("invalid-feedback");
      error.insertAfter(element);
    },
    submitHandler() {
      void submitEnrollmentStatusUpdate();
      return false;
    },
  });
}
