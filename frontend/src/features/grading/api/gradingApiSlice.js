import { apiSlice } from "@/app/api/apiSlice";
import { filled } from "@/lib/download";

const LISTS = { type: "Grades", id: "LISTS" };
const SHEET = { type: "Grades", id: "SHEET" };
// A template is chosen per subject on the page of a class.
const TEMPLATES = { type: "Grades", id: "TEMPLATES" };

export const gradingApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => {
    const change = (query) => builder.mutation({ query, invalidatesTags: ["Grades", "Classes", "Audit"] });
    const post = (url) => change((body) => ({ url, method: "POST", body }));

    return {
      getTemplates: builder.query({ query: () => "/api/grading/templates", providesTags: [TEMPLATES] }),
      createTemplate: post("/api/grading/templates"),
      updateTemplate: change(({ id, ...body }) => ({ url: `/api/grading/templates/${id}`, method: "PATCH", body })),
      deleteTemplate: change((id) => ({ url: `/api/grading/templates/${id}`, method: "DELETE" })),
      makeDefaultTemplate: change((id) => ({ url: `/api/grading/templates/${id}/default`, method: "POST" })),
      getBands: builder.query({ query: () => "/api/grading/bands", providesTags: [TEMPLATES, "School"] }),
      saveBands: change((bands) => ({ url: "/api/grading/bands", method: "PUT", body: { bands } })),

      // Without a term: the current one
      getGradeSheets: builder.query({
        query: (params) => ({ url: "/api/grades/status", params: filled(params) }),
        providesTags: [LISTS],
      }),
      getGradeSheet: builder.query({
        query: (params) => ({ url: "/api/grades/sheet", params: filled(params) }),
        providesTags: [SHEET],
      }),
      // Saved every few seconds while typing. The open sheet takes over the saved
      // scores itself, so it is not loaded again each time.
      saveScores: builder.mutation({
        query: (body) => ({ url: "/api/grades/sheet", method: "PUT", body }),
        invalidatesTags: [LISTS, TEMPLATES, "Audit"],
      }),
      submitGrades: post("/api/grades/submit"),
      returnGrades: post("/api/grades/return"),
      unlockGrades: post("/api/grades/unlock"),
      publishGrades: change(({ termId, ...body }) => ({ url: `/api/terms/${termId}/publish`, method: "POST", body })),

      getStudentGrades: builder.query({
        query: ({ id, ...params }) => ({ url: `/api/students/${id}/grades`, params: filled(params) }),
        providesTags: [LISTS],
      }),
    };
  },
});

export const {
  useGetTemplatesQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
  useMakeDefaultTemplateMutation,
  useGetBandsQuery,
  useSaveBandsMutation,
  useGetGradeSheetsQuery,
  useGetGradeSheetQuery,
  useSaveScoresMutation,
  useSubmitGradesMutation,
  useReturnGradesMutation,
  useUnlockGradesMutation,
  usePublishGradesMutation,
  useGetStudentGradesQuery,
} = gradingApiSlice;
