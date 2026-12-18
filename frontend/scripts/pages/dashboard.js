import { guardDashboard, logout } from "../utils/auth_guard.js";

void guardDashboard(document.body.dataset.role);
$("[data-logout]").on("click", () => void logout());
