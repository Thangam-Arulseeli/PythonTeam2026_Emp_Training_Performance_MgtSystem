import enrollmentApi from "../../api/enrollment/enrollment_api.js";
import batchApi from "../../api/trainer/batch_local_api.js";
import courseApi from "../../api/trainer/course_local_api.js";
import { showApiError } from "../../utils/error_handler.js";
import {
  escapeHtml,
  formatDate,
  renderActiveBadge,
  renderBatchStatusBadge,
} from "../../utils/trainer/formatters.js";
import { cacheCourse, setTrainerBatches, trainerState } from "./state.js";

const $batchesLoading = $("#batchesLoading");
const $batchesEmpty = $("#batchesEmpty");
const $batchesEmptyText = $("#batchesEmptyText");
const $batchesTableWrap = $("#batchesTableWrap");
const $batchesTableBody = $("#batchesTableBody");
const $batchSearchInput = $("#batchSearchInput");
const $batchStatusFilter = $("#batchStatusFilter");

const $statMyBatches = $("#statMyBatches");
const $statActiveBatches = $("#statActiveBatches");
const $statTotalTrainees = $("#statTotalTrainees");

const batchDetailModalEl = document.getElementById("batchDetailModal");
const batchDetailModal = batchDetailModalEl
  ? bootstrap.Modal.getOrCreateInstance(batchDetailModalEl)
  : null;
const $batchDetailLoading = $("#batchDetailLoading");
const $batchDetailContent = $("#batchDetailContent");
const $viewBatchTraineesBtn = $("#viewBatchTraineesBtn");

let onViewTraineesCallback = null;
let onBatchesLoadedCallback = null;

// Toggle between loading, empty, and table states in My Batches.
function setBatchesViewState({ loading = false, empty = false, emptyMessage = "" }) {
  $batchesLoading.toggleClass("d-none", !loading);
  $batchesEmpty.toggleClass("d-none", !empty);
  $batchesTableWrap.toggleClass("d-none", loading || empty);
  if (emptyMessage) {
    $batchesEmptyText.text(emptyMessage);
  }
}

// Get the course name for a batch from the local cache.
function getCourseName(courseId) {
  return trainerState.coursesById[courseId]?.course_name || `Course #${courseId}`;
}

