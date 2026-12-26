import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { env } from "@/config/env";
import { setCredentials, logOut } from "@/features/auth/store/authSlice";
import { setBranding } from "@/features/settings/store/brandingSlice";
import { tagTypes } from "./tagTypes";

const baseQuery = fetchBaseQuery({
  baseUrl: env.apiUrl,
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    // Other sites cannot send this header, so they cannot use our cookie.
    headers.set("X-Requested-With", "XMLHttpRequest");
    const { token, schoolId } = getState().auth;
    if (token) headers.set("authorization", `Bearer ${token}`);
    // Only a Super Admin inside a school has one; the API ignores it for others.
    if (schoolId) headers.set("X-School-Id", String(schoolId));
    return headers;
  },
});

export const startSession = (session) => (dispatch) => {
  dispatch(setCredentials(session));
  if (session.branding) dispatch(setBranding(session.branding));
};

let pending = null;

/**
 * Trades the refresh cookie for a new session. Resolves to "ok", "ended" (the
 * user must sign in) or "offline". Each refresh token works once, so there is
 * never more than one request at a time: not in this tab, nor between tabs.
 */
export function refreshSession(api) {
  pending ??= (async () => {
    const request = () =>
      baseQuery({ url: "/api/auth/refresh", method: "POST" }, { ...api, endpoint: "refresh" }, {});
    const { data, error } = await (navigator.locks
      ? navigator.locks.request("somclass_refresh", request)
      : request());
    if (data) {
      api.dispatch(startSession(data));
      return "ok";
    }
    if (error.status === 401) {
      api.dispatch(logOut());
      return "ended";
    }
    return "offline";
  })().finally(() => {
    pending = null;
  });
  return pending;
}

const baseQueryWithReauth = async (args, api, extraOptions) => {
  const tokenUsed = api.getState().auth.token;
  const result = await baseQuery(args, api, extraOptions);
  if (result.error?.status !== 401 || !tokenUsed) return result;

  // Another request may have renewed the session while this one was waiting.
  const { token } = api.getState().auth;
  const renewed = token && token !== tokenUsed ? "ok" : await refreshSession(api);
  return renewed === "ok" ? baseQuery(args, api, extraOptions) : result;
};

export const apiSlice = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithReauth,
  tagTypes,
  endpoints: () => ({}),
});
