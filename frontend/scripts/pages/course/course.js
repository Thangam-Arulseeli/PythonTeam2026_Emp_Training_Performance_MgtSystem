import authApi from "../../api/auth/auth_api.js";
import courseAPI from "../../api/course/course_api.js";
import courseContentAPI from "../../api/course/course_content_api.js";
import batchAPI from "../../api/batch/batch_api.js";
import trainerAPI from "../../api/trainer/trainer_api.js";
import {
  clearSession,
  getDashboardPathForRole,
  logout,
  normalizeRole,
} from "../../utils/auth_guard.js";
import { getApiErrorMessage } from "../../utils/error_handler.js";
import { loadNavbarUserName } from "../../utils/profile.js";

const PAGE_SIZE = 9;
let currentPage = 1;
let currentRole = "";
let selectedCourseId = null;
let courseModal;
let allowedCourseIds = [];
async function loadAllowedCourseIds() {
  let batches = [];

  if (currentRole === "employee") {
    batches = await batchAPI.getMyEnrolled();
  } else if (currentRole === "trainer") {
    const trainer = await trainerAPI.getMe();
    const result = await batchAPI.getByTrainer(trainer.trainer_id);
    batches = result.items || [];
  }
  allowedCourseIds = [
    ...new Set(batches.map((batch) => Number(batch.course_id)))
  ];
}

$(async function () {
  const authenticated = await verifySession();
  if (!authenticated) return;

  courseModal = new bootstrap.Modal(document.getElementById("course-modal"));
  if (currentRole === "admin") {
    $("#add-course-button").removeClass("d-none");
  }
  if (["admin", "trainer"].includes(currentRole)) {
    $("#upload-section").removeClass("d-none");
  }
  $("#add-course-button").on("click", openCreateForm);
  $("#course-form").on("submit", saveCourse);
  $("#upload-form").on("submit", uploadContent);

  $("#search-button").on("click", function () {
    currentPage = 1;
    loadCourses();
  });

  $("#clear-search-button").on("click", function () {
    $("#course-search").val("");
    currentPage = 1;
    loadCourses();
  });

  $("#course-search").on("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      currentPage = 1;
      loadCourses();
    }
  });

  $("#previous-page").on("click", function () {
    if (currentPage > 1) {
      currentPage--;
      loadCourses();
    }
  });
  $("#next-page").on("click", function () {
    currentPage++;
    loadCourses();
  });

  $("[data-logout]").on("click", () => void logout());
  if (["employee", "trainer"].includes(currentRole)) {
    await loadAllowedCourseIds();
  }
  await loadCourses();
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
      showMessage("#course-message", getApiErrorMessage(error), "danger");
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

async function loadCourses() {
  try {
    let courses = [];
    let total = 0;

    if (["employee", "trainer"].includes(currentRole)) {
      let skip = 0;
      while (true) {
        const result = await courseAPI.getAll({
          skip: skip,
          limit: 100,
        });
        const items = result.items || [];
        courses = courses.concat(items);
        skip += 100;
        if (
          items.length < 100 ||
          courses.length >= (result.total || 0)
        ) {
          break;
        }
      }
      courses = courses.filter((course) =>
        allowedCourseIds.includes(Number(course.id))
      );
      const search = $("#course-search").val().trim().toLowerCase();
      if (search) {
        courses = courses.filter((course) =>
          course.course_name.toLowerCase().includes(search)
        );
      }
      total = courses.length;
      courses = courses.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE
      );
    } else {
      const result = await courseAPI.getAll({
        skip: (currentPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
        search: $("#course-search").val().trim() || undefined,
      });
      courses = result.items || [];
      total = result.total || 0;
    }
    if (courses.length === 0) {
      let message = "No courses available.";
      if (currentRole === "employee") {
        message = "No enrolled courses available.";
      } else if (currentRole === "trainer") {
        message = "No courses assigned to you.";
      }
      $("#course-list").html(
        `<div class="col-12"><p class="text-muted mb-0">${message}</p></div>`
      );
    } else {
      $("#course-list").html(courses.map(courseCard).join(""));
    }
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    $("#page-info").text(
      `Page ${currentPage} of ${totalPages} · ${total} courses`
    );
    $("#previous-page").prop("disabled", currentPage <= 1);
    $("#next-page").prop(
      "disabled",
      currentPage >= totalPages
    );
    showMessage("#course-message", "", "success");
  } catch (error) {
    showMessage("#course-message",getApiErrorMessage(error),"danger");
  }
}

