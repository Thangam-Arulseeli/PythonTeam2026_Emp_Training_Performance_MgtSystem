import trainerApi from "../../api/trainer/trainer_api.js";
import { guardDashboard, logout } from "../../utils/auth_guard.js";
import { getApiErrorMessage, showApiError } from "../../utils/error_handler.js";
import { loadOverview } from "./overview.js";
import { getInitials, renderTrainerProfile, showProfileError } from "./profile.js";
import { setTrainerInfo, trainerState } from "./state.js";
import {
  initTraineesSection,
  populateTraineesBatchDropdown,
} from "./trainees.js";
import { loadNavbarUserName } from "../../utils/profile.js";

const $navLinks = $(".trainer-nav [data-section-target]");
const $sectionTriggers = $("[data-section-target]");
const $sections = $(".dashboard-section");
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

// Wire up sidebar navigation and in-page section triggers without reloading.
function setupNavigation() {
  $sectionTriggers.on("click", function () {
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

// Load the trainer's own profile and display their name, avatar, and profile section.
async function loadTrainerProfile() {
  try {
    const trainer = await trainerApi.getMe();
    setTrainerInfo(trainer);
    await loadNavbarUserName({
      profile: { role: "trainer" },
      trainer,
      selector: "#trainerNameDisplay",
    });
    $("#trainerAvatarInitials").text(getInitials(trainerState.trainer_name));
    renderTrainerProfile();
  } catch (xhr) {
    showProfileError(getApiErrorMessage(xhr));
    await showApiError(xhr);
  }
}

// Guard the page for the trainer role, then initialize Overview, Trainees, and Profile.
async function initTrainerDashboard() {
  setupNavigation();
  setupLogout();
  initTraineesSection();

  const allowed = await guardDashboard("trainer");
  if (!allowed) {
    return;
  }

  await loadTrainerProfile();
  await loadOverview({
    onBatchesLoaded: () => populateTraineesBatchDropdown(),
  });
}

void initTrainerDashboard();
