import { escapeHtml, formatDate } from "../../utils/formatters.js";

export function renderProfile(employee, userProfile) {
  const rows = [
    ["Employee ID", employee?.employee_id ?? "--"],
    ["Full Name", employee?.full_name || userProfile?.username || "--"],
    ["Email", employee?.email || userProfile?.email || "--"],
    ["Department", employee?.department || "--"],
    ["Phone", employee?.phone || "--"],
    ["Joining Date", formatDate(employee?.joining_date)],
    ["Date of Birth", formatDate(employee?.date_of_birth)],
  ];

  $("#employeeProfileDetails").html(`
    <dl class="row mb-0">
      ${rows
        .map(
          ([label, val]) => `
            <dt class="col-sm-4 text-muted fw-normal small mb-2">${escapeHtml(label)}</dt>
            <dd class="col-sm-8 fw-medium mb-2">${escapeHtml(val)}</dd>
          `
        )
        .join("")}
    </dl>
  `);
}

export function renderDocuments(docResponse) {
  const docs = Array.isArray(docResponse?.documents) ? docResponse.documents : [];
  const $list = $("#employeeDocumentsList");

  if (!docs.length) {
    $list.html('<p class="text-muted mb-0">No documents uploaded yet.</p>');
    return;
  }

  $list.html(
    docs
      .map((doc) => {
        const label =
          doc.document_type === "profile_picture" ? "Profile Picture" : "Resume";
        const fileName = String(doc.file_path || "").split(/[\\/]/).pop() || doc.file_path;
        return `
          <div class="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center gap-2">
            <div>
              <p class="fw-semibold mb-0">${escapeHtml(label)}</p>
              <p class="text-muted small mb-0">${escapeHtml(fileName)}</p>
            </div>
            <span class="text-muted small">${escapeHtml(formatDate(doc.uploaded_at))}</span>
          </div>
        `;
      })
      .join("")
  );
}
