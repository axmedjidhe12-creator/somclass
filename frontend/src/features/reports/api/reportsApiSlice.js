import { apiSlice } from "@/app/api/apiSlice";
import { filled } from "@/lib/download";

const FROM = ["Grades", "Attendance", "Students", "Classes", "School"];

export const reportsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getClassCards: builder.query({
      query: (params) => ({ url: "/api/report-cards", params }),
      providesTags: FROM,
    }),
    // Without a term: the latest one with published grades
    getStudentCard: builder.query({
      query: ({ studentId, termId }) => ({ url: `/api/report-cards/${studentId}`, params: filled({ termId }) }),
      providesTags: FROM,
    }),
    saveComments: builder.mutation({
      query: ({ studentId, termId, ...body }) => ({
        url: `/api/report-comments/${studentId}`,
        params: { termId },
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Grades", "Audit"],
    }),
    getClassAnalysis: builder.query({
      query: (params) => ({ url: "/api/reports/class-analysis", params }),
      providesTags: FROM,
    }),
  }),
});

export const {
  useGetClassCardsQuery,
  useGetStudentCardQuery,
  useSaveCommentsMutation,
  useGetClassAnalysisQuery,
} = reportsApiSlice;
