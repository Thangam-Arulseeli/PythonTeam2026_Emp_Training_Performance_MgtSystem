import { guardDashboard, logout } from "../utils/auth_guard.js";
import { loadNavbarUserName } from "../utils/profile.js";
import employeeApi from "../api/employee/employee_api.js";
import trainerApi from "../api/trainer/trainer_api.js";
import batchApi from "../api/batch/batch_api.js";
import attendanceSessionApi from "../api/attendance/attendance_session_api.js";
import attendanceRecordApi from "../api/attendance/attendance_record_api.js";

const role = document.body.dataset.role;
const PAGE_SIZE = 10;
const escapeHtml = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const dateLabel = (value) =>
  value
    ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
        undefined,
        { month: "short", day: "numeric", year: "numeric" },
      )
    : "—";
const apiError = (error) => {
  const detail = error?.responseJSON?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return (
      detail
        .map((item) => item?.msg)
        .filter((message) => typeof message === "string")
        .join(" ") || "Please check the submitted fields."
    );
  }
  if (typeof detail === "object" && detail !== null) {
    return (
      detail.message || detail.msg || "The request could not be completed."
    );
  }
  const message = error?.responseJSON?.message;
  if (typeof message === "string") return message;
  return error?.statusText || "The request could not be completed.";
};

$("[data-logout]").on("click", async () => {
  const confirmation = await Swal.fire({
    title: "Log out?",
    text: "Are you sure you want to log out?",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Log out",
    cancelButtonText: "Stay",
    confirmButtonColor: "#0d6efd",
  });

  if (confirmation.isConfirmed) await logout();
});

async function start() {
  if (!(await guardDashboard(role))) return;
  if (role === "admin") {
    try {
      await loadNavbarUserName();
    } catch (error) {
      await Swal.fire("Unable to load account name", apiError(error), "error");
    }
    initializeAdmin();
  }
  if (role === "employee") initializeEmployee();
}

