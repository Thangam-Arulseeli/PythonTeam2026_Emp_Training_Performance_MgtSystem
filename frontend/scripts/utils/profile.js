import authApi from "../api/auth/auth_api.js";
import employeeApi from "../api/employee/employee_api.js";
import trainerApi from "../api/trainer/trainer_api.js";

function capitalizeFirstLetter(value) {
  const name = String(value || "").trim();
  return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : "User";
}

export async function loadNavbarUserName({
  profile = null,
  employee = null,
  trainer = null,
  selector = "[data-navbar-user-name]",
} = {}) {
  const userProfile = profile || (await authApi.getProfile());
  const role = String(userProfile.role || document.body.dataset.role || "").toLowerCase();
  const roleName = role ? role.charAt(0).toUpperCase() + role.slice(1) : "User";
  let displayName = capitalizeFirstLetter(
    userProfile.username || userProfile.email || roleName,
  );
  $(selector).text(displayName);

  if (role === "employee") {
    if (!employee && userProfile.email) {
      const result = await employeeApi.search({ email: userProfile.email });
      employee = Array.isArray(result) ? result[0] : result;
    }
    displayName = capitalizeFirstLetter(employee?.full_name || displayName);
  } 
  else if (role === "trainer") {
    trainer = trainer || (await trainerApi.getMe());
    displayName = capitalizeFirstLetter(trainer?.trainer_name || displayName);
  }

  $(selector).text(displayName);
  return { profile: userProfile, employee, trainer, displayName };
}
