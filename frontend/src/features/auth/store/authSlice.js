import { createSlice } from "@reduxjs/toolkit";
import { setCalendar } from "@/lib/format";

// The access token lives only here, in memory. What survives a reload is an
// httpOnly cookie that scripts cannot read, plus this hint that it may exist.
const SESSION_KEY = "somclass_session";
const LOGIN_PATH_KEY = "somclass_login_path";

// Earlier versions kept the token here.
localStorage.removeItem("somclass_auth");

export const hasSessionHint = () => localStorage.getItem(SESSION_KEY) === "1";
/** The login page this device used last: the school's or the platform's. */
export const lastLoginPath = () =>
  localStorage.getItem(LOGIN_PATH_KEY) === "/platform/login" ? "/platform/login" : "/auth/login";
export { SESSION_KEY };

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: null,
    token: null,
    // "restoring" until we know whether the cookie still holds a session
    status: hasSessionHint() ? "restoring" : "ready",
  },
  reducers: {
    setCredentials: (state, { payload }) => {
      state.user = payload.user;
      state.token = payload.accessToken;
      state.status = "ready";
      setCalendar(payload.user.school?.calendar);
      localStorage.setItem(SESSION_KEY, "1");
      localStorage.setItem(LOGIN_PATH_KEY, payload.user.school ? "/auth/login" : "/platform/login");
    },
    setUser: (state, { payload }) => {
      state.user = payload;
    },
    setStatus: (state, { payload }) => {
      state.status = payload;
    },
    logOut: (state) => {
      state.user = null;
      state.token = null;
      state.status = "ready";
      localStorage.removeItem(SESSION_KEY);
    },
  },
});

export const { setCredentials, setUser, setStatus, logOut } = authSlice.actions;
export default authSlice.reducer;

const NO_PERMISSIONS = [];
export const selectCurrentUser = (state) => state.auth.user;
export const selectCurrentToken = (state) => state.auth.token;
export const selectAuthStatus = (state) => state.auth.status;
export const selectCurrentPermissions = (state) => state.auth.user?.permissions ?? NO_PERMISSIONS;
