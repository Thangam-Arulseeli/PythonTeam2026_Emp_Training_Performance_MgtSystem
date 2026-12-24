import authApi from "../../api/auth/auth_api.js";
import batchAPI from "../../api/batch/batch_api.js";
import courseAPI from "../../api/course/course_api.js";
import trainerAPI from "../../api/trainer/trainer_api.js";
import {
  clearSession,
  getDashboardPathForRole,
  logout,
  normalizeRole,
} from "../../utils/auth_guard.js";
import { getApiErrorMessage } from "../../utils/error_handler.js";
import { loadNavbarUserName } from "../../utils/profile.js";

const PAGE_SIZE = 10;

let currentPage = 1;
let currentRole = "";
let batchModal;
let endDateModal;
let courses = [];
let trainers = [];
let employeeBatches = [];

$(async function () {
  const authenticated = await verifySession();
  if (!authenticated) return;

  batchModal = new bootstrap.Modal(document.getElementById("batch-modal"));
  endDateModal = new bootstrap.Modal(document.getElementById("end-date-modal"));

  if (currentRole === "admin") {
    $("#add-batch-button").removeClass("d-none");
    $("#active-filter-section").removeClass("d-none");
    $("#trainer-filter-section").removeClass("d-none");
  } else if (currentRole === "trainer") {
    $("#batch-subtitle").text("Batches assigned to you.");
  } else if (currentRole === "employee") {
    $("#batch-subtitle").text("View your available training batches.");
  }

  await loadReferenceData();

  const urlCourseId = new URLSearchParams(window.location.search).get("course_id");
  if (urlCourseId) {
    $("#course-filter").val(urlCourseId);
  }

  $("#add-batch-button").on("click", openCreateForm);
  $("#batch-form").on("submit", saveBatch);
  $("#end-date-form").on("submit", saveEndDate);

  $("#filter-button").on("click", function () {
    currentPage = 1;
    loadBatches();
  });

  $("#active-filter").on("change", function () {
    currentPage = 1;
    loadBatches();
  });

  $("#clear-filter").on("click", function () {
    $("#course-filter").val("");
    $("#trainer-filter").val("");
    $("#start-date").val("");
    $("#end-date").val("");
    $("#batch-status").val("");
    if (currentRole === "admin") {
      $("#active-filter").val("true");
    }
    currentPage = 1;
    loadBatches();
  });

  $("#batch-prev-page").on("click", function () {
    if (currentPage > 1) {
      currentPage--;
      loadBatches();
    }
  });

  $("#batch-next-page").on("click", function () {
    currentPage++;
    loadBatches();
  });

  $("[data-logout]").on("click", () => void logout());

  await loadBatches();
});

async function verifySession() {
  const accessToken = sessionStorage.getItem("access_token");
  const refreshToken = sessionStorage.getItem("refresh_token");

  if (!accessToken && !refreshToken) {
    window.location.href = "../index.html";
    return false;
  }

  try {
    const profile = await authApi.getProfile();
    try {
      await loadNavbarUserName({ profile });
    } catch (error) {
      showMessage(getApiErrorMessage(error), "danger");
    }
    currentRole = normalizeRole(profile.role);
    const dashboardPath = getDashboardPathForRole(currentRole);

    if (!dashboardPath) {
      clearSession();
      window.location.href = "../index.html";
      return false;
    }

    sessionStorage.setItem("role", currentRole);
    $("#dashboard-link").attr("href", `./${dashboardPath}`);
    return true;
  } catch {
    clearSession();
    window.location.href = "../index.html";
    return false;
  }
}


