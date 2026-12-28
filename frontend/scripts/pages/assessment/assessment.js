import authApi from "../../api/auth/auth_api.js";
import assessmentApi from "../../api/evaluation/assessment_api.js";
import batchApi from "../../api/batch/batch_api.js";
import trainerApi from "../../api/trainer/trainer_api.js";
import { getDashboardPathForRole, logout } from "../../utils/auth_guard.js";
import { loadNavbarUserName } from "../../utils/profile.js";

let role = "";
let batches = [];
let trainerBatchIds = [];
let assessments = [];
let allAssessments = [];
let results = [];
let myAssessments = [];
let currentPage = 1;
let pageLimit = 5;
let totalRecords = 0;
let selectedAssessment = null;

const $id = (id) => document.getElementById(id);
const gradeModal = new bootstrap.Modal($id("gradeModal"));
const submitModal = new bootstrap.Modal($id("submitModal"));

const assessmentFields = [
    "batchId",
    "title",
    "assessmentType",
    "scheduledDateTime",
    "totalMark",
    "passMark",
    "description"
];

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function normalize(value) {
    return String(value ?? "").trim().toLowerCase();
}

function extractList(response) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.items)) return response.items;
    if (Array.isArray(response?.batches)) return response.batches;
    if (Array.isArray(response?.assessments)) return response.assessments;
    if (Array.isArray(response?.data)) return response.data;
    return [];
}

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function convertToLocalInput(value) {
    if (!value) return "";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";

    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
}

function getErrorMessage(error) {
    const detail = error?.responseJSON?.detail ??
        error?.response?.data?.detail ??
        error?.message;

    if (typeof detail === "string") return detail;

    return detail ? JSON.stringify(detail) : "Something went wrong.";
}

function showError(error, fallbackMessage) {
    console.error(error);
    Swal.fire({
        icon: "error",
        title: "Error",
        text: getErrorMessage(error) || fallbackMessage
    });
}

function getBatchName(batchId) {
    const batch = batches.find(item => Number(item.id) === Number(batchId));
    return batch?.batch_name || `Batch ${batchId}`;
}

// create live validation
function createValidationMessage(field) {
    let error = $id(`${field.id}Error`);
    if (!error) {
        error = document.createElement("div");
        error.id = `${field.id}Error`;
        error.className = "invalid-feedback";
        field.insertAdjacentElement("afterend", error);
    }
    return error;
}

function setFieldValidation(fieldId, message) {
    const field = $id(fieldId);
    const error = createValidationMessage(field);

    field.classList.remove("is-valid", "is-invalid");

    if (message) {
        field.classList.add("is-invalid");
        error.textContent = message;
        return false;
    }
    error.textContent = "";

    if (field.value.trim()) {
        field.classList.add("is-valid");
    }
    return true;
}

function validateAssessmentField(fieldId) {
    const field = $id(fieldId);
    const value = field.value.trim();

    const totalMark = Number($id("totalMark").value);
    const passMark = Number($id("passMark").value);
    let message = "";
    if (fieldId === "batchId") {
        if (!value) {
            message = "Please select a training batch.";
        }
    }

    if (fieldId === "title") {
        if (!value) {
            message = "Assessment title is required.";
        } else if (value.length < 5) {
            message = "Title must contain at least 5 characters.";
        } else if (value.length > 100) {
            message = "Title cannot exceed 100 characters.";
        }
    }

    if (fieldId === "assessmentType") {
        if (!value) {
            message = "Please select an assessment type.";
        }
    }

    if (fieldId === "scheduledDateTime") {
        if (!value) {
            message = "Please select the scheduled date and time.";
        }
    }

    if (fieldId === "totalMark") {
        if (!value) {
            message = "Total marks are required.";
        } else if (!Number.isFinite(totalMark) || totalMark < 10) {
            message = "Total marks must be at least 10.";
        } else if (totalMark > 999.99) {
            message = "Total marks cannot exceed 999.99.";
        } else if (passMark > totalMark) {
            message = "Total marks must be greater than or equal to pass marks.";
        }
    }

    if (fieldId === "passMark") {
        if (!value) {
            message = "Pass marks are required.";
        } else if (!Number.isFinite(passMark) || passMark < 0) {
            message = "Pass marks cannot be negative.";
        } else if (passMark > 999.99) {
            message = "Pass marks cannot exceed 999.99.";
        } else if (passMark > totalMark) {
            message = "Pass marks cannot exceed total marks.";
        }
    }

    if (fieldId === "description") {
        if (!value) {
            message = "Description is required.";
        } else if (value.length < 5) {
            message = "Description must contain at least 5 characters.";
        } else if (value.length > 300) {
            message = "Description cannot exceed 300 characters.";
        }
    }
    return setFieldValidation(fieldId, message);
}