function courseCard(course) {
  const topics = Array.isArray(course.course_contents) ? course.course_contents : [];
  const topicsHtml = topics.length
    ? `<ul class="course-topics">${topics
        .slice(0, 3)
        .map((topic) => `<li>${escapeText(topic)}</li>`)
        .join("")}${
        topics.length > 3 ? `<li class="text-muted">+${topics.length - 3} more</li>` : ""
      }</ul>`
    : "";

  const adminButtons =
    currentRole === "admin"
      ? `
        <button class="btn btn-sm btn-outline-primary edit-course" type="button" data-id="${course.id}">
          Edit
        </button>
        <button class="btn btn-sm btn-outline-danger delete-course" type="button" data-id="${course.id}">
          Delete
        </button>
      `
      : "";
  return `
    <div class="col-md-6 col-lg-4">
      <article class="feature-card course-card">
        <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
          <h3 class="mb-0">${escapeText(course.course_name)}</h3>
          <span class="duration-badge">
            ${escapeText(course.duration || `${course.duration_value} ${course.duration_unit}`)}
          </span>
        </div>

        <p class="course-description small mb-2">
          ${escapeText(course.description || "No description available.")}
        </p>

        ${topicsHtml}

        <div class="course-actions">
          <button
            class="btn btn-sm btn-primary view-content"
            type="button"
            data-id="${course.id}"
            data-name="${escapeText(course.course_name)}"
            data-description="${escapeText(course.description || "")}">
            View Materials
          </button>

          <a class="btn btn-sm btn-outline-primary" href="batch.html?course_id=${course.id}">
            Batches
          </a>

          ${adminButtons}
        </div>
      </article>
    </div>
  `;
}

$(document).on("click", ".view-content", async function () {
  selectedCourseId = Number($(this).data("id"));
  $("#selected-course-title").text($(this).attr("data-name"));
  $("#selected-course-description").text(
    $(this).attr("data-description") || "Uploaded learning materials for this course."
  );

  $("#content-list").html('<p class="text-muted mb-0">Loading materials...</p>');
  $("#content-message").addClass("d-none");

  document.getElementById("course-content-section")?.scrollIntoView({ behavior: "smooth" });
  await loadContents();
});

function openCreateForm() {
  $("#course-form")[0].reset();
  $("#course-id").val("");
  $("#course-modal-title").text("Add Course");
  courseModal.show();
}

$(document).on("click", ".edit-course", async function () {
  const id = $(this).data("id");
  try {
    const course = await courseAPI.getById(id);
    $("#course-id").val(course.id);
    $("#course-name").val(course.course_name);
    $("#course-description").val(course.description || "");
    $("#course-topics").val(
      Array.isArray(course.course_contents) ? course.course_contents.join("\n") : ""
    );
    $("#duration-value").val(course.duration_value);
    $("#duration-unit").val(course.duration_unit);
    $("#course-modal-title").text("Edit Course");
    courseModal.show();
  } catch (error) {
    showMessage("#course-message", getApiErrorMessage(error), "danger");
  }
});

async function saveCourse(event) {
  event.preventDefault();
  const id = $("#course-id").val();
  const topics = $("#course-topics")
    .val()
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const data = {
    course_name: $("#course-name").val().trim(),
    description: $("#course-description").val().trim() || null,
    course_contents: topics.length ? topics : null,
    duration_value: Number($("#duration-value").val()),
    duration_unit: $("#duration-unit").val(),
  };

  try {
    if (id) {
      await courseAPI.update(id, data);
    } else {
      await courseAPI.create(data);
    }
    courseModal.hide();
    await Swal.fire("Saved", "Course details saved successfully.", "success");
    currentPage = 1;
    await loadCourses();
  } catch (error) {
    showMessage("#course-message", getApiErrorMessage(error), "danger");
  }
}

