import performanceApi from "../../api/evaluation/performance_api.js";

let performanceChartInstance = null;

function renderPerformanceChart(evaluation) {
  const canvas = document.getElementById("performanceSummaryChart");
  if (!canvas || typeof Chart === "undefined") {
    return;
  }

  if (performanceChartInstance) {
    performanceChartInstance.destroy();
  }

  const values = evaluation
    ? [
        Number(evaluation.assessment_score_pct ?? 0),
        Number(evaluation.attendance_pct ?? 0),
        Number(evaluation.communication_score ?? 0),
        Number(evaluation.behaviour_score ?? 0),
        Number(evaluation.teamwork_score ?? 0),
      ]
    : [0, 0, 0, 0, 0];

  performanceChartInstance = new Chart(canvas, {
    type: "bar",
    data: {
      labels: ["Assessment", "Attendance", "Comm.", "Behaviour", "Teamwork"],
      datasets: [
        {
          data: values,
          backgroundColor: "#723e31",
          borderRadius: 4,
          barThickness: 14,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { min: 0, max: 100, ticks: { stepSize: 50, font: { size: 10 } } },
        y: { ticks: { font: { size: 11 } }, grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
      },
    },
  });
}

export async function loadPerformanceSummary(enrollments) {
  if (!enrollments.length) {
    $("#statLatestGrade").text("--");
    $("#performanceSummaryBadge").text("No Enrollments");
    $("#performanceScoreValue").text("--");
    $("#performanceGradeText").text("Grade: --");
    $("#performanceSummaryText").text("Enroll in a batch to receive evaluations.");
    renderPerformanceChart(null);
    return;
  }

  const results = await Promise.allSettled(
    enrollments.map((item) => performanceApi.getByEnrollmentId(item.enrollment_id))
  );

  const evaluations = results
    .filter((res) => res.status === "fulfilled" && res.value)
    .map((res) => res.value);

  if (!evaluations.length) {
    $("#statLatestGrade").text("--");
    $("#performanceSummaryBadge").text("Not Evaluated");
    $("#performanceScoreValue").text("--");
    $("#performanceGradeText").text("Grade: --");
    $("#performanceSummaryText").text("No evaluation published yet.");
    renderPerformanceChart(null);
    return;
  }

  evaluations.sort(
    (a, b) => new Date(b.evaluated_at || b.created_at) - new Date(a.evaluated_at || a.created_at)
  );
  const latest = evaluations[0];

  $("#statLatestGrade").text(latest.grade || "--");
  $("#performanceSummaryBadge").text(latest.is_certified ? "Certified" : "Evaluated");
  $("#performanceScoreValue").text(`${latest.final_score}%`);
  $("#performanceGradeText").text(`Grade: ${latest.grade || "--"}`);
  $("#performanceSummaryText").text(
    latest.feedback ? `"${latest.feedback}"` : "Evaluation completed."
  );
  renderPerformanceChart(latest);
}
