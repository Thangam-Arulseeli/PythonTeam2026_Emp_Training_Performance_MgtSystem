
import { guardDashboard } from "../utils/auth_guard.js";
import AssessmentAPI from "../api/evaluation/assessment_api.js";

let assessments = [];
let results = [];
let selectedAssessment = null;

const gradeModal = new bootstrap.Modal(document.getElementById("gradeModal"));

$(document).ready(async function () {
    const isAuthorized = await guardDashboard("trainer");
    if (!isAuthorized) return;
    await loadAssessments();
});

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getStatus(status) {
    return String(status || "").toLowerCase();
}

function getErrorMessage(error) {
    const detail = error.responseJSON?.detail ||
        error.response?.data?.detail ||
        error.message;
    return typeof detail === "string" ? detail : JSON.stringify(detail || "Something went wrong.");
}

function showError(error, defaultMessage) {
    console.error(error);
    Swal.fire("Error", getErrorMessage(error) || defaultMessage, "error");
}

async function loadAssessments() {
    const select = $("#assessmentSelect");
    select.html('<option value="">Loading assessments...</option>');

    try {
        const response = await AssessmentAPI.getAll({
            page: 1,
            limit: 100
        });

        assessments = response.assessments || [];

        select.empty().append('<option value="">Select Assessment</option>');

        assessments.forEach(assessment => {
            select.append(
                $("<option>", {
                    value: assessment.id,
                    text: `${assessment.title} - Batch ${assessment.batch_id}`
                })
            );
        });

        if (assessments.length === 0) {
            select.html('<option value="">No assessments found</option>');
        }
    } catch (error) {
        select.html('<option value="">Unable to load assessments</option>');
        showError(error, "Unable to load assessments.");
    }
}

async function loadResults() {
    const assessmentId = Number($("#assessmentSelect").val());

    if (!assessmentId) {
        Swal.fire(
            "Select Assessment", 
            "Please select an assessment first.", 
            "warning"
        );
        return;
    }

    selectedAssessment = assessments.find(item => item.id === assessmentId);

    if (!selectedAssessment) {
        Swal.fire(
            "Not Found", 
            "The selected assessment could not be found.", 
            "error"
        );
        return;
    }

    $("#resultsTableBody").html(`
        <tr><td colspan="7" class="text-center py-4">Loading submissions...</td></tr>
    `);

    try {
        const response = await AssessmentAPI.getResultsByAssessmentId(assessmentId);
        results = Array.isArray(response) ? response : [];
        updateSummary();
        renderResults();
    } catch (error) {
        results = [];
        updateSummary();
        $("#resultsTableBody").html(`
            <tr><td colspan="7" class="text-center text-danger py-4">${escapeHTML(getErrorMessage(error))}</td></tr>
        `);
    }
}

function updateSummary() {
    $("#assignedCount").text(results.length);
    $("#pendingCount").text(results.filter(item => getStatus(item.status) === "pending").length);
    $("#submittedCount").text(results.filter(item => getStatus(item.status) === "submitted").length);
    $("#gradedCount").text(results.filter(item => getStatus(item.status) === "graded").length);
}

function statusBadge(status) {
    const classes = {
        pending: "bg-warning text-dark",
        submitted: "bg-primary",
        graded: "bg-success",
        cancelled: "bg-secondary"
    };

    const normalized = getStatus(status);
    return `<span class="badge ${classes[normalized] || "bg-secondary"}">${escapeHTML(status || "Unknown")}</span>`;
}