function validateAssessmentForm() {
    let isValid = true;
    assessmentFields.forEach(fieldId => {
        if (!validateAssessmentField(fieldId)) {
            isValid = false;
        }
    });
    return isValid;
}

assessmentFields.forEach(fieldId => {
    const field = $id(fieldId);

    field.addEventListener("input", () => {
        validateAssessmentField(fieldId);

        if (fieldId === "totalMark") {
            validateAssessmentField("passMark");
        }

        if (fieldId === "passMark") {
            validateAssessmentField("totalMark");
        }
    });

    field.addEventListener("change", () => {
        validateAssessmentField(fieldId);
    });

    field.addEventListener("blur", () => {
        validateAssessmentField(fieldId);
    });
});


$(async function () {
    try {
        const accessToken = sessionStorage.getItem("access_token");
        if (!accessToken) {
            window.location.href = "../index.html";
            return;
        }
        const profile = await authApi.getProfile();
        await loadNavbarUserName({ profile });
        role = normalize(profile.role);

        if (!["admin", "trainer", "employee"].includes(role)) {
            await Swal.fire("Access denied", "Unsupported account role.", "error");
            window.location.href = "../index.html";
            return;
        }

        $id("dashboard-link").href = `./${getDashboardPathForRole(role)}`;
        $id("logoutBtn").addEventListener("click", logout);

        if (role === "employee") {
            await initializeEmployeePage();
        } else {
            await initializeStaffPage();
        }
    } catch (error) {
        showError(error, "Unable to load assessment page.");
    }
});

async function initializeStaffPage() {
    $id("pageHeading").textContent =
        role === "admin" ? "Assessment Administration" : "Assessment Management";

    $id("pageSubheading").textContent =
        role === "admin"
            ? "Create, manage and evaluate training assessments."
            : "Manage assessments and evaluate your trainees.";

    $id("createSection").classList.remove("d-none");
    $id("assessmentSection").classList.remove("d-none");
    $id("submissionSection").classList.remove("d-none");
    $id("employeeSection").classList.add("d-none");

    await loadBatches();
    await loadAllAssessments();
    await loadAssessments();
}

async function loadBatches() {
    try {
        let response;
        if (role === "trainer") {
            const trainer = await trainerApi.getMe();
            response = await batchApi.getByTrainer(trainer.trainer_id);
        } else {
            response = await batchApi.getAll({
                skip: 0,
                limit: 100,
                is_active: true
            });
        }

        const receivedBatches = extractList(response);

        batches = receivedBatches.filter(batch =>
            batch.is_active !== false &&
            normalize(batch.status) !== "completed"
        );

        if (role === "trainer") {
            trainerBatchIds = batches.map(batch => Number(batch.id));
        }

        populateBatchDropdowns();
    } catch (error) {
        showError(error, "Unable to load training batches.");
    }
}

function populateBatchDropdowns() {
    const createDropdown = $id("batchId");
    const filterDropdown = $id("filterBatch");
    createDropdown.innerHTML = '<option value="">Select batch</option>';
    filterDropdown.innerHTML = '<option value="">All batches</option>';

    batches.forEach(batch => {
        const batchName = `${batch.batch_name} (ID: ${batch.id})`;
        createDropdown.add(new Option(batchName, batch.id));
        filterDropdown.add(new Option(batchName, batch.id));
    });
}

