import employeeApi from "../../api/employee/employee_api.js";
import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import { showApiError } from "../../utils/error_handler.js";
import { escapeHtml } from "../../utils/formatters.js";

const EMPLOYEE_PAGE_SIZE = 10;

let employeeSkip = 0;
let allEmployeesCache = [];
let currentSelectedBatchId = null;
let currentEnrolledIds = new Set();

export function setEnrollmentContext(selectedBatchId, enrolledIds) {
  currentSelectedBatchId = selectedBatchId;
  currentEnrolledIds = enrolledIds || new Set();
  renderEmployeesTable();
}

export function renderEmployeesTable() {
  const query = String($("#employeeSearchInput").val() || "").trim().toLowerCase();
  const filtered = query
    ? allEmployeesCache.filter(
        (e) =>
          String(e.full_name || "").toLowerCase().includes(query) ||
          String(e.email || "").toLowerCase().includes(query)
      )
    : allEmployeesCache;

  const $tbody = $("#employeesTableBody");
  if (!filtered.length) {
    $tbody.html(
      '<tr><td colspan="5" class="text-center text-muted py-4">No active employees found.</td></tr>'
    );
    return;
  }

  $tbody.html(
    filtered
      .map((emp) => {
        const alreadyEnrolled = currentEnrolledIds.has(emp.employee_id);
        const disabledAttr = !currentSelectedBatchId || alreadyEnrolled ? "disabled" : "";
        const btnLabel = alreadyEnrolled ? "Enrolled" : "Enroll";
        const btnClass = alreadyEnrolled ? "btn-outline-secondary" : "btn-primary";
        return `
          <tr>
            <td>#${escapeHtml(emp.employee_id)}</td>
            <td class="fw-medium">${escapeHtml(emp.full_name)}</td>
            <td>${escapeHtml(emp.email)}</td>
            <td class="text-capitalize">${escapeHtml(emp.department || "--")}</td>
            <td class="text-end">
              <button
                type="button"
                class="btn ${btnClass} btn-sm js-enroll-btn"
                data-employee-id="${escapeHtml(emp.employee_id)}"
                data-employee-name="${escapeHtml(emp.full_name)}"
                ${disabledAttr}
              >
                ${btnLabel}
              </button>
            </td>
          </tr>
        `;
      })
      .join("")
  );
}

export async function loadEmployees(skip = 0) {
  employeeSkip = Math.max(0, skip);
  const data = await employeeApi.getAll({ skip: employeeSkip, limit: EMPLOYEE_PAGE_SIZE });
  allEmployeesCache = Array.isArray(data?.items) ? data.items : [];
  const total = Number(data?.total ?? allEmployeesCache.length);

  renderEmployeesTable();

  if (!total) {
    $("#employeePageInfo").text("0 employees");
    $("#employeePrevBtn").prop("disabled", true);
    $("#employeeNextBtn").prop("disabled", true);
    return;
  }

  const start = employeeSkip + 1;
  const end = Math.min(employeeSkip + allEmployeesCache.length, total);
  $("#employeePageInfo").text(`Showing ${start}–${end} of ${total}`);
  $("#employeePrevBtn").prop("disabled", employeeSkip <= 0);
  $("#employeeNextBtn").prop("disabled", employeeSkip + EMPLOYEE_PAGE_SIZE >= total);
}

export function bindEmployeesDirectoryEvents({ onEnrolled }) {
  $("#employeeSearchInput").on("input", () => {
    renderEmployeesTable();
  });

  $("#employeePrevBtn").on("click", () => {
    void loadEmployees(employeeSkip - EMPLOYEE_PAGE_SIZE).catch((err) => showApiError(err));
  });

  $("#employeeNextBtn").on("click", () => {
    void loadEmployees(employeeSkip + EMPLOYEE_PAGE_SIZE).catch((err) => showApiError(err));
  });

  $(document).on("click", ".js-enroll-btn", async function () {
    if (!currentSelectedBatchId) {
      return;
    }
    const $btn = $(this);
    const employeeId = Number($btn.data("employeeId"));
    const employeeName = $btn.data("employeeName");

    $btn.prop("disabled", true).text("Enrolling...");
    try {
      await enrollmentApi.create({
        employee_id: employeeId,
        batch_id: currentSelectedBatchId,
      });
      await Swal.fire({
        icon: "success",
        title: "Enrolled",
        text: `${employeeName} has been enrolled in the batch.`,
        timer: 1500,
        showConfirmButton: false,
      });
      await onEnrolled();
    } catch (error) {
      $btn.prop("disabled", false).text("Enroll");
      await showApiError(error);
    }
  });
}
