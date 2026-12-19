import { apiSlice } from "@/app/api/apiSlice";

const BASE = "/api/platform/schools";
const CHANGED = ["Schools", "Audit", "Dashboard"];

export const schoolsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // Every school: Super Admin only
    getSchools: builder.query({ query: () => BASE, providesTags: ["Schools"] }),
    getSchool: builder.query({ query: (id) => `${BASE}/${id}`, providesTags: ["Schools"] }),
    createSchool: builder.mutation({
      query: (body) => ({ url: BASE, method: "POST", body }),
      invalidatesTags: CHANGED,
    }),
    updateSchool: builder.mutation({
      query: ({ id, ...body }) => ({ url: `${BASE}/${id}`, method: "PATCH", body }),
      invalidatesTags: CHANGED,
    }),
    suspendSchool: builder.mutation({
      query: ({ id, reason }) => ({ url: `${BASE}/${id}/suspend`, method: "POST", body: { reason } }),
      invalidatesTags: CHANGED,
    }),
    activateSchool: builder.mutation({
      query: (id) => ({ url: `${BASE}/${id}/activate`, method: "POST" }),
      invalidatesTags: CHANGED,
    }),
    resetAdminPassword: builder.mutation({
      query: ({ id, userId }) => ({ url: `${BASE}/${id}/reset-admin-password`, method: "POST", body: { userId } }),
      invalidatesTags: ["Audit"],
    }),

    // The signed-in user's own school
    getOwnSchool: builder.query({ query: () => "/api/school", providesTags: ["School"] }),
    updateOwnSchool: builder.mutation({
      query: (body) => ({ url: "/api/school", method: "PATCH", body }),
      invalidatesTags: ["School", "Attendance", "Grades", "Audit"],
    }),
  }),
});

export const {
  useGetSchoolsQuery,
  useGetSchoolQuery,
  useCreateSchoolMutation,
  useUpdateSchoolMutation,
  useSuspendSchoolMutation,
  useActivateSchoolMutation,
  useResetAdminPasswordMutation,
  useGetOwnSchoolQuery,
  useUpdateOwnSchoolMutation,
} = schoolsApiSlice;