// Assessment filter
function getAssessmentFilters() {
    const params = {
        page: currentPage,
        limit: pageLimit
    };

    const filters = {
        title: $id("filterTitle").value.trim(),
        batch_id: $id("filterBatch").value,
        assessment_type: $id("filterType").value,
        scheduled_date: $id("filterDate").value,
        total_mark: $id("filterTotal").value,
        is_active: $id("filterActive").value
    };

    Object.entries(filters).forEach(([key, value]) => {
        if (value === "") return;

        if (key === "batch_id" || key === "total_mark") {
            params[key] = Number(value);
        } else if (key === "is_active") {
            params[key] = value === "true";
        } else {
            params[key] = value;
        }
    });
    return params;
}

function filterTrainerAssessments(records) {
    const title = normalize($id("filterTitle").value);
    const batchId = $id("filterBatch").value;
    const assessmentType = normalize($id("filterType").value);
    const scheduledDate = $id("filterDate").value;
    const totalMark = $id("filterTotal").value;
    const activeStatus = $id("filterActive").value;

    return records.filter(assessment => {
        const matchesBatch = !batchId || Number(assessment.batch_id) === Number(batchId);

        const matchesTitle = !title || normalize(assessment.title).includes(title);

        const matchesType =
            !assessmentType ||
            normalize(assessment.assessment_type) === assessmentType;

        const assessmentDate = assessment.scheduled_date_time
            ? new Date(assessment.scheduled_date_time).toLocaleDateString("en-CA")
            : "";

        const matchesDate = !scheduledDate || assessmentDate === scheduledDate;

        const matchesTotal = !totalMark || Number(assessment.total_mark) === Number(totalMark);

        const matchesActive =
            activeStatus === "" ||
            Boolean(assessment.is_active) === (activeStatus === "true");

        return matchesBatch &&
            matchesTitle &&
            matchesType &&
            matchesDate &&
            matchesTotal &&
            matchesActive;
    });
}

