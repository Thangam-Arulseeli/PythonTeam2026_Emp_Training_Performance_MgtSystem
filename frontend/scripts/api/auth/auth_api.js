import BaseAPI from "../core/base_api.js";

class AuthAPI extends BaseAPI 
{
  constructor() {
    super("/auth");
  }

  register(userData) {
    return this.post("/register", userData);
  }

  login(username, password) {
    const formData = new URLSearchParams({ username, password });
    return this.post("/login", formData);
  }

  refresh(refreshToken) {
    return this.post("/refresh", { refresh_token: refreshToken });
  }

  logout(refreshToken) {
    return this.post("/logout", { refresh_token: refreshToken });
  }

  getProfile() {
    return this.get("/me");
  }
}

const authApi = new AuthAPI();
export default authApi;

