import attendanceRecordApi from "../../api/attendance/attendance_record_api.js";
import { showApiError } from "../../utils/error_handler.js";
import { escapeHtml, formatDate, formatDateTime } from "../../utils/formatters.js";

const ATTENDANCE_BADGE_CLASSES = {
  present: "bg-success",
  absent: "bg-danger",
  unmarked: "bg-secondary",
};

export const ATTENDANCE_PAGE_SIZE = 10;
let attendanceOffset = 0;

export function renderAttendanceSummaryAndStat(records) {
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

export function renderAttendanceTable(data) {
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

export function bindAttendancePagination() {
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
}