// Load assessment
async function loadAssessments() {
    try {
        if (role === "trainer") {
            const filteredAssessments = filterTrainerAssessments(allAssessments);
            totalRecords = filteredAssessments.length;
            const startIndex = (currentPage - 1) * pageLimit;
            assessments = filteredAssessments.slice(startIndex, startIndex + pageLimit);
        } else {
            const response = await assessmentApi.getAll(getAssessmentFilters());
            assessments = response.assessments || [];
            totalRecords = Number(response.total || 0);
        }

        renderAssessmentTable();
        await loadSummaryCounts();

        $id("paginationInfo").textContent = `Page ${currentPage} | Showing ${assessments.length} of ${totalRecords}`;
        $id("prevPage").disabled = currentPage <= 1;
        $id("nextPage").disabled = currentPage * pageLimit >= totalRecords;
    } catch (error) {
        showError(error, "Unable to load assessments.");
        $id("assessmentTableBody").innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-danger">
                    ${escapeHTML(getErrorMessage(error))}
                </td>
            </tr>
        `;
    }
}

async function loadAllAssessments() {
    try {
        const response = await assessmentApi.getAll({
            page: 1,
            limit: 100
        });

        let records = response.assessments || [];

        if (role === "trainer") {
            records = records.filter(assessment =>
                trainerBatchIds.includes(Number(assessment.batch_id))
            );
        }

        allAssessments = records;
        populateAssessmentResultDropdown();
    } catch (error) {
        console.error("Unable to load all assessments:", error);
    }
}

async function loadSummaryCounts() {
    try {
        let allRecords;
        if (role === "trainer") {
            allRecords = allAssessments;
        } else {
            const response = await assessmentApi.getAll({
                page: 1,
                limit: 100
            });

            allRecords = response.assessments || [];
        }

        let pendingCount = 0;
        let submittedCount = 0;
        let gradedCount = 0;

        const resultResponses = await Promise.all(
            allRecords.map(assessment =>
                assessmentApi.getResultsByAssessmentId(assessment.id)
            )
        );
        resultResponses.forEach(response => {
            extractList(response).forEach(result => {
                const status = normalize(result.status);
                if (status === "pending") pendingCount++;
                if (status === "submitted") submittedCount++;
                if (status === "graded") gradedCount++;
            });
        });

        $id("countAssessments").textContent = allRecords.length;
        $id("countActive").textContent = pendingCount;
        $id("countSubmitted").textContent = submittedCount;
        $id("countCompleted").textContent = gradedCount;
    } catch (error) {
        console.error("Unable to load assessment summary:", error);
    }
}

// assessment table
function renderAssessmentTable() {
    const tableBody = $id("assessmentTableBody");
    tableBody.innerHTML = "";

    if (assessments.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-secondary py-4">
                    No assessments found.
                </td>
            </tr>
        `;
        return;
    }

    assessments.forEach(assessment => {
        const active = Boolean(assessment.is_active);

        const actionButtons = `
            <div class="action-buttons">
                <button class="btn btn-sm btn-outline-primary"
                    data-action="edit" data-id="${assessment.id}">
                    Edit
                </button>
                <button class="btn btn-sm btn-outline-success"
                    data-action="assign" data-id="${assessment.id}"
                    ${!active ? "disabled" : ""}>
                    Assign
                </button>
                <button class="btn btn-sm btn-outline-${active ? "warning" : "success"}"
                    data-action="toggle" data-id="${assessment.id}"
                    data-active="${active}">
                    ${active ? "Deactivate" : "Activate"}
                </button>
            </div>
        `;

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <strong>${escapeHTML(assessment.title)}</strong>
                <div class="muted-small">
                    ${escapeHTML(assessment.description || "")}
                </div>
            </td>
            <td>${escapeHTML(getBatchName(assessment.batch_id))}</td>
            <td class="text-capitalize">
                ${escapeHTML(assessment.assessment_type)}
            </td>
            <td>${escapeHTML(formatDate(assessment.scheduled_date_time))}</td>
            <td>
                ${escapeHTML(assessment.pass_mark)} /
                ${escapeHTML(assessment.total_mark)}
            </td>
            <td>
                <span class="badge ${active ? "bg-success" : "bg-secondary"}">
                    ${active ? "Active" : "Inactive"}
                </span>
            </td>
            <td>${actionButtons}</td>
        `;

        tableBody.appendChild(row);
    });
}

function populateAssessmentResultDropdown() {
    const dropdown = $id("resultAssessmentSelect");
    const previousValue = dropdown.value;

    dropdown.innerHTML = '<option value="">Select assessment</option>';

    allAssessments.forEach(assessment => {
        const label = `${assessment.title} - ${getBatchName(assessment.batch_id)}`;
        dropdown.add(new Option(label, assessment.id));
    });

    if ([...dropdown.options].some(option => option.value === previousValue)) {
        dropdown.value = previousValue;
    }
}

// create / update assessment
$id("assessmentForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!validateAssessmentForm()) {
        const firstInvalidField = $id("assessmentForm").querySelector(".is-invalid");
        firstInvalidField?.focus();
        return;
    }

    const totalMark = Number($id("totalMark").value);
    const passMark = Number($id("passMark").value);
    const scheduledValue = $id("scheduledDateTime").value;

    const payload = {
        batch_id: Number($id("batchId").value),
        title: $id("title").value.trim(),
        description: $id("description").value.trim(),
        assessment_type: $id("assessmentType").value,
        scheduled_date_time: scheduledValue + ":00",
        total_mark: totalMark,
        pass_mark: passMark
    };
    const editingId = $id("editingId").value;

    try {
        $id("saveAssessmentBtn").disabled = true;
        if (editingId) {
            delete payload.batch_id;
            await assessmentApi.update(Number(editingId), payload);
        } else {
            await assessmentApi.create(payload);
        }

        resetAssessmentForm();
        currentPage = 1;
        await loadAllAssessments();
        await loadAssessments();

        Swal.fire(
            "Success",
            editingId
                ? "Assessment updated successfully."
                : "Assessment created successfully.",
            "success"
        );
    } catch (error) {
        showError(error, "Unable to save assessment.");
    } finally {
        $id("saveAssessmentBtn").disabled = false;
    }
});

function resetAssessmentForm() {
    $id("assessmentForm").reset();
    $id("editingId").value = "";
    $id("saveAssessmentBtn").innerHTML =
        '<i class="bi bi-check2-circle me-1"></i>Create assessment';

    $id("batchId").disabled = false;

    assessmentFields.forEach(fieldId => {
        const field = $id(fieldId);

        field.classList.remove("is-valid", "is-invalid");

        const error = $id(`${fieldId}Error`);

        if (error) {
            error.textContent = "";
        }
    });
}

$id("resetFormBtn").addEventListener("click", resetAssessmentForm);


// edit / assign / activate / deactivate
$id("assessmentTableBody").addEventListener("click", async function (event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const assessmentId = Number(button.dataset.id);
    const assessment = assessments.find(
        item => Number(item.id) === assessmentId
    );

    if (!assessment) return;

    try {
        const action = button.dataset.action;
        if (action === "edit") {
            $id("editingId").value = assessment.id;
            $id("batchId").value = assessment.batch_id;
            $id("batchId").disabled = true;
            $id("title").value = assessment.title;
            $id("assessmentType").value = assessment.assessment_type;
            $id("scheduledDateTime").value = convertToLocalInput(assessment.scheduled_date_time);
            $id("totalMark").value = assessment.total_mark;
            $id("passMark").value = assessment.pass_mark;
            $id("description").value = assessment.description || "";
            $id("saveAssessmentBtn").innerHTML = '<i class="bi bi-check2-circle me-1"></i>Update assessment';

            assessmentFields.forEach(fieldId => {
                validateAssessmentField(fieldId);
            });

            $id("createSection").scrollIntoView({
                behavior: "smooth"
            });
        } else if (action === "assign") {
            const confirmation = await Swal.fire({
                title: "Assign assessment?",
                text: "This will assign the assessment to active trainees in the batch.",
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "Assign",
                cancelButtonText: "Cancel"
            });

            if (confirmation.isConfirmed) {
                const response = await assessmentApi.assign(assessmentId);

                await Swal.fire({
                    icon: "success",
                    title: "Assignment completed",
                    text: response.message ||
                        `Assigned: ${response.assigned_count}, Skipped: ${response.skipped_count}`
                });
            }
        } else if (action === "toggle") {
            const newStatus = button.dataset.active !== "true";

            const confirmation = await Swal.fire({
                title: newStatus
                    ? "Activate assessment?"
                    : "Deactivate assessment?",
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "Confirm"
            });

            if (confirmation.isConfirmed) {
                await assessmentApi.updateActivation(
                    assessmentId,
                    { is_active: newStatus }
                );

                await Swal.fire(
                    "Updated",
                    newStatus
                        ? "Assessment activated."
                        : "Assessment deactivated.",
                    "success"
                );
            }
        }

        await loadAllAssessments();
        await loadAssessments();
    } catch (error) {
        showError(error, "Unable to complete this action.");
    }
});

// Filter and pagination
$id("applyFilters").addEventListener("click", function () {
    currentPage = 1;
    loadAssessments();
});

$id("clearFilters").addEventListener("click", function () {
    $id("filterTitle").value = "";
    $id("filterBatch").value = "";
    $id("filterType").value = "";
    $id("filterDate").value = "";
    $id("filterTotal").value = "";
    $id("filterActive").value = "";

    currentPage = 1;
    loadAssessments();
});

$id("prevPage").addEventListener("click", function () {
    if (currentPage > 1) {
        currentPage--;
        loadAssessments();
    }
});

$id("nextPage").addEventListener("click", function () {
    if (currentPage * pageLimit < totalRecords) {
        currentPage++;
        loadAssessments();
    }
});

// Assessment results
async function loadAssessmentResults() {
    const assessmentId = Number($id("resultAssessmentSelect").value);

    if (!assessmentId) {
        $id("resultsTableBody").innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-secondary">
                    Select an assessment to view submissions.
                </td>
            </tr>
        `;

        results = [];
        selectedAssessment = null;
        return;
    }

    selectedAssessment = allAssessments.find(
        item => Number(item.id) === assessmentId
    );

    if (!selectedAssessment) {
        results = [];
        $id("resultsTableBody").innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-secondary">
                    Assessment not found.
                </td>
            </tr>
        `;
        return;
    }

    try {
        const response = await assessmentApi.getResultsByAssessmentId(assessmentId);
        results = extractList(response);
        renderAssessmentResults();

    } catch (error) {
        showError(error, "Unable to load assessment submissions.");
    }
}

function renderAssessmentResults() {
    const searchText = $id("employeeSearch").value.trim().toLowerCase();
    const selectedStatus = normalize($id("resultStatusFilter").value);

    const filteredResults = results.filter(result => {
        const employeeName = normalize(result.employee_name);
        const employeeEmail = normalize(result.employee_email);
        const resultStatus = normalize(result.status);
        const matchesSearch = !searchText || employeeName.includes(searchText) || employeeEmail.includes(searchText);
        const matchesStatus = !selectedStatus || resultStatus === selectedStatus;
        return matchesSearch && matchesStatus;
    });

    const tableBody = $id("resultsTableBody");
    tableBody.innerHTML = "";

    if (filteredResults.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-secondary">
                    No matching submissions found.
                </td>
            </tr>
        `;
        return;
    }

    filteredResults.forEach(result => {
        const resultStatus = normalize(result.status);
        let actionButton = "—";

        if (resultStatus === "submitted") {
            actionButton = `
                <button class="btn btn-sm btn-primary"
                    data-result-action="grade"
                    data-id="${result.result_id}">
                    Grade
                </button>
            `;
        }

        if (resultStatus === "pending") {
            actionButton = `
                <button class="btn btn-sm btn-outline-danger"
                    data-result-action="cancel"
                    data-id="${result.result_id}">
                    Cancel attempt
                </button>
            `;
        }

        let badgeClass = "bg-secondary";

        if (resultStatus === "submitted") badgeClass = "bg-primary";
        if (resultStatus === "graded") badgeClass = "bg-success";
        if (resultStatus === "pending") badgeClass = "bg-warning text-dark";

        const fileActions = result.file_name
            ? `
                <div class="d-flex flex-column gap-2">
                    <span class="small">${escapeHTML(result.file_name)}</span>
                    <div class="d-flex gap-1">
                        <button class="btn btn-sm btn-outline-primary"
                            data-file-action="view"
                            data-id="${result.result_id}">
                            <i class="bi bi-eye"></i> View
                        </button>
                        <button class="btn btn-sm btn-outline-success"
                            data-file-action="download"
                            data-id="${result.result_id}">
                            <i class="bi bi-download"></i> Download
                        </button>
                    </div>
                </div>
            `
            : "Not submitted";

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${escapeHTML(result.employee_name)}</td>
            <td>${escapeHTML(result.employee_email)}</td>
            <td>
                <span class="badge ${badgeClass}">
                    ${escapeHTML(result.status)}
                </span>
            </td>
            <td>${fileActions}</td>
            <td>${escapeHTML(result.mark ?? "—")}</td>
            <td>${escapeHTML(result.grade || "—")}</td>
            <td>${actionButton}</td>
        `;

        tableBody.appendChild(row);
    });
}

$id("resultAssessmentSelect").addEventListener(
    "change",
    loadAssessmentResults
);

$id("employeeSearch").addEventListener(
    "input",
    renderAssessmentResults
);

$id("resultStatusFilter").addEventListener(
    "change",
    renderAssessmentResults
);

// grade / cancel submission
$id("resultsTableBody").addEventListener("click", async function (event) {
    const fileButton = event.target.closest("button[data-file-action]");

    if (fileButton) {
        const resultId = Number(fileButton.dataset.id);
        const result = results.find(item => Number(item.result_id) === resultId);

        if (!result || !result.file_name) return;

        try {
            fileButton.disabled = true;

            if (fileButton.dataset.fileAction === "view") {
                await assessmentApi.viewResultFile(resultId);
            } else if (fileButton.dataset.fileAction === "download") {
                await assessmentApi.downloadResultFile(resultId, result.file_name);
            }
        } catch (error) {
            showError(error, "Unable to access the submitted document.");
        } finally {
            fileButton.disabled = false;
        }

        return;
    }

    const button = event.target.closest("button[data-result-action]");

    if (!button) return;

    const resultId = Number(button.dataset.id);
    const result = results.find(item => Number(item.result_id) === resultId);

    if (!result) return;

    if (button.dataset.resultAction === "grade") {
        if (!selectedAssessment || normalize(result.status) !== "submitted") return;

        $id("gradeResultId").value = result.result_id;
        $id("gradeEmployeeName").textContent = `Employee: ${result.employee_name}`;
        $id("gradeMark").value = result.mark ?? "";
        $id("gradeMark").max = selectedAssessment.total_mark;
        $id("gradeValue").value = result.grade || "";
        $id("gradeFeedback").value = result.feedback || "";
        $id("gradeMaximum").textContent = `Maximum marks: ${selectedAssessment.total_mark}`;

        gradeModal.show();
        return;
    }

    if (button.dataset.resultAction === "cancel") {
        if (normalize(result.status) !== "pending") return;

        const confirmation = await Swal.fire({
            title: "Cancel this attempt?",
            input: "text",
            inputLabel: "Reason (optional)",
            inputPlaceholder: "Enter cancellation reason",
            showCancelButton: true,
            confirmButtonText: "Cancel attempt"
        });

        if (!confirmation.isConfirmed) return;

        try {
            await assessmentApi.cancelResult(
                result.result_id,
                { reason: confirmation.value || null }
            );

            await loadAssessmentResults();
            await loadSummaryCounts();

            Swal.fire(
                "Cancelled",
                "Assessment attempt cancelled.",
                "success"
            );
        } catch (error) {
            showError(error, "Unable to cancel assessment attempt.");
        }
    }
});

// Save grade
$id("gradeForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!selectedAssessment) return;

    const mark = Number($id("gradeMark").value);
    const maximumMark = Number(selectedAssessment.total_mark);

    if (mark < 0 || mark > maximumMark) {
        Swal.fire(
            "Invalid marks",
            `Enter a mark between 0 and ${maximumMark}.`,
            "warning"
        );
        return;
    }

    const payload = {
        mark,
        grade: $id("gradeValue").value.trim() || null,
        feedback: $id("gradeFeedback").value.trim() || null
    };

    try {
        await assessmentApi.gradeResult(
            Number($id("gradeResultId").value),
            payload
        );

        gradeModal.hide();

        await loadAssessmentResults();
        await loadSummaryCounts();

        Swal.fire(
            "Success",
            "Assessment graded successfully.",
            "success"
        );
    } catch (error) {
        showError(error, "Unable to save assessment grade.");
    }
});


// employee assessment page
async function initializeEmployeePage() {
    $id("pageHeading").textContent = "My Assessments";
    $id("pageSubheading").textContent = "View your assigned assessments, submit work and check feedback.";
    $id("createSection").classList.add("d-none");
    $id("assessmentSection").classList.add("d-none");
    $id("submissionSection").classList.add("d-none");
    $id("summaryCards").classList.add("d-none");
    $id("employeeSection").classList.remove("d-none");

    await loadMyAssessments();
}

async function loadMyAssessments() {
    try {
        const response = await assessmentApi.getMine();
        myAssessments = extractList(response);
        $id("countAssessments").textContent = myAssessments.length;
        renderMyAssessments();
    } catch (error) {
        showError(error, "Unable to load your assigned assessments.");
    }
}

function renderMyAssessments() {
    const searchText = $id("mySearch").value.trim().toLowerCase();
    const selectedStatus = normalize($id("myStatusFilter").value);

    const filteredAssessments = myAssessments.filter(assessment => {
        const title = normalize(assessment.title);
        const batch = normalize(assessment.batch_id);
        const assessmentStatus = normalize(assessment.status);

        const matchesSearch = !searchText || title.includes(searchText) || batch.includes(searchText);

        const matchesStatus = !selectedStatus || assessmentStatus === selectedStatus;

        return matchesSearch && matchesStatus;
    });

    const list = $id("myAssessmentList");

    list.innerHTML = "";

    if (filteredAssessments.length === 0) {
        list.innerHTML = `
            <div class="col-12 text-center text-secondary py-4">
                No assigned assessments found.
            </div>
        `;
        return;
    }

    filteredAssessments.forEach(assessment => {
        const assessmentStatus = normalize(assessment.status);
        const canSubmit = assessmentStatus === "pending";

        let badgeClass = "bg-secondary";

        if (assessmentStatus === "graded") badgeClass = "bg-success";
        if (assessmentStatus === "submitted") badgeClass = "bg-primary";
        if (assessmentStatus === "pending") {
            badgeClass = "bg-warning text-dark";
        }

        const column = document.createElement("div");
        column.className = "col-lg-6";
        column.innerHTML = `
            <div class="card assessment-card">
                <div class="card-body">
                    <div class="d-flex justify-content-between gap-2">
                        <h5 class="fw-bold">
                            ${escapeHTML(assessment.title)}
                        </h5>
                        <span class="badge ${badgeClass} status-pill">
                            ${escapeHTML(assessment.status)}
                        </span>
                    </div>
                    <p class="text-secondary mb-2">
                        ${escapeHTML(assessment.description || "No description")}
                    </p>
                    <div class="muted-small mb-1">
                        ${escapeHTML(assessment.assessment_type)} ·
                        Batch ${escapeHTML(assessment.batch_id)}
                    </div>
                    <div class="muted-small">
                        Scheduled: ${escapeHTML(formatDate(assessment.scheduled_date_time))}
                    </div>
                    <div class="muted-small">
                        Marks: ${escapeHTML(assessment.mark ?? "—")} /
                        ${escapeHTML(assessment.total_mark)} ·
                        Pass mark: ${escapeHTML(assessment.pass_mark)}
                    </div>
                    ${
                        assessment.feedback
                            ? `<div class="alert alert-light mt-3 mb-2">
                                <strong>Feedback:</strong>
                                ${escapeHTML(assessment.feedback)}
                            </div>`
                            : ""
                    }
                    ${
                        assessment.file_name
                            ? `<div class="muted-small mt-2">
                                Submitted file: ${escapeHTML(assessment.file_name)}
                            </div>`
                            : ""
                    }
                    <div class="mt-3">
                        ${
                            canSubmit
                                ? `<button class="btn btn-primary btn-sm"
                                    data-submit-id="${assessment.result_id}"
                                    data-title="${escapeHTML(assessment.title)}">
                                    Submit work
                                </button>`
                                : ""
                        }
                    </div>
                </div>
            </div>
        `;

        list.appendChild(column);
    });
}

$id("mySearch").addEventListener("input", renderMyAssessments);
$id("myStatusFilter").addEventListener("change",renderMyAssessments);


// employee submission modal
$id("myAssessmentList").addEventListener("click", function (event) {
    const button = event.target.closest("button[data-submit-id]");
    if (!button) return;
    $id("submitResultId").value = button.dataset.submitId;
    $id("submitTitle").textContent = button.dataset.title;
    $id("submissionFile").value = "";

    submitModal.show();
});

// submit assessment files
$id("submitForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    const file = $id("submissionFile").files[0];
    if (!file) {
        Swal.fire(
            "Select a file",
            "Choose your assessment file first.",
            "warning"
        );
        return;
    }

    const allowedExtensions = [
        "pdf",
        "doc",
        "docx",
        "jpg",
        "jpeg",
        "png"
    ];

    const extension = file.name.split(".").pop().toLowerCase();

    if (!allowedExtensions.includes(extension)) {
        Swal.fire(
            "Invalid file",
            "Upload PDF, DOC, DOCX, JPG or PNG.",
            "warning"
        );
        return;
    }

    try {
        await assessmentApi.submitResult(Number($id("submitResultId").value),file);
        submitModal.hide();
        await loadMyAssessments();
        Swal.fire(
            "Submitted",
            "Your assessment has been submitted successfully.",
            "success"
        );
    } catch (error) {
        showError(error, "Unable to submit assessment.");
    }
});

