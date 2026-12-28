let assessmentChartInstance = null;

function renderAssessmentChart(pending, submitted, graded, cancelled) {
  const canvas = document.getElementById("assessmentSummaryChart");
  if (!canvas || typeof Chart === "undefined") {
    return;
  }

  if (assessmentChartInstance) {
    assessmentChartInstance.destroy();
  }

  const hasData = pending + submitted + graded + cancelled > 0;
  assessmentChartInstance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: hasData
        ? ["Pending", "Submitted", "Graded", "Cancelled"]
        : ["No Assessments"],
      datasets: [
        {
          data: hasData ? [pending, submitted, graded, cancelled] : [1],
          backgroundColor: hasData
            ? ["#d9b18e", "#a67564", "#723e31", "#adb5bd"]
            : ["#e9ecef"],
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "65%",
      plugins: {
        legend: { display: false },
        tooltip: { enabled: hasData },
      },
    },
  });
}

export function renderAssessmentSummary(assessments) {
  const total = assessments.length;
  const pending = assessments.filter((a) => a.status === "Pending").length;
  const submitted = assessments.filter((a) => a.status === "Submitted").length;
  const graded = assessments.filter((a) => a.status === "Graded").length;
  const cancelled = assessments.filter((a) => a.status === "Cancelled").length;

  $("#statPendingAssessments").text(pending);
  $("#assessmentCountPending").text(pending);
  $("#assessmentCountSubmitted").text(submitted);
  $("#assessmentCountGraded").text(graded);
  $("#assessmentCountTotal").text(total);

  renderAssessmentChart(pending, submitted, graded, cancelled);

  if (!total) {
    $("#assessmentSummaryBadge").text("0 Assigned");
    $("#assessmentSummaryText")
      .removeClass("d-none")
      .text("No assessments assigned yet.");
    return;
  }

  $("#assessmentSummaryBadge").text(`${pending} Pending`);
  $("#assessmentSummaryText").addClass("d-none").text("");
}
