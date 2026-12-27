import { createSlice } from "@reduxjs/toolkit";
import { setCalendar } from "@/lib/format";

// The access token lives only here, in memory. What survives a reload is an
// httpOnly cookie that scripts cannot read, plus this hint that it may exist.
const SESSION_KEY = "somclass_session";
const LOGIN_PATH_KEY = "somclass_login_path";

// Earlier versions kept the token here.
localStorage.removeItem("somclass_auth");

// The school a Super Admin has entered, for this tab only. The API reads it
// from the X-School-Id header; see enterSchool and leaveSchool.
const ENTERED_KEY = "somclass_entered_school";
const enteredSchoolId = () => Number(sessionStorage.getItem(ENTERED_KEY)) || null;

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
    schoolId: enteredSchoolId(),
    // "restoring" until we know whether the cookie still holds a session
    status: hasSessionHint() ? "restoring" : "ready",
  },
  reducers: {
    setCredentials: (state, { payload }) => {
      const { user } = payload;
      state.user = user;
      state.token = payload.accessToken;
      state.status = "ready";
      // The API decides: a school that is gone sends the Super Admin back.
      state.schoolId = user.entered_school ? user.school.id : null;
      if (!state.schoolId) sessionStorage.removeItem(ENTERED_KEY);
      setCalendar(user.school?.calendar);
      localStorage.setItem(SESSION_KEY, "1");
      const ownSchool = user.school && !user.entered_school;
      localStorage.setItem(LOGIN_PATH_KEY, ownSchool ? "/auth/login" : "/platform/login");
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
      state.schoolId = null;
      state.status = "ready";
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(ENTERED_KEY);
    },
  },
});

/**
 * Takes a Super Admin into a school, or back to the platform with null. The
 * page loads again, so nothing from the other place stays on screen or in
 * the cache; the session comes back from the refresh cookie.
 */
export function switchSchool(schoolId, path) {
  if (schoolId) sessionStorage.setItem(ENTERED_KEY, String(schoolId));
  else sessionStorage.removeItem(ENTERED_KEY);
  window.location.assign(path);
}

export const { setCredentials, setUser, setStatus, logOut } = authSlice.actions;
export default authSlice.reducer;

const NO_PERMISSIONS = [];
/** What the API still asks of this account before it opens anything: a page, or null. */
export const setupPath = (user) => {
  if (user?.must_change_password) return "/auth/change-password";
  return user?.two_factor?.required && !user.two_factor.enabled ? "/auth/two-factor" : null;
};
export const selectCurrentUser = (state) => state.auth.user;
export const selectCurrentToken = (state) => state.auth.token;
export const selectEnteredSchoolId = (state) => state.auth.schoolId;
export const selectAuthStatus = (state) => state.auth.status;
export const selectCurrentPermissions = (state) => state.auth.user?.permissions ?? NO_PERMISSIONS;
