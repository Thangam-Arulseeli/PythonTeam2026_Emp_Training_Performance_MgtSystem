import trainerApi from "../../api/trainer/trainer_local_api.js";
import { guardDashboard, logout } from "../../utils/auth_guard.js";
import { showApiError } from "../../utils/error_handler.js";
import { initAttendanceSection, loadMySessions, populateAttendanceBatchDropdown } from "./attendance.js";
import { initBatchesSection, loadMyBatches } from "./batches.js";
import { setTrainerInfo, trainerState } from "./state.js";
import {
  initTraineesSection,
  populateTraineesBatchDropdown,
  selectBatchAndLoadTrainees,
} from "./trainees.js";

const $navLinks = $("[data-section-target]");
const $sections = $(".dashboard-section");
const $trainerNameDisplay = $("#trainerNameDisplay");
const $logoutButton = $("[data-logout]");
const sidebarElement = document.getElementById("trainerSidebar");

// Show the selected dashboard section and highlight its sidebar link.
export function showSection(sectionId) {
  $sections.addClass("d-none");
  $(`#${sectionId}`).removeClass("d-none");

  $navLinks.removeClass("active");
  $navLinks.filter(`[data-section-target="${sectionId}"]`).addClass("active");

  if (sidebarElement) {
    const offcanvas = bootstrap.Offcanvas.getInstance(sidebarElement);
    if (offcanvas) {
      offcanvas.hide();
    }
  }
}

// Wire up sidebar navigation clicks without reloading the page.
function setupNavigation() {
  $navLinks.on("click", function () {
    const targetId = $(this).data("section-target");
    if (targetId) {
      showSection(targetId);
    }
  });
}

// Wire up the log out button with a loading spinner while logging out.
function setupLogout() {
  $logoutButton.on("click", async function () {
    const $button = $(this);
    $button.prop("disabled", true);
    $button.find(".spinner-border").removeClass("d-none");
    await logout();
  });
}

// Load the trainer's own profile and display their name in the top navbar.
async function loadTrainerProfile() {
  try {
    const trainer = await trainerApi.getMe();
    setTrainerInfo(trainer);
    $trainerNameDisplay.text(trainerState.trainer_name || "Trainer");
  } catch (xhr) {
    await showApiError(xhr);
  }
}

// Guard the page for the trainer role, then initialize the dashboard sections.
async function initTrainerDashboard() {
  setupNavigation();
  setupLogout();

  initTraineesSection();
  initAttendanceSection();
  initBatchesSection({
    onBatchesLoaded: () => {
      populateTraineesBatchDropdown();
      populateAttendanceBatchDropdown();
    },
    onViewTrainees: (batchId) => {
      showSection("section-trainees");
      selectBatchAndLoadTrainees(batchId);
    },
  });

  const allowed = await guardDashboard("trainer");
  if (!allowed) {
    return;
  }

  await loadTrainerProfile();
  await Promise.all([loadMyBatches(), loadMySessions()]);
}

void initTrainerDashboard();