function initializeAdmin() {
  const state = {
    page: 0,
    status: "active",
    query: "",
    total: 0,
    loading: false,
  };
  const trainerState = { offset: 0, total: 0, loading: false };
  const modal = bootstrap.Modal.getOrCreateInstance(
    document.getElementById("employeeModal"),
  );
  const trainerModal = bootstrap.Modal.getOrCreateInstance(
    document.getElementById("trainerModal"),
  );
  const trainerDetailsModal = bootstrap.Modal.getOrCreateInstance(
    document.getElementById("trainerDetailsModal"),
  );
  configureAdminDateConstraints();
  void loadAdminOverview();
  void loadEmployees();
  void loadEmployeeStats();
  void loadTrainers();
  void loadTrainerStats();
  $("#refreshDashboard").on("click", () => {
    void loadAdminOverview();
    void loadEmployeeStats();
    void loadEmployees();
    void loadTrainerStats();
    void loadTrainers();
  });
  $("#employeeStatus").on("change", (event) => {
    state.status = event.target.value;
    state.page = 0;
    state.query = "";
    $("#employeeSearch")
      .val("")
      .prop("disabled", state.status === "inactive");
    $("#searchEmployees").prop("disabled", state.status === "inactive");
    void loadEmployees();
  });
  $("#searchEmployees").on("click", () => {
    state.query = $("#employeeSearch").val().trim();
    state.page = 0;
    void loadEmployees();
  });
  $("#employeeSearch").on("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      $("#searchEmployees").trigger("click");
    }
  });
  $("#employeePrev").on("click", () => {
    if (state.page > 0) {
      state.page -= 1;
      void loadEmployees();
    }
  });
  $("#employeeNext").on("click", () => {
    if ((state.page + 1) * PAGE_SIZE < state.total) {
      state.page += 1;
      void loadEmployees();
    }
  });
  $("#addEmployee").on("click", () => openEmployeeForm());
  $("#employeeForm").on("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    clearFormValidation(form);
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries());
    const id = values.employee_id;
    const payload = Object.fromEntries(
      [
        "full_name",
        "email",
        "department",
        "phone",
        "date_of_birth",
        "joining_date",
      ]
        .filter((key) => values[key] !== "")
        .map((key) => [key, values[key]]),
    );
    try {
      if (id) await employeeApi.update(id, payload);
      else await employeeApi.create(payload);
      modal.hide();
      await Swal.fire({
        icon: "success",
        title: id ? "Employee updated" : "Employee added",
        timer: 1400,
        showConfirmButton: false,
      });
      await loadEmployees();
      await loadAdminOverview();
    } catch (error) {
      $("#employeeFormError").text(apiError(error)).removeClass("d-none");
    }
  });
  $("#employeeRows").on("click", "[data-action]", async (event) => {
    const button = event.currentTarget;
    const action = button.dataset.action;
    const id = Number(button.dataset.id);
    const employee = JSON.parse(
      decodeURIComponent(button.dataset.employee || "%7B%7D"),
    );
    if (action === "edit") return openEmployeeForm(employee);
    const reactivating = action === "reactivate";
    const confirmation = await Swal.fire({
      icon: "question",
      title: reactivating ? "Reactivate employee?" : "Deactivate employee?",
      text: reactivating
        ? "This employee will be able to access their account again."
        : "Employees with active training enrollments cannot be deactivated.",
      showCancelButton: true,
      confirmButtonText: reactivating ? "Reactivate" : "Deactivate",
    });
    if (!confirmation.isConfirmed) return;
    try {
      if (reactivating) await employeeApi.reactivate(id);
      else await employeeApi.remove(id);
      await loadEmployees();
      await loadAdminOverview();
      await Swal.fire({
        icon: "success",
        title: reactivating ? "Employee reactivated" : "Employee deactivated",
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Could not update employee",
        text: apiError(error),
      });
    }
  });

  $("#addTrainer").on("click", () => openTrainerForm());
  $("#searchTrainers").on("click", () => {
    trainerState.offset = 0;
    void loadTrainers();
  });
  $("#trainerSearch").on("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      $("#searchTrainers").trigger("click");
    }
  });
  $("#trainerStatus, #trainerExperience, #trainerSpecialization").on(
    "change input",
    () => {
      trainerState.offset = 0;
      void loadTrainers();
    },
  );
  $("#trainerPrev").on("click", () => {
    if (trainerState.offset > 0) {
      trainerState.offset = Math.max(0, trainerState.offset - PAGE_SIZE);
      void loadTrainers();
    }
  });
  $("#trainerNext").on("click", () => {
    if (trainerState.offset + PAGE_SIZE < trainerState.total) {
      trainerState.offset += PAGE_SIZE;
      void loadTrainers();
    }
  });
  $("#trainerForm").on("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    clearFormValidation(form);
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries());
    const id = values.trainer_id;
    const payload = {
      trainer_name: values.trainer_name.trim(),
      email: values.email.trim(),
      phone_number: values.phone_number.trim(),
      specialization: values.specialization
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      dob: values.dob,
      joining_date: values.joining_date,
      experience: Number(values.experience),
      qualification: values.qualification.trim(),
      address: values.address.trim(),
    };
    try {
      if (id) await trainerApi.update(id, payload);
      else await trainerApi.create(payload);
      trainerModal.hide();
      await Swal.fire({
        icon: "success",
        title: id ? "Trainer updated" : "Trainer added",
        timer: 1400,
        showConfirmButton: false,
      });
      await Promise.all([
        loadTrainers(),
        loadTrainerStats(),
        loadAdminOverview(),
      ]);
    } catch (error) {
      $("#trainerFormError").text(apiError(error)).removeClass("d-none");
    }
  });
  $("#trainerRows").on("click", "[data-action]", async (event) => {
    const button = event.currentTarget;
    const id = Number(button.dataset.id);
    const action = button.dataset.action;
    const trainer = JSON.parse(
      decodeURIComponent(button.dataset.trainer || "%7B%7D"),
    );
    if (action === "details") {
      await showTrainerDetails(id);
      return;
    }
    if (action === "edit") {
      openTrainerForm(trainer);
      return;
    }
    const activating = action === "activate";
    const confirmation = await Swal.fire({
      icon: "question",
      title: `${activating ? "Activate" : "Deactivate"} trainer?`,
      text: activating
        ? "The trainer can register and access their account again."
        : "This disables the trainer profile and matching login account.",
      showCancelButton: true,
      confirmButtonText: activating ? "Activate" : "Deactivate",
    });
    if (!confirmation.isConfirmed) return;
    try {
      if (activating) await trainerApi.activate(id);
      else await trainerApi.deactivate(id);
      await Promise.all([
        loadTrainers(),
        loadTrainerStats(),
        loadAdminOverview(),
      ]);
      await Swal.fire({
        icon: "success",
        title: activating ? "Trainer activated" : "Trainer deactivated",
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Could not update trainer",
        text: apiError(error),
      });
    }
  });

  async function loadAdminOverview() {
    $("#dashboardError").addClass("d-none");
    const work = [
      employeeApi
        .getAll({ skip: 0, limit: 1 })
        .then((data) => ["employees", data.total]),
      trainerApi
        .getAll({ offset: 0, limit: 1, is_active: true })
        .then((data) => ["trainers", data.total]),
      batchApi
        .getAll({ skip: 0, limit: 1, is_active: true })
        .then((data) => ["batches", data.total]),
      attendanceSessionApi
        .getAll({ offset: 0, limit: 100 })
        .then((data) => ["sessions", data]),
    ];
    const outcomes = await Promise.allSettled(work);
    const failures = outcomes.filter(
      (outcome) => outcome.status === "rejected",
    );
    outcomes
      .filter((outcome) => outcome.status === "fulfilled")
      .forEach(({ value }) => {
        if (value[0] === "sessions") {
          const response = value[1];
          const sessions = response.results || [];
          $("[data-metric=sessions]").text(
            response.summary?.total ?? sessions.length,
          );
          renderUpcomingSessions(sessions);
        } else $("[data-metric=" + value[0] + "]").text(value[1]);
      });
    if (failures.length)
      $("#dashboardError")
        .text("Some dashboard data could not be loaded. Refresh to try again.")
        .removeClass("d-none");
    if (
      !outcomes.some(
        (outcome) =>
          outcome.status === "fulfilled" && outcome.value[0] === "sessions",
      )
    )
      $("#upcomingSessions").html(
        '<p class="text-danger mb-0">Sessions could not be loaded.</p>',
      );
  }

  async function loadTrainerStats() {
    const requests = [
      trainerApi
        .getAll({ offset: 0, limit: 1 })
        .then((result) => ["total", result.total]),
      trainerApi
        .getAll({ offset: 0, limit: 1, is_active: true })
        .then((result) => ["active", result.total]),
      trainerApi
        .getAll({ offset: 0, limit: 1, is_active: false })
        .then((result) => ["inactive", result.total]),
    ];
    const outcomes = await Promise.allSettled(requests);
    outcomes
      .filter((item) => item.status === "fulfilled")
      .forEach(({ value }) =>
        $(
          "#trainer" + value[0][0].toUpperCase() + value[0].slice(1) + "Stat",
        ).text(value[1]),
      );
    if (outcomes.some((item) => item.status === "rejected"))
      $("#trainerCount").text("Trainer statistics unavailable");
  }

  async function loadEmployeeStats() {
    const requests = [
      employeeApi
        .getAll({ skip: 0, limit: 1 })
        .then((result) => ["total", result.total]),
      employeeApi
        .getAll({ skip: 0, limit: 1 })
        .then((result) => ["active", result.total]),
      employeeApi
        .getInactive({ skip: 0, limit: 1 })
        .then((result) => ["inactive", result.total]),
    ];
    const outcomes = await Promise.allSettled(requests);
    outcomes
      .filter((item) => item.status === "fulfilled")
      .forEach(({ value }) =>
        $(
          "#employee" + value[0][0].toUpperCase() + value[0].slice(1) + "Stat",
        ).text(value[1]),
      );
    if (outcomes.some((item) => item.status === "rejected"))
      $("#employeeCount").text("Employee statistics unavailable");
  }

  async function loadTrainers() {
    if (trainerState.loading) return;
    trainerState.loading = true;
    $("#trainerRows").html(
      '<tr><td colspan="7" class="text-center text-muted py-4">Loading trainers…</td></tr>',
    );
    try {
      const params = { offset: trainerState.offset, limit: PAGE_SIZE };
      const search = $("#trainerSearch").val().trim();
      const status = $("#trainerStatus").val();
      const experience = $("#trainerExperience").val();
      const specialization = $("#trainerSpecialization").val().trim();
      if (search) params.search_by_trainer_name = search;
      if (status !== "") params.is_active = status === "true";
      if (experience !== "") params.min_experience = Number(experience);
      if (specialization) params.specialization = specialization;
      const [response, batchOutcome] = await Promise.allSettled([
        trainerApi.getAll(params),
        batchApi.getAll({ skip: 0, limit: 100 }),
      ]);
      if (response.status === "rejected") throw response.reason;
      const batchResponse =
        batchOutcome.status === "fulfilled"
          ? batchOutcome.value
          : { items: [] };
      const trainersResponse = response.value;
      const batches = batchResponse.items || [];
      const assigned = new Map();
      batches.forEach((batch) =>
        assigned.set(batch.trainer_id, [
          ...(assigned.get(batch.trainer_id) || []),
          batch,
        ]),
      );
      renderTrainers(trainersResponse.data || [], assigned);
      $("#trainerCount").text(
        `${trainersResponse.total} trainer${trainersResponse.total === 1 ? "" : "s"}${batchOutcome.status === "rejected" ? " · batch assignments unavailable" : ""}`,
      );
      $("#trainerPageLabel").text(
        trainersResponse.total
          ? `Page ${trainersResponse.current_page} of ${trainersResponse.total_pages}`
          : "",
      );
      $("#trainerPrev").prop("disabled", trainerState.offset === 0);
      trainerState.total = trainersResponse.total;
      $("#trainerNext").prop(
        "disabled",
        trainerState.offset + PAGE_SIZE >= trainerState.total,
      );
    } catch (error) {
      $("#trainerRows").html(
        `<tr><td colspan="7" class="text-center text-danger py-4">${escapeHtml(apiError(error))}</td></tr>`,
      );
      $("#trainerCount").text("");
    } finally {
      trainerState.loading = false;
    }
  }

  function renderTrainers(trainers, assigned) {
    if (!trainers.length) {
      $("#trainerRows").html(
        '<tr><td colspan="7" class="text-center text-muted py-4">No trainers match these filters.</td></tr>',
      );
      return;
    }
    $("#trainerRows").html(
      trainers
        .map((trainer) => {
          const encoded = encodeURIComponent(JSON.stringify(trainer));
          const batches = assigned.get(trainer.trainer_id) || [];
          const batchText = batches.length
            ? batches.map((batch) => escapeHtml(batch.batch_name)).join(", ")
            : "—";
          const actions = `<button class="btn btn-sm btn-outline-primary" data-action="details" data-id="${trainer.trainer_id}">View</button><button class="btn btn-sm btn-outline-primary" data-action="edit" data-id="${trainer.trainer_id}" data-trainer="${encoded}">Edit</button><button class="btn btn-sm btn-outline-${trainer.is_active ? "danger" : "success"}" data-action="${trainer.is_active ? "deactivate" : "activate"}" data-id="${trainer.trainer_id}">${trainer.is_active ? "Deactivate" : "Activate"}</button>`;
          return `<tr><td><strong>${escapeHtml(trainer.trainer_name)}</strong><div class="small text-muted">#${trainer.trainer_id}</div></td><td><div>${escapeHtml(trainer.email)}</div><div class="small text-muted">${escapeHtml(trainer.phone_number)}</div></td><td>${escapeHtml((trainer.specialization || []).join(", "))}</td><td>${batchText}</td><td><span class="status-pill ${trainer.is_active ? "status-active" : "status-inactive"}">${trainer.is_active ? "Active" : "Inactive"}</span></td><td>${dateLabel(trainer.created_at)}</td><td><div class="d-flex justify-content-end gap-2">${actions}</div></td></tr>`;
        })
        .join(""),
    );
  }

  function openTrainerForm(trainer = null) {
    const form = document.getElementById("trainerForm");
    form.reset();
    $("#trainerFormError").addClass("d-none").text("");
    $("#trainerModalTitle").text(trainer ? "Edit trainer" : "Add trainer");
    $(form.elements.trainer_id).val(trainer?.trainer_id || "");
    [
      "trainer_name",
      "email",
      "phone_number",
      "dob",
      "joining_date",
      "experience",
      "qualification",
      "address",
    ].forEach((field) => {
      if (trainer?.[field] != null)
        $(form.elements[field]).val(String(trainer[field]).slice(0, 10));
    });
    $(form.elements.specialization).val(
      (trainer?.specialization || []).join(", "),
    );
    trainerModal.show();
  }

  async function showTrainerDetails(id) {
    trainerDetailsModal.show();
    $("#trainerDetailsBody").html(
      '<p class="text-muted">Loading trainer details…</p>',
    );
    try {
      const [trainer, batchResponse, sessions] = await Promise.all([
        trainerApi.getById(id),
        batchApi.getByTrainer(id),
        attendanceSessionApi.getByTrainerId(id),
      ]);
      const batches = batchResponse.items || [];
      const batchList = batches.length
        ? `<ul class="mb-0">${batches.map((batch) => `<li>${escapeHtml(batch.batch_name)} · ${dateLabel(batch.start_date)} – ${dateLabel(batch.end_date)} · ${escapeHtml(batch.status)}</li>`).join("")}</ul>`
        : '<p class="text-muted mb-0">No batches assigned.</p>';
      const sessionList = sessions.length
        ? `<ul class="mb-0">${sessions
            .slice(0, 10)
            .map(
              (session) =>
                `<li>${dateLabel(session.session_date)} · ${escapeHtml(session.topic)} · Batch ${session.batch_id} (${escapeHtml(session.status)})</li>`,
            )
            .join("")}</ul>`
        : '<p class="text-muted mb-0">No sessions found.</p>';
      $("#trainerDetailsTitle").text(trainer.trainer_name);
      $("#trainerDetailsBody").html(
        `<div class="row g-3"><div class="col-md-6"><p class="mb-1"><strong>Email</strong></p><p>${escapeHtml(trainer.email)}</p><p class="mb-1"><strong>Phone</strong></p><p>${escapeHtml(trainer.phone_number)}</p><p class="mb-1"><strong>Account status</strong></p><p>${trainer.is_active ? "Active" : "Inactive"}</p><p class="mb-1"><strong>Created</strong></p><p>${dateLabel(trainer.created_at)}</p></div><div class="col-md-6"><p class="mb-1"><strong>Specialization</strong></p><p>${escapeHtml((trainer.specialization || []).join(", "))}</p><p class="mb-1"><strong>Qualification and experience</strong></p><p>${escapeHtml(trainer.qualification)} · ${trainer.experience} years</p><p class="mb-1"><strong>Address</strong></p><p>${escapeHtml(trainer.address)}</p></div><div class="col-12"><h3 class="h6 fw-bold">Assigned batches</h3>${batchList}</div><div class="col-12"><h3 class="h6 fw-bold">Training sessions</h3>${sessionList}</div></div>`,
      );
    } catch (error) {
      $("#trainerDetailsBody").html(
        `<p class="text-danger mb-0">${escapeHtml(apiError(error))}</p>`,
      );
    }
  }

  function renderUpcomingSessions(sessions) {
    const upcoming = sessions
      .filter((session) => String(session.status).toLowerCase() !== "cancelled")
      .sort((a, b) =>
        `${a.session_date} ${a.start_time}`.localeCompare(
          `${b.session_date} ${b.start_time}`,
        ),
      )
      .slice(0, 5);
    if (!upcoming.length) {
      $("#upcomingSessions").html(
        '<p class="text-muted mb-0">No upcoming sessions were found in the latest session page.</p>',
      );
      return;
    }
    $("#upcomingSessions").html(
      `<div class="list-group list-group-flush">${upcoming.map((session) => `<div class="list-group-item px-0"><div class="d-flex justify-content-between gap-3"><div><strong>${escapeHtml(session.topic)}</strong><div class="small text-muted">Batch ${session.batch_id} · ${escapeHtml(session.start_time || "")}${session.end_time ? `–${escapeHtml(session.end_time)}` : ""}</div></div><span class="small text-nowrap">${dateLabel(session.session_date)}</span></div></div>`).join("")}</div>`,
    );
  }

  async function loadEmployees() {
    if (state.loading) return;
    state.loading = true;
    $("#employeeRows").html(
      '<tr><td colspan="5" class="text-center text-muted py-4">Loading employees…</td></tr>',
    );
    $("#employeeCount").text("");
    try {
      let response;
      if (state.query) {
        const params = {
          name: state.query,
          department: state.query,
          email: state.query,
        };
        const results = await Promise.allSettled(
          Object.entries(params).map(async ([key, value]) => {
            const query = { [key]: value };
            const found = await employeeApi.search(query);
            return Array.isArray(found) ? found : [found];
          }),
        );
        const matches = new Map();
        results
          .filter((item) => item.status === "fulfilled")
          .forEach((item) =>
            item.value.forEach((employee) =>
              matches.set(employee.employee_id, employee),
            ),
          );
        const rows = [...matches.values()].filter(
          (employee) => employee.is_active === (state.status === "active"),
        );
        state.total = rows.length;
        response = {
          items: rows.slice(
            state.page * PAGE_SIZE,
            (state.page + 1) * PAGE_SIZE,
          ),
          total: rows.length,
        };
        if (
          !results.some((item) => item.status === "fulfilled") &&
          results.length
        )
          throw results[0].reason;
      } else {
        response =
          state.status === "active"
            ? await employeeApi.getAll({
                skip: state.page * PAGE_SIZE,
                limit: PAGE_SIZE,
              })
            : await employeeApi.getInactive({
                skip: state.page * PAGE_SIZE,
                limit: PAGE_SIZE,
              });
        state.total = response.total;
      }
      renderEmployees(response.items || []);
      $("#employeeCount").text(`${state.total} ${state.status} employees`);
      $("#employeePageLabel").text(
        state.total
          ? `Page ${state.page + 1} of ${Math.ceil(state.total / PAGE_SIZE)}`
          : "",
      );
      $("#employeePrev").prop("disabled", state.page === 0);
      $("#employeeNext").prop(
        "disabled",
        (state.page + 1) * PAGE_SIZE >= state.total,
      );
    } catch (error) {
      $("#employeeRows").html(
        `<tr><td colspan="5" class="text-center text-danger py-4">${escapeHtml(apiError(error))}</td></tr>`,
      );
    } finally {
      state.loading = false;
    }
  }

  function renderEmployees(employees) {
    if (!employees.length) {
      $("#employeeRows").html(
        '<tr><td colspan="5" class="text-center text-muted py-4">No employees match this view.</td></tr>',
      );
      return;
    }
    $("#employeeRows").html(
      employees
        .map((employee) => {
          const encoded = encodeURIComponent(JSON.stringify(employee));
          const actions = employee.is_active
            ? `<button class="btn btn-sm btn-outline-primary" data-action="edit" data-id="${employee.employee_id}" data-employee="${encoded}">Edit</button><button class="btn btn-sm btn-outline-danger" data-action="deactivate" data-id="${employee.employee_id}">Deactivate</button>`
            : `<button class="btn btn-sm btn-outline-primary" data-action="reactivate" data-id="${employee.employee_id}">Reactivate</button>`;
          return `<tr><td><strong>${escapeHtml(employee.full_name)}</strong><div class="small text-muted">${escapeHtml(employee.email)} · #${employee.employee_id}</div></td><td>${escapeHtml(employee.department || "Unassigned")}</td><td>${escapeHtml(employee.phone || "—")}</td><td><span class="status-pill ${employee.is_active ? "status-active" : "status-inactive"}">${employee.is_active ? "Active" : "Inactive"}</span></td><td><div class="d-flex justify-content-end gap-2">${actions}</div></td></tr>`;
        })
        .join(""),
    );
  }

  function openEmployeeForm(employee = null) {
    const form = document.getElementById("employeeForm");
    form.reset();
    clearFormValidation(form);
    $("#employeeFormError").addClass("d-none").text("");
    $("#employeeModalTitle").text(employee ? "Edit employee" : "Add employee");
    $(form.elements.employee_id).val(employee?.employee_id || "");
    [
      "full_name",
      "email",
      "department",
      "phone",
      "date_of_birth",
      "joining_date",
    ].forEach((field) => {
      if (employee?.[field])
        $(form.elements[field]).val(String(employee[field]).slice(0, 10));
    });
    $(form.elements.email).prop("disabled", Boolean(employee));
    modal.show();
  }
}