async function loadReferenceData() {
  try {
    const requests = [courseAPI.getAll({ skip: 0, limit: 100 })];

    if (currentRole === "admin") {
      requests.push(trainerAPI.getAll({ offset: 0, limit: 100 }));
    }

    const [courseResult, trainerResult] = await Promise.all(requests);

    courses = courseResult.items || [];
    trainers = trainerResult?.data || trainerResult?.items || [];
    if (currentRole === "employee") {

      employeeBatches = await batchAPI.getMyEnrolled();

      const enrolledCourseIds = [
        ...new Set(employeeBatches.map((batch) => batch.course_id))
      ];

      courses = courses.filter((course) =>
        enrolledCourseIds.includes(course.id)
      );
    }

    const courseOptions = courses
      .map((item) =>
        `<option value="${item.id}">${escapeText(item.course_name)}</option>`
      )
      .join("");

    $("#course-filter").html(
      `<option value="">All Courses</option>${courseOptions}`
    );

    $("#batch-course").html(
      `<option value="">Select Course</option>${courseOptions}`
    );

    if (currentRole === "admin") {
      const formatTrainerOption = (item) =>
        `<option value="${item.trainer_id}">${escapeText(item.trainer_name)} (#${item.trainer_id})</option>`;

      const allTrainerOptions = trainers
        .map(formatTrainerOption)
        .join("");

      const activeTrainerOptions = trainers
        .filter((item) => item.is_active !== false)
        .map(formatTrainerOption)
        .join("");

      $("#trainer-filter").html(
        `<option value="">All Trainers</option>${allTrainerOptions}`
      );

      $("#batch-trainer").html(
        `<option value="">Select Trainer</option>${activeTrainerOptions}`
      );
    }

  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
}

async function loadBatches() {
  try {
    const selectedCourseId = $("#course-filter").val();
    const selectedTrainerId = $("#trainer-filter").val();
    const startDate = $("#start-date").val();
    const endDate = $("#end-date").val();
    const status = $("#batch-status").val();
    const isActive = currentRole === "admin" ? $("#active-filter").val() === "true" : true;
    let result;
    let clientFiltered = false;

    if (currentRole === "employee") {
      result = {
          items: employeeBatches
      };
      clientFiltered = true;
  } else if (currentRole === "trainer") {
      const trainer = await trainerAPI.getMe();
      result = await batchAPI.getByTrainer(trainer.trainer_id);
      clientFiltered = true;
  }else if (!isActive) {
      const params = {
        skip: 0,
        limit: 100,
        is_active: false,
      };
      if (status) params.status = status;
      if (startDate && endDate) {
        params.start_date = startDate;
        params.end_date = endDate;
      }
      result = await batchAPI.getAll(params);
      clientFiltered = true;
    } else if (selectedCourseId) {
      result = await batchAPI.getByCourse(selectedCourseId);
      clientFiltered = true;
    } else if (currentRole === "admin" && selectedTrainerId) {
      result = await batchAPI.getByTrainer(selectedTrainerId);
      clientFiltered = true;
    } else {
      if ((startDate && !endDate) || (!startDate && endDate)) {
        showMessage("Please select both Start From and Start To dates to filter by date range.", "danger");
        return;
      }
      const params = {
        skip: (currentPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
        is_active: true,
      };
      if (startDate && endDate) {
        params.start_date = startDate;
        params.end_date = endDate;
      }
      if (status) params.status = status;

      result = await batchAPI.getAll(params);
    }

    let items = result.items || [];
    let total = result.total ?? items.length;

    if (clientFiltered) {
      if (selectedCourseId) {
        items = items.filter((b) => String(b.course_id) === String(selectedCourseId));
      }
      if (currentRole === "admin" && selectedTrainerId) {
        items = items.filter((b) => String(b.trainer_id) === String(selectedTrainerId));
      }
      if (startDate) {
        items = items.filter((b) => b.start_date >= startDate);
      }
      if (endDate) {
        items = items.filter((b) => b.start_date <= endDate);
      }
      if (status) {
        items = items.filter((b) => b.status === status);
      }
      if (currentRole === "admin") {
        items = items.filter((b) => b.is_active === isActive);
      }
      total = items.length;
    }

    $("#batch-table").html(
      items.length
        ? items.map(batchRow).join("")
        : `<tr><td colspan="8" class="text-center text-muted py-4">No batches available.</td></tr>`
    );

    if (clientFiltered) {
      $("#batch-page-info").text(`${total} batch${total === 1 ? "" : "es"}`);
      $("#batch-pagination").addClass("d-none");
    } else {
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      $("#batch-page-info").text(`Page ${currentPage} of ${totalPages} · ${total} batches`);
      $("#batch-pagination").removeClass("d-none");
      $("#batch-prev-page").prop("disabled", currentPage <= 1);
      $("#batch-next-page").prop("disabled", currentPage * PAGE_SIZE >= total);
    }

    $("#batch-message").addClass("d-none");
  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
}

function batchRow(batch) {
  const course = courses.find((item) => item.id === batch.course_id);
  const trainer = trainers.find((item) => item.trainer_id === batch.trainer_id);
  const statusClasses = {
    "Not Started": "status-not-started",
    "In Progress": "status-in-progress",
    "Paused": "status-paused",
    "Completed": "status-completed",
  };

  const statusClass = `status-pill ${statusClasses[batch.status] || ""}`;
  let actions = '<span class="text-muted">-</span>';
  if (currentRole === "admin") {
    if (batch.is_active) {
      actions = `
        <div class="action-buttons">
          <button class="btn btn-sm btn-outline-primary edit-batch" type="button" data-id="${batch.id}">
            Edit
          </button>
          <button
            class="btn btn-sm btn-outline-secondary change-end-date"
            type="button"
            data-id="${batch.id}"
            data-end-date="${escapeText(batch.end_date)}"
            data-remark="${escapeText(batch.end_date_remark || "")}">
            End Date
          </button>
          <button
            class="btn btn-sm btn-outline-secondary change-status"
            type="button"
            data-id="${batch.id}"
            data-status="${escapeText(batch.status)}">
            Update Status
          </button>
          <button class="btn btn-sm btn-outline-danger delete-batch" type="button" data-id="${batch.id}">
            Deactivate
          </button>
        </div>
      `;
    } else {
      actions = `
        <button class="btn btn-sm btn-outline-success activate-batch" type="button" data-id="${batch.id}">
          Activate
        </button>
      `;
    }
  }

  return `
    <tr>
      <td class="fw-semibold">${escapeText(batch.batch_name)}</td>
      <td>${escapeText(course?.course_name || `Course #${batch.course_id}`)}</td>
      <td>${escapeText(trainer?.trainer_name || `Trainer #${batch.trainer_id}`)}</td>
      <td>${escapeText(batch.start_date)}</td>
      <td>
        ${escapeText(batch.end_date)}
        ${
          batch.end_date_remark
            ? `<div class="small text-muted">${escapeText(batch.end_date_remark)}</div>`
            : ""
        }
      </td>
      <td><span class="${statusClass}">${escapeText(batch.status)}</span></td>
      <td>${batch.is_active ? "Yes" : "No"}</td>
      <td>${actions}</td>
    </tr>
  `;
}

function openCreateForm() {
  $("#batch-form")[0].reset();
  $("#batch-id").val("");
  $("#batch-modal-title").text("Create Batch");
  $("#create-date-field").removeClass("d-none");
  $("#batch-start-date").prop("required", true);
  batchModal.show();
}

$(document).on("click", ".edit-batch", async function () {
  const id = $(this).data("id");
  try {
    const batch = await batchAPI.getById(id);
    $("#batch-id").val(batch.id);
    $("#batch-name").val(batch.batch_name);
    $("#batch-course").val(batch.course_id);
    $("#batch-trainer").val(batch.trainer_id);
    $("#batch-modal-title").text("Edit Batch");
    $("#create-date-field").addClass("d-none");
    $("#batch-start-date").prop("required", false);
    batchModal.show();
  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
});

async function saveBatch(event) {
  event.preventDefault();
  const id = $("#batch-id").val();
  const data = {
    batch_name: $("#batch-name").val().trim(),
    course_id: Number($("#batch-course").val()),
    trainer_id: Number($("#batch-trainer").val()),
  };
  try {
    if (id) {
      await batchAPI.update(id, data);
    } else {
      data.start_date = $("#batch-start-date").val();
      await batchAPI.create(data);
    }
    batchModal.hide();
    await Swal.fire("Saved", "Batch details saved successfully.", "success");
    await loadBatches();
  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
}


$(document).on("click", ".change-status", async function () {
    const id = $(this).data("id");
    const oldStatus = $(this).attr("data-status");
    const startDate = $(this).closest("tr").find("td:nth-child(4)").text().trim();
    const result = await Swal.fire({
        title: "Update Batch Status",
        input: "select",
        inputOptions: {
            "Not Started": "Not Started",
            "In Progress": "In Progress",
            "Paused": "Paused",
            "Completed": "Completed",
        },
        inputValue: oldStatus,
        showCancelButton: true,
        confirmButtonText: "Update",
        inputValidator: (value) => {
            if (!value) {
                return "Please select a status.";
            }
        },
    });

    if (!result.isConfirmed) return;
    if (result.value === oldStatus) return;
    if (oldStatus === "Completed") {
        await Swal.fire({
            icon: "warning",
            title: "Status Locked",
            text: "A completed batch status cannot be changed.",
        });
        return;
    }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const batchStartDate = new Date(startDate + "T00:00:00");
  if (today < batchStartDate && result.value !== "Not Started") {
      await Swal.fire({
          icon: "warning",
          title: "Batch Not Started Yet",
          text: `You cannot change the status before the batch start date (${startDate}).`,
      });
      return;
  }
    try {
        await batchAPI.updateStatus(id, {status: result.value,});
        await Swal.fire("Updated",`Batch status changed to ${result.value}.`,"success");
        await loadBatches();
    } catch (error) {
        showMessage(getApiErrorMessage(error), "danger");
    }
});

$(document).on("click", ".change-end-date", function () {
  $("#end-date-form")[0].reset();
  $("#end-date-batch-id").val($(this).data("id"));
  $("#new-end-date").val($(this).attr("data-end-date") || "");
  $("#end-date-remark").val($(this).attr("data-remark") || "");
  endDateModal.show();
});

async function saveEndDate(event) {
  event.preventDefault();
  const id = $("#end-date-batch-id").val();
  const data = {
    end_date: $("#new-end-date").val(),
    remark: $("#end-date-remark").val().trim(),
  };
  try {
    await batchAPI.updateEndDate(id, data);
    endDateModal.hide();
    await loadBatches();
    await Swal.fire("Updated", "Batch end date updated successfully.", "success");
  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
}

$(document).on("click", ".delete-batch", async function () {
  const id = $(this).data("id");
  const answer = await Swal.fire({
    title: "Deactivate this batch?",
    text: "You can reactivate it later from the Inactive filter.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Deactivate",
  });
  if (!answer.isConfirmed) return;
  try {
    await batchAPI.remove(id);
    await Swal.fire("Deactivated", "Batch deactivated successfully.", "success");
    await loadBatches();
  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
});

$(document).on("click", ".activate-batch", async function () {
  const id = $(this).data("id");
  const answer = await Swal.fire({
    title: "Activate this batch?",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Activate",
  });
  if (!answer.isConfirmed) return;
  try {
    await batchAPI.activate(id);
    await Swal.fire("Activated", "Batch activated successfully.", "success");
    await loadBatches();
  } catch (error) {
    showMessage(getApiErrorMessage(error), "danger");
  }
});
function showMessage(message, type) {
  $("#batch-message")
    .removeClass("d-none alert-danger alert-success")
    .addClass(`alert-${type}`)
    .text(message);
}
function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}