// Render the filtered list of batches into the My Batches table.
export function renderBatchesTable() {
  const allBatches = trainerState.batches;
  if (!allBatches.length) {
    setBatchesViewState({ empty: true, emptyMessage: "No batches assigned yet." });
    return;
  }

  const searchTerm = ($batchSearchInput.val() || "").trim().toLowerCase();
  const statusFilter = $batchStatusFilter.val() || "all";

  const filtered = allBatches.filter((batch) => {
    const courseName = getCourseName(batch.course_id).toLowerCase();
    const batchName = (batch.batch_name || "").toLowerCase();
    const matchesSearch =
      !searchTerm || batchName.includes(searchTerm) || courseName.includes(searchTerm);
    const matchesStatus = statusFilter === "all" || batch.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (!filtered.length) {
    setBatchesViewState({
      empty: true,
      emptyMessage: "No batches match your search or filter.",
    });
    return;
  }

  const rowsHtml = filtered
    .map((batch) => {
      const courseName = getCourseName(batch.course_id);
      return `
        <tr class="batch-row" data-batch-id="${batch.id}">
          <td class="fw-semibold">${escapeHtml(batch.batch_name)}</td>
          <td>${escapeHtml(courseName)}</td>
          <td>${escapeHtml(formatDate(batch.start_date))} - ${escapeHtml(formatDate(batch.end_date))}</td>
          <td>${renderBatchStatusBadge(batch.status)}</td>
          <td>${renderActiveBadge(batch.is_active)}</td>
          <td class="text-end">
            <button
              type="button"
              class="btn btn-outline-primary btn-sm rounded-pill js-view-batch-btn"
              data-batch-id="${batch.id}"
            >
              Details
            </button>
          </td>
        </tr>
      `;
    })
    .join("");

  $batchesTableBody.html(rowsHtml);
  setBatchesViewState({ loading: false, empty: false });
}

// Fetch course details for all unique course IDs in the trainer's batches.
async function preloadCourses(batches) {
  const uniqueCourseIds = [...new Set(batches.map((b) => b.course_id).filter(Boolean))];
  await Promise.all(
    uniqueCourseIds.map(async (courseId) => {
      if (trainerState.coursesById[courseId]) {
        return;
      }
      try {
        const course = await courseApi.getById(courseId);
        cacheCourse(course);
      } catch {
        // Leave fallback label if a course lookup fails.
      }
    })
  );
}

// Sum enrolled trainees across all trainer batches for the Overview card.
async function updateTotalTraineesStat(batches) {
  if (!batches.length) {
    $statTotalTrainees.text("0");
    return;
  }

  try {
    const responses = await Promise.all(
      batches.map((batch) =>
        enrollmentApi.getByBatch(batch.id, { page: 1, size: 1 }).catch(() => null)
      )
    );
    const totalTrainees = responses.reduce(
      (sum, res) => sum + (Number(res?.total) || 0),
      0
    );
    $statTotalTrainees.text(String(totalTrainees));
  } catch {
    $statTotalTrainees.text("-");
  }
}

// Load the logged-in trainer's batches and update Overview cards.
export async function loadMyBatches() {
  if (!trainerState.trainer_id) {
    return;
  }

  setBatchesViewState({ loading: true });

  try {
    const response = await batchApi.getByTrainer(trainerState.trainer_id);
    const batches = response?.items || [];
    setTrainerBatches(batches);

    $statMyBatches.text(String(batches.length));
    $statActiveBatches.text(String(batches.filter((b) => b.is_active).length));

    await Promise.all([preloadCourses(batches), updateTotalTraineesStat(batches)]);

    renderBatchesTable();
    if (typeof onBatchesLoadedCallback === "function") {
      onBatchesLoadedCallback(batches);
    }
  } catch (xhr) {
    setBatchesViewState({ empty: true, emptyMessage: "Unable to load batches." });
    await showApiError(xhr);
  }
}

// Open the batch detail modal and load the batch and course information.
async function openBatchDetailModal(batchId) {
  if (!batchDetailModal) {
    return;
  }

  $batchDetailLoading.removeClass("d-none");
  $batchDetailContent.addClass("d-none");
  $viewBatchTraineesBtn.data("batch-id", batchId);
  batchDetailModal.show();

  try {
    const batch = await batchApi.getById(batchId);
    const course = await courseApi.getById(batch.course_id);
    cacheCourse(course);

    $("#detailBatchName").text(batch.batch_name || "-");
    $("#detailBatchDates").text(
      `${formatDate(batch.start_date)} to ${formatDate(batch.end_date)}`
    );
    $("#detailBatchStatus").html(renderBatchStatusBadge(batch.status));
    $("#detailBatchActive").html(renderActiveBadge(batch.is_active));

    $("#detailCourseName").text(course.course_name || "-");
    $("#detailCourseDuration").text(course.duration || "-");
    $("#detailCourseDescription").text(course.description || "No description provided.");

    const contents = Array.isArray(course.course_contents) ? course.course_contents : [];
    const $contentsList = $("#detailCourseContents");
    if (contents.length) {
      $contentsList.html(
        contents.map((item) => `<li>${escapeHtml(item)}</li>`).join("")
      );
    } else {
      $contentsList.html('<li class="text-muted">No course modules listed.</li>');
    }

    $batchDetailLoading.addClass("d-none");
    $batchDetailContent.removeClass("d-none");
  } catch (xhr) {
    batchDetailModal.hide();
    await showApiError(xhr);
  }
}

// Initialize search, filters, and modal events for the My Batches section.
export function initBatchesSection({ onViewTrainees, onBatchesLoaded } = {}) {
  onViewTraineesCallback = onViewTrainees || null;
  onBatchesLoadedCallback = onBatchesLoaded || null;

  $batchSearchInput.on("input", renderBatchesTable);
  $batchStatusFilter.on("change", renderBatchesTable);

  $batchesTableBody.on("click", ".batch-row", function (event) {
    if ($(event.target).closest("button").length) {
      return;
    }
    const batchId = $(this).data("batch-id");
    if (batchId) {
      void openBatchDetailModal(batchId);
    }
  });

  $batchesTableBody.on("click", ".js-view-batch-btn", function () {
    const batchId = $(this).data("batch-id");
    if (batchId) {
      void openBatchDetailModal(batchId);
    }
  });

  $viewBatchTraineesBtn.on("click", function () {
    const batchId = $(this).data("batch-id");
    if (batchDetailModal) {
      batchDetailModal.hide();
    }
    if (batchId && typeof onViewTraineesCallback === "function") {
      onViewTraineesCallback(batchId);
    }
  });
}