function initializeEmployee() {
  const state = { offset: 0, total: 0, loading: false };
  void loadEmployeeData();
  $("#refreshEmployee").on("click", () => void loadEmployeeData());
  $("#attendancePrev").on("click", () => {
    if (state.offset > 0) {
      state.offset = Math.max(0, state.offset - PAGE_SIZE);
      void loadAttendance();
    }
  });
  $("#attendanceNext").on("click", () => {
    if (state.offset + PAGE_SIZE < state.total) {
      state.offset += PAGE_SIZE;
      void loadAttendance();
    }
  });

  async function loadEmployeeData() {
    $("#employeeDashboardError").addClass("d-none");
    const outcomes = await Promise.allSettled([
      loadSessions(),
      loadAttendance(),
    ]);
    if (outcomes.some((result) => result.status === "rejected"))
      $("#employeeDashboardError")
        .text(
          "Some learning information could not be loaded. Refresh to try again.",
        )
        .removeClass("d-none");
  }

  async function loadSessions() {
    const response = await attendanceSessionApi.getMine();
    const sessions = Array.isArray(response)
      ? response
      : response.results || [];
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = sessions
      .filter(
        (session) =>
          session.session_date >= today &&
          String(session.status).toLowerCase() !== "cancelled",
      )
      .sort((a, b) =>
        `${a.session_date} ${a.start_time}`.localeCompare(
          `${b.session_date} ${b.start_time}`,
        ),
      );
    $("#employeeUpcomingCount").text(upcoming.length);
    if (!upcoming.length) {
      $("#employeeSessions").html(
        '<p class="text-muted mb-0">No upcoming assigned sessions.</p>',
      );
      return;
    }
    $("#employeeSessions").html(
      `<div class="list-group list-group-flush">${upcoming.map((session) => `<div class="list-group-item px-0"><div class="d-flex justify-content-between gap-3"><div><strong>${escapeHtml(session.topic)}</strong><div class="small text-muted">Batch ${session.batch_id} · ${escapeHtml(session.start_time || "")}${session.end_time ? `–${escapeHtml(session.end_time)}` : ""}</div></div><span class="small text-nowrap">${dateLabel(session.session_date)}</span></div></div>`).join("")}</div>`,
    );
  }

  async function loadAttendance() {
    if (state.loading) return;
    state.loading = true;
    $("#employeeAttendance").html(
      '<tr><td colspan="3" class="text-center text-muted py-3">Loading attendance…</td></tr>',
    );
    try {
      const response = await attendanceRecordApi.getMine({
        limit: PAGE_SIZE,
        offset: state.offset,
      });
      const records = response.results || [];
      state.total = response.summary?.total ?? records.length;
      $("#attendanceTotal").text(records.length);
      $("#attendancePresent").text(
        records.filter((record) =>
          ["present", "late"].includes(String(record.status).toLowerCase()),
        ).length,
      );
      if (!records.length)
        $("#employeeAttendance").html(
          '<tr><td colspan="3" class="text-center text-muted py-3">No attendance records yet.</td></tr>',
        );
      else
        $("#employeeAttendance").html(
          records
            .map(
              (record) =>
                `<tr><td>Session #${record.session_id}</td><td><span class="status-pill status-${escapeHtml(String(record.status).toLowerCase())}">${escapeHtml(record.status)}</span></td><td>${record.marked_at ? new Date(record.marked_at).toLocaleDateString() : "—"}</td></tr>`,
            )
            .join(""),
        );
      $("#attendancePageLabel").text(
        state.total
          ? `Showing ${state.offset + 1}–${Math.min(state.offset + records.length, state.total)} of ${state.total}`
          : "",
      );
      $("#attendancePrev").prop("disabled", state.offset === 0);
      $("#attendanceNext").prop(
        "disabled",
        state.offset + PAGE_SIZE >= state.total,
      );
    } finally {
      state.loading = false;
    }
  }
}

