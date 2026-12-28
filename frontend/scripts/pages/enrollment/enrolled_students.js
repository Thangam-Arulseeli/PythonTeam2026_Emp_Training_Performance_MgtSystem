import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import { showApiError } from "../../utils/error_handler.js";
import { escapeHtml, formatDate } from "../../utils/formatters.js";
import { updateSelectedBatchInfo } from "./batches.js";

const STATUS_BADGE_CLASSES = {
  Enrolled: "bg-success",
  Paused: "bg-warning text-dark",
  Completed: "bg-primary",
  Cancelled: "bg-secondary",
};

const ENROLLMENT_PAGE_SIZE = 10;

let enrollmentPage = 1;
const statusModalEl = document.getElementById("updateStatusModal");
const statusModal = statusModalEl ? bootstrap.Modal.getOrCreateInstance(statusModalEl) : null;

export async function loadBatchEnrollments(
  selectedBatchId,
  page = 1,
  onEnrolledSetChanged = () => {}
) {
  if (!selectedBatchId) {
    $("#enrolledCountText").text("Select a batch first");
    $("#enrolledTableBody").html(
      '<tr><td colspan="6" class="text-center text-muted py-4">Select a batch to view enrolled employees.</td></tr>'
    );
    $("#enrollmentPageInfo").text("--");
    $("#enrollmentPrevBtn").prop("disabled", true);
    $("#enrollmentNextBtn").prop("disabled", true);
    onEnrolledSetChanged(new Set());
    return;
  }

  enrollmentPage = page;
  const statusFilter = $("#enrollmentStatusFilter").val() || undefined;

  const data = await enrollmentApi.getByBatch(selectedBatchId, {
    page: enrollmentPage,
    size: ENROLLMENT_PAGE_SIZE,
    status: statusFilter,
  });

  updateSelectedBatchInfo(selectedBatchId, data?.batch);

  const items = Array.isArray(data?.items) ? data.items : [];
  const total = Number(data?.total ?? items.length);
  const enrolledIds = new Set(
    items.map((item) => item.employee?.employee_id).filter(Boolean)
  );

  $("#enrolledCountText").text(`${total} enrollment(s) in this batch`);

  const $tbody = $("#enrolledTableBody");
  if (!items.length) {
    $tbody.html(
      '<tr><td colspan="6" class="text-center text-muted py-4">No enrollments found for this batch.</td></tr>'
    );
    $("#enrollmentPageInfo").text("0 records");
    $("#enrollmentPrevBtn").prop("disabled", true);
    $("#enrollmentNextBtn").prop("disabled", true);
  } else {
    $tbody.html(
      items
        .map((item) => {
          const emp = item.employee || {};
          const badgeClass = STATUS_BADGE_CLASSES[item.status] || "bg-secondary";
          const isTerminal = item.status === "Completed" || item.status === "Cancelled";
          return `
            <tr>
              <td class="fw-medium">${escapeHtml(emp.full_name || "--")}</td>
              <td>${escapeHtml(emp.email || "--")}</td>
              <td>${escapeHtml(formatDate(item.enrollment_date))}</td>
              <td><span class="badge ${badgeClass}">${escapeHtml(item.status)}</span></td>
              <td class="small text-muted">${escapeHtml(item.remarks || "--")}</td>
              <td class="text-end">
                <button
                  type="button"
                  class="btn btn-outline-primary btn-sm js-change-status"
                  data-enrollment-id="${escapeHtml(item.enrollment_id)}"
                  data-employee-name="${escapeHtml(emp.full_name || "")}"
                  data-current-status="${escapeHtml(item.status)}"
                  data-remarks="${escapeHtml(item.remarks || "")}"
                  ${isTerminal ? "disabled title='Terminal status cannot be updated'" : ""}
                >
                  Change Status
                </button>
              </td>
            </tr>
          `;
        })
        .join("")
    );

    $("#enrollmentPageInfo").text(`Page ${data.page} (${total} total)`);
    $("#enrollmentPrevBtn").prop("disabled", !data.previous_page);
    $("#enrollmentNextBtn").prop("disabled", !data.next_page);
  }

  onEnrolledSetChanged(enrolledIds);
}

export function bindEnrolledStudentsEvents({ getSelectedBatchId, onEnrolledSetChanged }) {
  $("#enrollmentStatusFilter").on("change", () => {
    void loadBatchEnrollments(getSelectedBatchId(), 1, onEnrolledSetChanged).catch((err) =>
      showApiError(err)
    );
  });

  $("#enrollmentPrevBtn").on("click", () => {
    if (enrollmentPage > 1) {
      void loadBatchEnrollments(
        getSelectedBatchId(),
        enrollmentPage - 1,
        onEnrolledSetChanged
      ).catch((err) => showApiError(err));
    }
  });

  $("#enrollmentNextBtn").on("click", () => {
    void loadBatchEnrollments(
      getSelectedBatchId(),
      enrollmentPage + 1,
      onEnrolledSetChanged
    ).catch((err) => showApiError(err));
  });

  $(document).on("click", ".js-change-status", function () {
    const $btn = $(this);
    $("#statusEnrollmentId").val($btn.data("enrollmentId"));
    $("#statusEmployeeInfo").text(`Employee: ${$btn.data("employeeName")}`);
    $("#newStatusSelect").val($btn.data("currentStatus"));
    $("#statusRemarksInput").val($btn.data("remarks") || "");
    statusModal?.show();
  });

  $("#updateStatusForm").on("submit", async function (event) {
    event.preventDefault();
    const enrollmentId = Number($("#statusEnrollmentId").val());
    const status = $("#newStatusSelect").val();
    const remarks = String($("#statusRemarksInput").val() || "").trim() || null;

    if ((status === "Paused" || status === "Cancelled") && !remarks) {
      await Swal.fire({
        icon: "warning",
        title: "Remarks required",
        text: "Please enter remarks when pausing or cancelling an enrollment.",
      });
      return;
    }

    $("#saveStatusBtn").prop("disabled", true).text("Saving...");
    try {
      await enrollmentApi.updateStatus(enrollmentId, { status, remarks });
      statusModal?.hide();
      await Swal.fire({
        icon: "success",
        title: "Status updated",
        timer: 1400,
        showConfirmButton: false,
      });
      await loadBatchEnrollments(getSelectedBatchId(), enrollmentPage, onEnrolledSetChanged);
    } catch (error) {
      await showApiError(error);
    } finally {
      $("#saveStatusBtn").prop("disabled", false).text("Save Status");
    }
  });
}
