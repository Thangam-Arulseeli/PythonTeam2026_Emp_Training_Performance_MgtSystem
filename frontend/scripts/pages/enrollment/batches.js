import batchApi from "../../api/batch/batch_api.js";
import { showApiError } from "../../utils/error_handler.js";
import { escapeHtml, formatDate } from "../../utils/formatters.js";

let allBatches = [];

export async function loadBatches() {
  const response = await batchApi.getAll({ skip: 0, limit: 100 });
  allBatches = Array.isArray(response?.items) ? response.items : [];
  const $select = $("#batchSelect");

  if (!allBatches.length) {
    $select.html('<option value="">No batches available</option>');
    return;
  }

  $select.html(
    '<option value="">-- Choose a batch --</option>' +
      allBatches
        .map(
          (b) =>
            `<option value="${escapeHtml(b.id)}">${escapeHtml(b.batch_name)} (${escapeHtml(b.status)})</option>`
        )
        .join("")
  );
}

export function updateSelectedBatchInfo(selectedBatchId, batchDetails = null) {
  if (!batchDetails) {
    const fallback = allBatches.find((b) => String(b.id) === String(selectedBatchId));
    if (!fallback) {
      $("#selectedBatchInfo").text("Choose a batch to view its course, trainer, and schedule.");
      return;
    }
    $("#selectedBatchInfo").html(
      `<strong>${escapeHtml(fallback.batch_name)}</strong> &middot; ${escapeHtml(formatDate(fallback.start_date))} – ${escapeHtml(formatDate(fallback.end_date))} &middot; Status: ${escapeHtml(fallback.status)}`
    );
    return;
  }

  const courseName = batchDetails.course?.course_name || "--";
  const trainerName = batchDetails.trainer?.trainer_name || "--";
  $("#selectedBatchInfo").html(
    `Course: <strong>${escapeHtml(courseName)}</strong> &middot; Trainer: <strong>${escapeHtml(trainerName)}</strong> &middot; ${escapeHtml(formatDate(batchDetails.start_date))} – ${escapeHtml(formatDate(batchDetails.end_date))}`
  );
}

export function bindBatchSelector(onBatchChange) {
  $("#batchSelect").on("change", function () {
    const val = $(this).val();
    const batchId = val ? Number(val) : null;
    updateSelectedBatchInfo(batchId, null);
    void Promise.resolve(onBatchChange(batchId)).catch((err) => showApiError(err));
  });
}
