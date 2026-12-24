
import authApi from "../../api/auth/auth_api.js";
import performanceApi from "../../api/evaluation/performance_api.js";
import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import { getDashboardPathForRole, logout } from "../../utils/auth_guard.js";
import { loadNavbarUserName } from "../../utils/profile.js";

$(document).ready(async function () {
    const staffSection = $("#staffSection");
    const employeeSection = $("#employeeSection");

    const enrollmentSelect = $("#enrollmentSelect");
    const searchTrainee = $("#searchTrainee");

    const previewSection = $("#previewSection");
    const evaluationSection = $("#evaluationSection");
    const resultSection = $("#resultSection");

    const performanceForm = $("#performanceForm");

    const alertMessage = $("#alertMessage");
    const loadingMessage = $("#loadingMessage");
    const emptyMessage = $("#emptyMessage");

    const saveEvaluationBtn = $("#saveEvaluationBtn");

    let currentRole = "";
    let enrollments = [];
    let selectedEnrollment = null;
    let currentEvaluation = null;

    function initializeTooltips() {

        const tooltipElements = document.querySelectorAll(
            '[data-bs-toggle="tooltip"]'
        );

        tooltipElements.forEach(element => {
            bootstrap.Tooltip.getOrCreateInstance(element);
        });
    }

    initializeTooltips();

    function showAlert(message, type = "danger") {
        alertMessage
            .removeClass("d-none alert-success alert-danger alert-warning alert-info")
            .addClass(`alert-${type}`)
            .text(message);

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    function hideAlert() {
        alertMessage.addClass("d-none").text("");
    }

    function showLoading() {
        loadingMessage.removeClass("d-none");
    }

    function hideLoading() {
        loadingMessage.addClass("d-none");
    }

    function hideEmptyMessage() {
        emptyMessage.addClass("d-none");
    }

    function showEmptyMessage() {
        emptyMessage.removeClass("d-none");
    }

    function getErrorMessage(error) {
        return (
            error?.responseJSON?.detail ||
            error?.responseJSON?.message ||
            error?.message ||
            "Something went wrong. Please try again."
        );
    }

    function formatPercentage(value) {
        return `${Number(value || 0).toFixed(2)}%`;
    }

    function setProgress(elementId, value) {
        const percentage = Math.min(100, Math.max(0, Number(value) || 0));

        $(elementId)
            .css("width", `${percentage}%`)
            .attr("aria-valuenow", percentage)
            .attr("aria-valuemin", 0)
            .attr("aria-valuemax", 100);
    }

    function updateSaveButton(isUpdate = false) {
        if (isUpdate) {
            saveEvaluationBtn.html(
                '<i class="bi bi-pencil-square me-1"></i> Update Evaluation'
            );
        } else {
            saveEvaluationBtn.html(
                '<i class="bi bi-check-circle me-1"></i> Save Evaluation'
            );
        }
    }

    async function initializePage() {
        try {
            const profile = await authApi.getProfile();
            await loadNavbarUserName({ profile });
            console.log("Logged-in employee profile:", profile);
            currentRole = profile.role?.toLowerCase();
            $("#dashboard-link").attr(
                "href",
                `./${getDashboardPathForRole(currentRole)}`
            );
            if (currentRole === "admin" || currentRole === "trainer") {
                staffSection.removeClass("d-none");
                await loadEnrollments();

            } else if (currentRole === "employee") {
                employeeSection.removeClass("d-none");
            } else {
                showAlert("Your account does not have access to this page.");
            }

        } catch (error) {
            console.error("Profile loading error:", error);
            showAlert("Unable to load your profile. Please log in again.");
        }
    }

    
    async function loadEnrollments() {
        try {
            showLoading();
            hideAlert();
            hideEmptyMessage();

            const response = await enrollmentApi.getAll({
                page: 1,
                size: 100
            });

            console.log("Trainer enrollment API response:", response);

            const allEnrollments = response.items || [];

            enrollments = allEnrollments.filter(enrollment =>
                ["Enrolled", "Completed"].includes(enrollment.status)
            );

            console.log("Filtered enrollments:", enrollments);

            updateSummaryCards();
            renderEnrollmentOptions(enrollments);

            if (enrollments.length === 0) {
                showEmptyMessage();
                console.warn("No enrolled or completed records were returned for this account.");
            }

        } catch (error) {
            console.error("Enrollment loading error:", error);
            console.error("API response:", error.responseJSON);

            showAlert(getErrorMessage(error));

        } finally {
            hideLoading();
        }
    }


    function updateSummaryCards() {

        const enrolledCount = enrollments.filter(
            item => item.status === "Enrolled"
        ).length;

        const completedCount = enrollments.filter(
            item => item.status === "Completed"
        ).length;

        $("#totalTrainees").text(enrollments.length);
        $("#evaluatedCount").text(enrolledCount);
        $("#pendingCount").text(completedCount);

        // Update the summary labels to reflect actual enrollment data.
        $("#evaluatedCount")
            .closest(".card")
            .find("p")
            .text("Enrolled Trainees");

        $("#pendingCount")
            .closest(".card")
            .find("p")
            .text("Completed Enrollments");
    }


    function renderEnrollmentOptions(list) {
        enrollmentSelect.empty();
        enrollmentSelect.append(
            `<option value="">Select a trainee</option>`
        );

        list.forEach(enrollment => {

            const employeeName = enrollment.employee?.full_name || "Unknown Employee";
            const batchName = enrollment.batch?.batch_name || "Unknown Batch";

            const option = `
                <option value="${enrollment.enrollment_id}">
                    ${employeeName} - ${batchName}
                    (ID: ${enrollment.enrollment_id})
                </option>
            `;

            enrollmentSelect.append(option);
        });
    }

    searchTrainee.on("input", function () {

        const searchValue = $(this).val()
            .trim()
            .toLowerCase();

        const filteredEnrollments = enrollments.filter(enrollment => {

            const employeeName = enrollment.employee?.full_name?.toLowerCase() || "";
            const batchName = enrollment.batch?.batch_name?.toLowerCase() || "";
            return (
                employeeName.includes(searchValue) ||
                batchName.includes(searchValue)
            );
        });

        renderEnrollmentOptions(filteredEnrollments);

    });


    enrollmentSelect.on("change", async function () {
        const enrollmentId = Number($(this).val());

        hideAlert();
        hideEmptyMessage();

        previewSection.addClass("d-none");
        evaluationSection.addClass("d-none");
        resultSection.addClass("d-none");

        currentEvaluation = null;
        selectedEnrollment = null;

        if (!enrollmentId) {
            return;
        }

        selectedEnrollment = enrollments.find(
            item => item.enrollment_id === enrollmentId
        );

        if (!selectedEnrollment) {
            return;
        }

        await loadSelectedEnrollment(enrollmentId);
    });


    async function loadSelectedEnrollment(enrollmentId) {
        try {
            showLoading();

            const preview = await performanceApi.getPreview(enrollmentId);
            displayPreview(preview);

            // Check whether an evaluation already exists.
            try {
                const evaluation = await performanceApi.getByEnrollmentId(enrollmentId);
                currentEvaluation = evaluation;
                displayResult(evaluation);
                evaluationSection.addClass("d-none");
            } catch (error) {
                if (error.status === 404) {
                    currentEvaluation = null;
                    resultSection.addClass("d-none");

                    showEmptyMessage();
                    evaluationSection.removeClass("d-none");

                    updateSaveButton(false);

                } else {
                    throw error;
                }
            }

        } catch (error) {
            console.error("Performance loading error:", error);
            showAlert(getErrorMessage(error));
        } finally {
            hideLoading();
        }
    }


    function displayPreview(data) {

        previewSection.removeClass("d-none");

        $("#previewEmployeeName").text(data.employee_name);
        $("#previewEmployeeEmail").text(data.employee_email);
        $("#previewBatchName").text(data.batch_name);
        $("#previewEnrollmentId").text(data.enrollment_id);

        $("#assessmentPercentage").text(
            formatPercentage(data.assessment_score_pct)
        );

        $("#attendancePercentage").text(
            formatPercentage(data.attendance_pct)
        );

        $("#assessmentDetails").text(
            `${data.total_assessments_completed} of ${data.total_assessments_assigned} assessments completed`
        );

        $("#attendanceDetails").text(
            `${data.total_sessions_attended} of ${data.total_sessions_conducted} sessions attended`
        );

        setProgress(
            "#assessmentProgress",
            data.assessment_score_pct
        );

        setProgress(
            "#attendanceProgress",
            data.attendance_pct
        );

    }


    function displayResult(data) {

        resultSection.removeClass("d-none");
        hideEmptyMessage();

        $("#resultEmployeeName").text(data.employee_name);
        $("#resultBatchName").text(data.batch_name);

        $("#resultFinalScore").text(
            formatPercentage(data.final_score)
        );

        $("#resultGrade").text(data.grade);

        $("#resultCertification").text(
            data.is_certified ? "Certified" : "Not Certified"
        );

        $("#resultAssessment").text(
            formatPercentage(data.assessment_score_pct)
        );

        $("#resultAttendance").text(
            formatPercentage(data.attendance_pct)
        );

        $("#resultCommunication").text(
            formatPercentage(data.communication_score)
        );

        $("#resultBehaviour").text(
            formatPercentage(data.behaviour_score)
        );

        $("#resultTeamwork").text(
            formatPercentage(data.teamwork_score)
        );

        $("#resultFeedback").text(
            data.feedback || "No feedback provided."
        );

        if (currentRole === "admin" || currentRole === "trainer") {

            $("#editResultActions").removeClass("d-none");

        } else {

            $("#editResultActions").addClass("d-none");

        }

    }


    $("#editEvaluationBtn").on("click", function () {

        if (!currentEvaluation) {
            return;
        }

        $("#communicationScore").val(
            currentEvaluation.communication_score
        );

        $("#behaviourScore").val(
            currentEvaluation.behaviour_score
        );

        $("#teamworkScore").val(
            currentEvaluation.teamwork_score
        );

        $("#feedback").val(
            currentEvaluation.feedback || ""
        );

        resultSection.removeClass("d-none");
        evaluationSection.removeClass("d-none");

        updateSaveButton(true);
        evaluationSection[0].scrollIntoView({
            behavior: "smooth"
        });

    });

    function validateForm() {

        const communication = Number($("#communicationScore").val());
        const behaviour = Number($("#behaviourScore").val());
        const teamwork = Number($("#teamworkScore").val());

        const scores = [
            communication,
            behaviour,
            teamwork
        ];

        for (const score of scores) {
            if (!Number.isFinite(score) || score < 0 || score > 100) {
                showAlert(
                    "All skill scores must be between 0 and 100.",
                    "warning"
                );

                return false;
            }
        }

        return true;
    }

    // Save / Update Evaluation
    performanceForm.on("submit", async function (event) {
        event.preventDefault();
        hideAlert();

        if (!selectedEnrollment) {
            showAlert(
                "Please select a trainee first.",
                "warning"
            );
            return;
        }

        if (!validateForm()) {
            return;
        }

        const payload = {
            enrollment_id: selectedEnrollment.enrollment_id,
            communication_score: Number($("#communicationScore").val()),
            behaviour_score: Number($("#behaviourScore").val()),
            teamwork_score: Number($("#teamworkScore").val()),
            feedback: $("#feedback").val().trim() || null
        };

        try {
            saveEvaluationBtn.prop("disabled", true);
            let response;
            if (currentEvaluation) {
                // Update existing evaluation.
                response = await performanceApi.updateEvaluation(
                    currentEvaluation.id,
                    {
                        communication_score: payload.communication_score,
                        behaviour_score: payload.behaviour_score,
                        teamwork_score: payload.teamwork_score,
                        feedback: payload.feedback
                    }
                );

            } else {
                response = await performanceApi.evaluate(payload);
            }
            currentEvaluation = response;
            displayResult(response);
            evaluationSection.addClass("d-none");

            showAlert(
                currentEvaluation
                    ? "Performance evaluation saved successfully."
                    : "Performance evaluation saved successfully.",
                "success"
            );

            performanceForm[0].reset();
            updateSaveButton(true);

        } catch (error) {
            console.error("Saving evaluation error:", error);
            showAlert(getErrorMessage(error));

        } finally {
            saveEvaluationBtn.prop("disabled", false);
        }
    });


    $("#resetFormBtn").on("click", function () {
        performanceForm[0].reset();
    });

    $("#viewPerformanceBtn").on("click", async function () {

        const enrollmentId = Number(
            $("#employeeEnrollmentId").val()
        );

        hideAlert();
        hideEmptyMessage();

        resultSection.addClass("d-none");

        if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
            showAlert(
                "Please enter a valid enrollment ID.",
                "warning"
            );
            return;
        }

        try {
            showLoading();

            const result = await performanceApi.getByEnrollmentId(enrollmentId);
            currentEvaluation = result;
            displayResult(result);

        } catch (error) {
            console.error("Employee performance error:", error);
            if (error.status === 404) {
                showEmptyMessage();
            } else if (error.status === 403) {
                showAlert("You are not authorized to view this performance record." );
            } else {
                showAlert(getErrorMessage(error));
            }
        } finally {
            hideLoading();
        }
    });

    $("#logoutBtn").on("click", function () {
        void logout();
    });
    await initializePage();

});
