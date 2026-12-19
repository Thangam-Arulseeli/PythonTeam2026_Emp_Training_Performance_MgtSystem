
import AssessmentAPI from "../api/evaluation/assessment_api.js";

$(document).ready(function () {
    const assessmentList = $("#assessmentList");
    const loadingMessage = $("#loadingMessage");
    const emptyMessage = $("#emptyMessage");
    const errorMessage = $("#errorMessage");

    const submissionModalElement = document.getElementById("submissionModal");
    const submissionModal = new bootstrap.Modal(submissionModalElement);

    const submissionFile = $("#submissionFile");
    const submissionError = $("#submissionError");

    let selectedResultId = null;

    // Get status in lowercase
    function getStatus(status) {
        return String(status || "").toLowerCase();
    }

    // Format date and time
    function formatDateTime(dateValue) {
        if (!dateValue) {
            return "Not available";
        }
        const date = new Date(dateValue);
        if (Number.isNaN(date.getTime())) {
            return "Not available";
        }
        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    // Helper: Escape HTML
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[char];
        });
    }

    // Helper: Get status badge
    function getStatusBadge(status) {
        const normalizedStatus = getStatus(status);
        const badgeClasses = {
            pending: "bg-warning text-dark",
            submitted: "bg-primary",
            graded: "bg-success",
            cancelled: "bg-secondary"
        };

        const badgeClass =
            badgeClasses[normalizedStatus] || "bg-secondary";

        return `
            <span class="badge ${badgeClass}">
                ${escapeHTML(status)}
            </span>
        `;
    }

    // Load Employee Assessments
    async function loadAssessments() {
        loadingMessage.removeClass("d-none");
        emptyMessage.addClass("d-none");
        errorMessage.addClass("d-none");
        assessmentList.empty();

        try {
            const response = await AssessmentAPI.getMine();

            // Backend returns a list directly.
            const assessments = Array.isArray(response)
                ? response
                : response?.items || [];

            updateSummary(assessments);

            if (assessments.length === 0) {
                emptyMessage.removeClass("d-none");
                return;
            }
            displayAssessments(assessments);
        } catch (error) {
            console.error("Failed to load assessments:", error);

            errorMessage
                .text(
                    error.responseJSON?.detail ||
                    error.message ||
                    "Unable to load assessments. Please try again."
                )
                .removeClass("d-none");
        } finally {
            loadingMessage.addClass("d-none");
        }
    }

    // Update Assessment Summary
    function updateSummary(assessments) {
        const total = assessments.length;
        const pending = assessments.filter(item =>
            getStatus(item.status) === "pending"
        ).length;

        const submitted = assessments.filter(item =>
            getStatus(item.status) === "submitted"
        ).length;

        $("#totalAssessments").text(total);
        $("#pendingAssessments").text(pending);
        $("#submittedAssessments").text(submitted);
    }

    // Display Assessment Cards
    function displayAssessments(assessments) {
        assessmentList.empty();
        assessments.forEach(assessment => {
            const status = getStatus(assessment.status);
            const canSubmit = status === "pending";
            const buttonHTML = canSubmit
                ? `
                    <button
                        type="button"
                        class="btn btn-primary btn-sm submit-btn"
                        data-result-id="${Number(assessment.result_id)}"
                        data-title="${escapeHTML(assessment.title)}">
                        Submit Assessment
                    </button>
                `
                : "";

            const card = `
                <div class="col-md-6">
                    <div class="card h-100 border-0 shadow-sm">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-start mb-3">
                                <span class="badge bg-light text-primary">
                                    ${escapeHTML(assessment.assessment_type)}
                                </span>

                                ${getStatusBadge(assessment.status)}
                            </div>

                            <h5 class="card-title fw-bold">
                                ${escapeHTML(assessment.title)}
                            </h5>

                            <p class="text-muted small">
                                ${escapeHTML(
                                    assessment.description ||
                                    "No description provided."
                                )}
                            </p>

                            <hr>
                            <p class="mb-2">
                                <strong>Scheduled:</strong>
                                ${formatDateTime(assessment.scheduled_date_time)}
                            </p>

                            <p class="mb-2">
                                <strong>Total Marks:</strong>
                                ${escapeHTML(assessment.total_mark)}
                            </p>

                            <p class="mb-2">
                                <strong>Pass Marks:</strong>
                                ${escapeHTML(assessment.pass_mark)}
                            </p>

                            <p class="mb-2">
                                <strong>Batch ID:</strong>
                                ${escapeHTML(assessment.batch_id)}
                            </p>

                            ${
                                assessment.file_name
                                    ? `
                                        <p class="mb-2">
                                            <strong>Submitted File:</strong>
                                            ${escapeHTML(assessment.file_name)}
                                        </p>
                                    `
                                    : ""
                            }

                            ${
                                status === "graded"
                                    ? `
                                        <p class="mb-2">
                                            <strong>Marks Awarded:</strong>
                                            ${escapeHTML(assessment.mark ?? "-")} / ${escapeHTML(assessment.total_mark)}
                                        </p>

                                        <p class="mb-2">
                                            <strong>Grade:</strong>
                                            ${escapeHTML(assessment.grade || "-")}
                                        </p>

                                        <p class="mb-2">
                                            <strong>Trainer Feedback:</strong>
                                            ${escapeHTML(assessment.feedback || "No feedback provided.")}
                                        </p>
                                    `
                                    : ""
                            }


                            <div class="mt-3">
                                ${buttonHTML}
                            </div>

                        </div>
                    </div>
                </div>
            `;

            assessmentList.append(card);
        });
    }

    // Open Submission Modal
    assessmentList.on("click", ".submit-btn", function () {
        selectedResultId = Number($(this).data("result-id"));
        const assessmentTitle = $(this).data("title");
        $("#selectedAssessmentTitle").text(assessmentTitle);
        submissionFile.val("");
        submissionError.text("");
        submissionModal.show();
    });


    $("#submitAssessmentBtn").on("click", async function () {
        if (!selectedResultId) {
            submissionError.text("Invalid assessment selection.");
            return;
        }
        const file = submissionFile[0].files[0];
        if (!file) {
            submissionError.text("Please select a file to submit.");
            return;
        }
        const allowedExtensions = [
            "pdf", "doc", "docx", "jpg", "jpeg", "png"
        ];
        const extension = file.name.split(".").pop().toLowerCase();

        if (!allowedExtensions.includes(extension)) {
            submissionError.text(
                "Please upload a PDF, DOC, DOCX, JPG or PNG file."
            );
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            submissionError.text("File size must not exceed 10 MB.");
            return;
        }

        const submitButton = $("#submitAssessmentBtn");

        submitButton
            .prop("disabled", true)
            .text("Submitting...");

        submissionError.text("");

        try {
            await AssessmentAPI.submitResult(selectedResultId, file);
            submissionModal.hide();

            if (typeof Swal !== "undefined") {
                await Swal.fire({
                    icon: "success",
                    title: "Submitted Successfully!",
                    text: "Your assessment has been submitted.",
                    confirmButtonColor: "#173b70"
                });
            } else {
                alert("Assessment submitted successfully.");
            }
            await loadAssessments();

        } catch (error) {
            console.error("Assessment submission failed:", error);
            const message =
                error.responseJSON?.detail ||
                error.message ||
                "Unable to submit assessment. Please try again.";

            submissionError.text(message);
        } finally {

            submitButton
                .prop("disabled", false)
                .text("Submit Assessment");
        }
    });

    $("#refreshBtn").on("click", function () {
        loadAssessments();
    });


    loadAssessments();

});
