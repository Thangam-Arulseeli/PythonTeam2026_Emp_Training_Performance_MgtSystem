import {
  escapeHtml,
  formatDate,
  renderActiveBadge,
} from "../../utils/trainer/formatters.js";
import { trainerState } from "./state.js";

// Build 1-2 uppercase initials from the trainer's full name.
export function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) {
    return "TR";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// Show the profile error state when loading trainer details fails.
export function showProfileError(message = "Unable to load your profile details.") {
  $("#profileLoading").addClass("d-none");
  $("#profileContent").addClass("d-none");
  $("#profileErrorText").text(message);
  $("#profileError").removeClass("d-none");
}

// Render the logged-in trainer's header card and 2-column details card.
export function renderTrainerProfile() {
  const trainer = trainerState.trainer;
  if (!trainer) {
    return;
  }

  $("#profileLoading").addClass("d-none");
  $("#profileError").addClass("d-none");
  $("#profileContent").removeClass("d-none");

  const initials = getInitials(trainer.trainer_name);
  $("#profileAvatar").text(initials);
  $("#profileName").text(trainer.trainer_name || "-");
  $("#profileEmail").text(trainer.email || "-");
  $("#profileStatusBadge").html(renderActiveBadge(trainer.is_active));

  $("#profilePhone").text(trainer.phone_number || "-");
  $("#profileQualification").text(trainer.qualification || "-");
  $("#profileExperience").text(
    trainer.experience != null ? `${trainer.experience} years` : "-"
  );
  $("#profileJoiningDate").text(formatDate(trainer.joining_date));
  $("#profileDob").text(formatDate(trainer.dob));
  $("#profileAddress").text(trainer.address || "-");

  const specs = Array.isArray(trainer.specialization) ? trainer.specialization : [];
  const $specsContainer = $("#profileSpecializations");
  if (specs.length) {
    $specsContainer.html(
      specs
        .map(
          (item) =>
            `<span class="badge rounded-pill specialization-pill">${escapeHtml(item)}</span>`
        )
        .join("")
    );
  } else {
    $specsContainer.html('<span class="text-muted small">None listed</span>');
  }

  const resume = trainer.resume;
  if (resume && (resume.file_name || resume.uploaded_at)) {
    const label = resume.file_name
      ? `${resume.file_name}${resume.uploaded_at ? ` (Uploaded ${formatDate(resume.uploaded_at)})` : ""}`
      : `Uploaded ${formatDate(resume.uploaded_at)}`;
    $("#profileResume").text(label);
  } else {
    $("#profileResume").text("No resume uploaded");
  }
}
