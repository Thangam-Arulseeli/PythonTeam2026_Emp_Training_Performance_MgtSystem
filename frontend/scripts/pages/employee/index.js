import authApi from "../../api/auth/auth_api.js";
import attendanceRecordApi from "../../api/attendance/attendance_record_api.js";
import attendanceSessionApi from "../../api/attendance/attendance_session_api.js";
import employeeApi from "../../api/employee/employee_api.js";
import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import assessmentApi from "../../api/evaluation/assessment_api.js";
import { showApiError } from "../../utils/error_handler.js";
import { renderAssessmentSummary } from "./assessments_summary.js";
import {
  ATTENDANCE_PAGE_SIZE,
  bindAttendancePagination,
  renderAttendanceSummaryAndStat,
  renderAttendanceTable,
} from "./attendance.js";
import { renderEnrollments, renderUpcomingSessions } from "./enrollments.js";
import { loadPerformanceSummary } from "./performance_summary.js";
import { renderDocuments, renderProfile } from "./profile.js";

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

bindAttendancePagination();
void initEmployeeDashboard();
