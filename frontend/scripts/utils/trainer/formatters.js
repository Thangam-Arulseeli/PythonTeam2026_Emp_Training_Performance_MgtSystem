// Escape HTML special characters before inserting dynamic text into templates.
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Format an ISO date or datetime string into a readable short date.
export function formatDate(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Return a soft Bootstrap badge for batch completion status.
export function renderBatchStatusBadge(status) {
  const isCompleted = status === "Completed";
  const badgeClass = isCompleted
    ? "bg-success-subtle text-success-emphasis border border-success-subtle"
    : "bg-warning-subtle text-warning-emphasis border border-warning-subtle";
  return `<span class="badge rounded-pill ${badgeClass}">${escapeHtml(status || "Unknown")}</span>`;
}

// Return a soft Bootstrap badge for batch active/inactive state.
export function renderActiveBadge(isActive) {
  const badgeClass = isActive
    ? "bg-success-subtle text-success-emphasis border border-success-subtle"
    : "bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle";
  const label = isActive ? "Active" : "Inactive";
  return `<span class="badge rounded-pill ${badgeClass}">${label}</span>`;
}

// Return a soft Bootstrap badge for trainee enrollment status.
export function renderEnrollmentStatusBadge(status) {
  const badgeMap = {
    Enrolled: "bg-success-subtle text-success-emphasis border border-success-subtle",
    Completed: "bg-success-subtle text-success-emphasis border border-success-subtle",
    Paused: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    Cancelled: "bg-danger-subtle text-danger-emphasis border border-danger-subtle",
  };
  const badgeClass =
    badgeMap[status] || "bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle";
  return `<span class="badge rounded-pill ${badgeClass}">${escapeHtml(status || "Unknown")}</span>`;
}

// Format a time string (HH:MM:SS or HH:MM) to HH:MM.
export function formatTime(value) {
  if (!value) {
    return "-";
  }
  return String(value).slice(0, 5);
}

// Return a soft Bootstrap badge for attendance session status.
export function renderSessionStatusBadge(status) {
  const badgeMap = {
    scheduled: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
    completed: "bg-success-subtle text-success-emphasis border border-success-subtle",
    cancelled: "bg-danger-subtle text-danger-emphasis border border-danger-subtle",
  };
  const badgeClass =
    badgeMap[status] || "bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle";
  return `<span class="badge rounded-pill ${badgeClass} text-capitalize">${escapeHtml(status || "Unknown")}</span>`;
}