function renderResults() {
    const search = $("#employeeSearch").val().trim().toLowerCase();
    const statusFilter = getStatus($("#statusFilter").val());

    const filtered = results.filter(item => {
        const name = String(item.employee_name || "").toLowerCase();
        const email = String(item.employee_email || "").toLowerCase();
        const matchesSearch = !search || name.includes(search) || email.includes(search);
        const matchesStatus = !statusFilter || getStatus(item.status) === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const tbody = $("#resultsTableBody");
    tbody.empty();

    if (filtered.length === 0) {
        tbody.html(`
            <tr><td colspan="7" class="text-center text-secondary py-4">No employee records match your search or status filter.</td></tr>
        `);
        return;
    }

    filtered.forEach(item => {
        const status = getStatus(item.status);
        let action = '<span class="text-secondary">No action</span>';

        if (status === "submitted") {
            action = `
                <button type="button" class="btn btn-sm btn-primary grade-btn" data-result-id="${Number(item.result_id)}">
                    <i class="bi bi-pencil-square me-1"></i>Grade
                </button>
            `;
        } else if (status === "pending") {
            action = `
                <button type="button" class="btn btn-sm btn-outline-danger cancel-btn" data-result-id="${Number(item.result_id)}">
                    <i class="bi bi-x-circle me-1"></i>Cancel Attempt
                </button>
            `;
        } else if (status === "graded") {
            action = '<span class="text-success fw-semibold">Evaluated</span>';
        }

        const row = $("<tr>");
        row.append($("<td>").text(item.employee_name || "-"));
        row.append($("<td>").text(item.employee_email || "-"));
        row.append($("<td>").html(statusBadge(item.status)));
        row.append($("<td>").text(item.file_name || "Not submitted"));
        row.append($("<td>").text(item.mark ?? "-"));
        row.append($("<td>").text(item.grade || "-"));
        row.append($("<td>").html(action));
        tbody.append(row);
    });
}

$(document).on("click", ".grade-btn", function () {
    const resultId = Number($(this).data("result-id"));
    const result = results.find(item => Number(item.result_id) === resultId);

    if (!result || getStatus(result.status) !== "submitted") {
        Swal.fire(
            "Cannot Grade", 
            "Only submitted assessments can be graded.", 
            "warning"
        );
        return;
    }

    const totalMark = Number(selectedAssessment?.total_mark);

    if (!Number.isFinite(totalMark) || totalMark <= 0) {
        Swal.fire(
            "Invalid Assessment", 
            "The total marks could not be identified.", 
            "error"
        );
        return;
    }

    $("#selectedResultId").val(resultId);
    $("#gradeEmployeeName").text(`Employee: ${result.employee_name}`);
    $("#mark").val("").attr("max", totalMark);
    $("#grade").val("");
    $("#feedback").val("");
    $("#totalMarkInfo").text(`Maximum marks: ${totalMark}`);
    gradeModal.show();
});

$("#gradeForm").on("submit", async function (event) {
    event.preventDefault();

    const resultId = Number($("#selectedResultId").val());
    const mark = Number($("#mark").val());
    const totalMark = Number(selectedAssessment?.total_mark);

    if (!Number.isFinite(mark) || mark < 0 || mark > totalMark) {
        Swal.fire(
            "Invalid Marks", 
            `Enter a mark between 0 and ${totalMark}.`,
            "warning"
        );
        return;
    }

    const result = results.find(item => Number(item.result_id) === resultId);

    if (!result || getStatus(result.status) !== "submitted") {
        Swal.fire(
            "Cannot Grade", 
            "This assessment is no longer in submitted status. Refresh the results.", 
            "warning"
        );
        return;
    }

    const payload = {
        mark,
        grade: $("#grade").val().trim() || null,
        feedback: $("#feedback").val().trim() || null
    };

    const button = $("#saveGradeBtn");

    try {
        button.prop("disabled", true).text("Saving...");
        await AssessmentAPI.gradeResult(resultId, payload);
        gradeModal.hide();

        await Swal.fire(
            "Evaluation Saved",
            "Marks and feedback have been saved successfully.",
            "success"
        );

        await loadResults();
    } catch (error) {
        showError(error, "Unable to save evaluation.");
    } finally {
        button.prop("disabled", false).text("Save Evaluation");
    }
});

$(document).on("click", ".cancel-btn", async function () {
    const resultId = Number($(this).data("result-id"));
    const result = results.find(item => Number(item.result_id) === resultId);

    if (!result || getStatus(result.status) !== "pending") {
        Swal.fire(
            "Cannot Cancel", 
            "Only pending assessment attempts can be cancelled.", 
            "warning"
        );
        return;
    }

    const confirmation = await Swal.fire({
        title: "Cancel Assessment Attempt?",
        text: `Cancel the pending attempt for ${result.employee_name}?`,
        input: "text",
        inputLabel: "Cancellation reason (optional)",
        inputPlaceholder: "Enter reason",
        showCancelButton: true,
        confirmButtonText: "Cancel Attempt",
        confirmButtonColor: "#dc3545"
    });

    if (!confirmation.isConfirmed) return;

    try {
        await AssessmentAPI.cancelResult(resultId, {
            reason: confirmation.value?.trim() || null
        });

        await Swal.fire(
            "Cancelled", 
            "The pending assessment attempt was cancelled.", 
            "success"
        );
        await loadResults();
    } catch (error) {
        showError(error, "Unable to cancel assessment attempt.");
    }
});

$("#loadResultsBtn").on("click", loadResults);
$("#refreshResultsBtn").on("click", loadResults);
$("#employeeSearch").on("input", renderResults);
$("#statusFilter").on("change", renderResults);
