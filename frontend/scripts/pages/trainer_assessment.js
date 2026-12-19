
import { guardDashboard } from "../utils/auth_guard.js";
import trainerApi from "../api/trainer/trainer_api.js";
import batchApi from "../api/batch/batch_api.js";
import assessmentApi from "../api/evaluation/assessment_api.js";

let trainerId = null;
let batches = [];
let currentPage = 1;
let pageLimit = 5;
let totalPages = 1;
let currentAssessments = [];

const editModal = new bootstrap.Modal(document.getElementById("editAssessmentModal"));

$(document).ready(async function () {
    const isAuthorized = await guardDashboard("trainer");
    if (!isAuthorized) return;
    await initializePage();
});

async function initializePage() {
    try {
        const trainer = await trainerApi.getMe();
        trainerId = trainer.trainer_id;
        await loadBatches();
        await loadAssessments();
    } catch (error) {
        showError(error, "Unable to initialize the assessment page.");
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getErrorMessage(error) {
    const detail = error.responseJSON?.detail ||
        error.response?.data?.detail ||
        error.message;
    return typeof detail === "string" ? detail : JSON.stringify(detail || "Something went wrong.");
}

function formatDateTime(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Not available";
    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function toDateTimeLocal(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
}

function showError(error, defaultMessage) {
    console.error(error);
    Swal.fire("Error", getErrorMessage(error) || defaultMessage, "error");
}

async function loadBatches() {
    const response = await batchApi.getByTrainer(trainerId);
    batches = response.items || [];

    const availableBatches = batches.filter(batch =>
        batch.is_active && batch.status !== "Completed"
    );

    $("#batchId,#editBatchId").empty();
    $("#filterBatch").html('<option value="">All Batches</option>');

    $("#batchId,#editBatchId").append('<option value="">Select Batch</option>');

    availableBatches.forEach(batch => {
        const label = `${batch.batch_name} (ID: ${batch.id})`;
        $("#batchId,#editBatchId").append(
            $("<option>", { value: batch.id, text: label })
        );
    });

    batches.forEach(batch => {
        $("#filterBatch").append(
            $("<option>", {
                value: batch.id,
                text: `${batch.batch_name} (ID: ${batch.id})`
            })
        );
    });
}

function buildFilters() {
    const params = {
        page: currentPage,
        limit: pageLimit
    };

    const title = $("#filterTitle").val().trim();
    const batchId = $("#filterBatch").val();
    const assessmentType = $("#filterType").val();
    const totalMark = $("#filterTotalMark").val();
    const passMark = $("#filterPassMark").val();
    const scheduledDate = $("#filterDate").val();
    const isActive = $("#filterActive").val();

    if (title) params.title = title;
    if (batchId) params.batch_id = Number(batchId);
    if (assessmentType) params.assessment_type = assessmentType;
    if (totalMark !== "") params.total_mark = Number(totalMark);
    if (passMark !== "") params.pass_mark = Number(passMark);
    if (scheduledDate) params.scheduled_date = scheduledDate;
    if (isActive !== "") params.is_active = isActive === "true";

    return params;
}

async function loadAssessments() {
    const tableBody = $("#assessmentTableBody");

    tableBody.html(`
        <tr><td colspan="8" class="text-center py-4">Loading assessments...</td></tr>
    `);

    try {
        const response = await assessmentApi.getAll(buildFilters());

        currentAssessments = response.assessments || [];
        const total = Number(response.total || 0);

        currentPage = Number(response.page || currentPage);
        pageLimit = Number(response.limit || pageLimit);
        totalPages = Math.max(1, Math.ceil(total / pageLimit));

        $("#totalAssessments").text(total);
        $("#activeAssessments").text(
            currentAssessments.filter(item => item.is_active).length
        );

        $("#pageInfo").text(`Page ${currentPage} of ${totalPages} (${total} assessments)`);
        $("#previousPage").prop("disabled", currentPage <= 1);
        $("#nextPage").prop("disabled", currentPage >= totalPages);

        if (currentAssessments.length === 0) {
            tableBody.html(`
                <tr><td colspan="8" class="text-center text-secondary py-4">No assessments found for the selected filters.</td></tr>
            `);
            return;
        }

        tableBody.empty();

        currentAssessments.forEach(assessment => {
            const batch = batches.find(item => item.id === assessment.batch_id);
            const batchName = batch ? batch.batch_name : `Batch ${assessment.batch_id}`;
            const statusBadge = assessment.is_active
                ? '<span class="badge bg-success">Active</span>'
                : '<span class="badge bg-secondary">Inactive</span>';

            const row = $("<tr>");
            row.append($("<td>").text(assessment.title));
            row.append($("<td>").text(batchName));
            row.append($("<td>").text(assessment.assessment_type));
            row.append($("<td>").text(formatDateTime(assessment.scheduled_date_time)));
            row.append($("<td>").text(assessment.total_mark));
            row.append($("<td>").text(assessment.pass_mark));
            row.append($("<td>").html(statusBadge));

            const actions = $("<td>");
            const actionGroup = $('<div class="d-flex flex-wrap gap-1">');

            const editButton = $('<button type="button" class="btn btn-sm btn-outline-primary">')
                .html('<i class="bi bi-pencil"></i> Edit')
                .on("click", () => openEditModal(assessment));

            const assignButton = $('<button type="button" class="btn btn-sm btn-outline-success">')
                .html('<i class="bi bi-person-plus"></i> Assign')
                .prop("disabled", !assessment.is_active)
                .on("click", () => assignAssessment(assessment.id));

            const activationButton = $('<button type="button" class="btn btn-sm btn-outline-secondary">')
                .html(assessment.is_active
                    ? '<i class="bi bi-pause-circle"></i> Deactivate'
                    : '<i class="bi bi-play-circle"></i> Activate')
                .on("click", () => toggleActivation(assessment));

            actionGroup.append(editButton, assignButton, activationButton);
            actions.append(actionGroup);
            row.append(actions);
            tableBody.append(row);
        });
    } catch (error) {
        console.error("Assessment loading error:", error);
        tableBody.html(`
            <tr><td colspan="8" class="text-center text-danger py-4">${escapeHTML(getErrorMessage(error))}</td></tr>
        `);
    }
}

$("#assessmentForm").on("submit", async function (event) {
    event.preventDefault();

    const batchId = Number($("#batchId").val());
    const totalMark = Number($("#totalMark").val());
    const passMark = Number($("#passMark").val());
    const scheduledDateTime = $("#scheduledDateTime").val();

    if (!batchId) {
        Swal.fire(
            "Select Batch", 
            "Please select a training batch.", 
            "warning"
        );
        return;
    }

    if (totalMark < 10 || passMark < 0 || passMark > totalMark) {
        Swal.fire(
            "Invalid Marks", 
            "Total marks must be at least 10 and pass marks cannot exceed total marks.", 
            "warning"
        );
        return;
    }

    const selectedBatch = batches.find(batch => batch.id === batchId);
    if (!selectedBatch) {
        Swal.fire(
            "Invalid Batch", 
            "Please select a valid batch.", 
            "warning"
        );
        return;
    }

    const selectedDate = new Date(scheduledDateTime);
    const batchStart = new Date(`${selectedBatch.start_date}T00:00:00`);
    const batchEnd = new Date(`${selectedBatch.end_date}T23:59:59`);

    if (selectedDate < batchStart || selectedDate > batchEnd) {
        Swal.fire(
            "Invalid Schedule", 
            "Assessment date must be within the selected batch duration.", 
            "warning"
        );
        return;
    }

    const data = {
        batch_id: batchId,
        title: $("#title").val().trim(),
        description: $("#description").val().trim(),
        assessment_type: $("#assessmentType").val(),
        scheduled_date_time: scheduledDateTime,
        total_mark: totalMark,
        pass_mark: passMark
    };

    const button = $("#createAssessmentBtn");

    try {
        button.prop("disabled", true).text("Creating...");
        const response = await assessmentApi.create(data);

        await Swal.fire(
            "Created", 
            `${response.title} was created successfully.`, 
            "success"
        );

        $("#assessmentForm")[0].reset();
        currentPage = 1;
        await loadAssessments();
    } catch (error) {
        showError(error, "Unable to create assessment.");
    } finally {
        button.prop("disabled", false).html('<i class="bi bi-plus-lg me-1"></i>Create Assessment');
    }
});

function openEditModal(assessment) {
    $("#editAssessmentId").val(assessment.id);
    $("#editBatchId").val(assessment.batch_id);
    $("#editTitle").val(assessment.title);
    $("#editType").val(assessment.assessment_type);
    $("#editDateTime").val(toDateTimeLocal(assessment.scheduled_date_time));
    $("#editTotalMark").val(assessment.total_mark);
    $("#editPassMark").val(assessment.pass_mark);
    $("#editDescription").val(assessment.description || "");
    editModal.show();
}

$("#editAssessmentForm").on("submit", async function (event) {
    event.preventDefault();

    const assessmentId = Number($("#editAssessmentId").val());
    const totalMark = Number($("#editTotalMark").val());
    const passMark = Number($("#editPassMark").val());

    if (totalMark < 10 || passMark < 0 || passMark > totalMark) {
        Swal.fire(
            "Invalid Marks", 
            "Pass marks cannot exceed total marks.", 
            "warning"
        );
        return;
    }

    const data = {
        batch_id: Number($("#editBatchId").val()),
        title: $("#editTitle").val().trim(),
        description: $("#editDescription").val().trim(),
        assessment_type: $("#editType").val(),
        scheduled_date_time: $("#editDateTime").val(),
        total_mark: totalMark,
        pass_mark: passMark
    };

    const button = $("#updateAssessmentBtn");

    try {
        button.prop("disabled", true).text("Saving...");
        await assessmentApi.update(assessmentId, data);
        editModal.hide();
        await Swal.fire(
            "Updated", 
            "Assessment details updated successfully.", 
            "success"
        );
        await loadAssessments();
    } catch (error) {
        showError(error, "Unable to update assessment.");
    } finally {
        button.prop("disabled", false).text("Save Changes");
    }
});

async function toggleActivation(assessment) {
    const nextStatus = !assessment.is_active;

    const confirmation = await Swal.fire({
        icon: "question",
        title: nextStatus ? "Activate Assessment?" : "Deactivate Assessment?",
        text: nextStatus
            ? "This assessment will become active again."
            : "This assessment will be deactivated.",
        showCancelButton: true,
        confirmButtonText: nextStatus ? "Activate" : "Deactivate"
    });

    if (!confirmation.isConfirmed) return;

    try {
        await assessmentApi.updateActivation(assessment.id, {
            is_active: nextStatus
        });

        await Swal.fire(
            "Updated", 
            `Assessment ${nextStatus ? "activated" : "deactivated"} successfully.`, 
            "success"
        );
        await loadAssessments();
    } catch (error) {
        showError(error, "Unable to update assessment status.");
    }
}

async function assignAssessment(assessmentId) {
    const confirmation = await Swal.fire({
        icon: "question",
        title: "Assign Assessment?",
        text: "The assessment will be assigned to all active trainees in the selected batch. Existing assignments will be skipped.",
        showCancelButton: true,
        confirmButtonText: "Yes, Assign"
    });

    if (!confirmation.isConfirmed) return;

    try {
        const response = await assessmentApi.assign(assessmentId);

        await Swal.fire({
            icon: "success",
            title: "Assignment Completed",
            html: `
                <p>${escapeHTML(response.message)}</p>
                <p>Assigned: <strong>${response.assigned_count}</strong></p>
                <p>Skipped: <strong>${response.skipped_count}</strong></p>
            `
        });
    } catch (error) {
        showError(error, "Unable to assign assessment.");
    }
}

$("#applyFilters").on("click", function () {
    currentPage = 1;
    loadAssessments();
});

$("#filterTitle").on("keydown", function (event) {
    if (event.key === "Enter") {
        event.preventDefault();
        currentPage = 1;
        loadAssessments();
    }
});

$("#clearFilters").on("click", function () {
    $("#filterTitle,#filterTotalMark,#filterPassMark,#filterDate").val("");
    $("#filterBatch,#filterType,#filterActive").val("");
    currentPage = 1;
    loadAssessments();
});

$("#refreshAssessments").on("click", loadAssessments);

$("#pageSize").on("change", function () {
    pageLimit = Number($(this).val());
    currentPage = 1;
    loadAssessments();
});

$("#previousPage").on("click", function () {
    if (currentPage > 1) {
        currentPage--;
        loadAssessments();
    }
});

$("#nextPage").on("click", function () {
    if (currentPage < totalPages) {
        currentPage++;
        loadAssessments();
    }
});
