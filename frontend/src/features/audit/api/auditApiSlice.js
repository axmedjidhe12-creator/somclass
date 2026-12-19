import { apiSlice } from "@/app/api/apiSlice";

export const auditApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getAuditLog: builder.query({
      query: (filters) => ({
        url: "/api/audit",
        params: Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
      }),
      providesTags: ["Audit"],
    }),
  }),
});

export const { useGetAuditLogQuery } = auditApiSlice;