$(document).on("click", ".delete-course", async function () {
  const id = Number($(this).data("id"));
  const answer = await Swal.fire({
    title: "Delete this course?",
    text: "A course linked to batches cannot be deleted.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Delete",
  });

  if (!answer.isConfirmed) return;
  try {
    await courseAPI.remove(id);
    if (selectedCourseId === id) {
      selectedCourseId = null;
      $("#selected-course-title").text("Select a course");
      $("#selected-course-description").text(
        'Choose "View Materials" on any course above to view or manage its files.'
      );
      $("#content-list").html('<p class="text-muted mb-0">No course selected.</p>');
    }
    await Swal.fire("Deleted", "Course deleted successfully.", "success");
    await loadCourses();
  } catch (error) {
    showMessage("#course-message", getApiErrorMessage(error), "danger");
  }
});

async function loadContents() {
  if (!selectedCourseId) return;
  try {
    const result = await courseContentAPI.getAll(selectedCourseId);
    const items = result.items || [];

    if (items.length === 0) {
      $("#content-list").html(
        '<p class="text-muted mb-0">No materials uploaded for this course.</p>'
      );
      return;
    }
    $("#content-list").html(items.map(contentRow).join(""));
  } catch (error) {
    showMessage("#content-message", getApiErrorMessage(error), "danger");
  }
}

function contentRow(item) {
  const deleteButton = ["admin", "trainer"].includes(currentRole)
    ? `<button class="btn btn-sm btn-outline-danger delete-content" type="button" data-id="${item.id}">Delete</button>`
    : "";
  return `
    <div class="content-row">
      <div class="content-name">${escapeText(item.filename)}</div>
      <div class="content-actions">
        <button
          class="btn btn-sm btn-outline-primary download-content"
          type="button"
          data-id="${item.id}"
          data-name="${escapeText(item.filename)}">
          Download
        </button>
        ${deleteButton}
      </div>
    </div>
  `;
}

async function uploadContent(event) {
  event.preventDefault();
  if (!selectedCourseId) {
    showMessage("#content-message", "Please select a course first.", "danger");
    return;
  }
  const file = $("#content-file")[0].files[0];
  if (!file) return;
  const extension = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "doc", "docx", "txt"].includes(extension)) {
    showMessage(
      "#content-message",
      "Only PDF, DOC, DOCX, and TXT files are allowed.",
      "danger"
    );
    return;
  }

  try {
    await courseContentAPI.upload(selectedCourseId, file);
    $("#upload-form")[0].reset();
    showMessage("#content-message", "Material uploaded successfully.", "success");
    await loadContents();
  } catch (error) {
    showMessage("#content-message", getApiErrorMessage(error), "danger");
  }
}

$(document).on("click", ".download-content", async function () {
  const id = $(this).data("id");
  const filename = $(this).attr("data-name") || "course-material";
  try {
    const blob = await courseContentAPI.download(id);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    showMessage("#content-message", getApiErrorMessage(error), "danger");
  }
});

$(document).on("click", ".delete-content", async function () {
  const id = $(this).data("id");
  const answer = await Swal.fire({
    title: "Delete this material?",
    text: "This action cannot be undone.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Delete",
  });

  if (!answer.isConfirmed) return;
  try {
    await courseContentAPI.remove(id);
    showMessage("#content-message", "Material deleted successfully.", "success");
    await loadContents();
  } catch (error) {
    showMessage("#content-message", getApiErrorMessage(error), "danger");
  }
});

function showMessage(selector, message, type) {
  if (!message) {
    $(selector).addClass("d-none").text("");
    return;
  }
  $(selector)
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