function clearFormValidation(form) {
  $(form)
    .find(":input")
    .removeClass("is-invalid")
    .off("input.validation change.validation")
    .on("input.validation change.validation", function () {
      if (this.checkValidity()) $(this).removeClass("is-invalid");
    });
}

function configureAdminDateConstraints() {
  const today = new Date();
  const isoDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  const yearsAgo = (years) => {
    const date = new Date(today);
    date.setFullYear(date.getFullYear() - years);
    return date;
  };
  const todayText = isoDate(today);
  const employeeDob = document.getElementById("employeeDob");
  const employeeJoining = document.getElementById("employeeJoining");
  const trainerDob = document.getElementById("trainerDob");
  const trainerJoining = document.getElementById("trainerJoiningDate");

  employeeDob.min = isoDate(yearsAgo(65));
  employeeDob.max = isoDate(yearsAgo(18));
  employeeJoining.min = "2000-01-01";
  employeeJoining.max = todayText;
  trainerDob.max = isoDate(yearsAgo(21));
  trainerJoining.max = todayText;

  $(employeeDob).on("change", () => {
    employeeJoining.min = employeeDob.value || "2000-01-01";
  });

  $(trainerDob).on("change", () => {
    trainerJoining.min = trainerDob.value || "";
  });
}

void start();
