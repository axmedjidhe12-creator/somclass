import { apiSlice } from "@/app/api/apiSlice";
import { filled, saveAs } from "@/lib/download";

const CHANGED = ["Students", "Parents", "Classes", "Users", "Fees", "Attendance", "Grades", "Dashboard", "Audit"];

export const studentsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => {
    const mutation = (query) => builder.mutation({ query, invalidatesTags: CHANGED });
    const post = (urlOf) => mutation(({ id, ...body }) => ({ url: urlOf(id), method: "POST", body }));
    const page = (url, tag) =>
      builder.query({ query: (filters) => ({ url, params: filled(filters) }), providesTags: [tag] });

    return {
      getStudents: page("/api/students", "Students"),
      getStudent: builder.query({ query: (id) => `/api/students/${id}`, providesTags: ["Students"] }),
      // FormData, because of the photo
      createStudent: mutation((body) => ({ url: "/api/students", method: "POST", body })),
      updateStudent: mutation(({ id, body }) => ({ url: `/api/students/${id}`, method: "PATCH", body })),
      deleteStudent: mutation((id) => ({ url: `/api/students/${id}`, method: "DELETE" })),
      setStudentStatus: post((id) => `/api/students/${id}/status`),
      transferStudent: post((id) => `/api/students/${id}/transfer-class`),
      issueStudentLogin: post((id) => `/api/students/${id}/login`),
      exportStudents: builder.mutation({
        query: (filters) => ({
          url: "/api/students/export",
          params: filled(filters),
          responseHandler: saveAs("somclass-students.xlsx"),
        }),
        invalidatesTags: ["Audit"],
      }),

      addParent: post((id) => `/api/students/${id}/parents`),
      updateParentLink: mutation(({ id, parentId, ...body }) => ({
        url: `/api/students/${id}/parents/${parentId}`,
        method: "PATCH",
        body,
      })),
      removeParent: mutation(({ id, parentId }) => ({
        url: `/api/students/${id}/parents/${parentId}`,
        method: "DELETE",
      })),

      getParents: page("/api/parents", "Parents"),
      getParent: builder.query({ query: (id) => `/api/parents/${id}`, providesTags: ["Parents"] }),
      updateParent: mutation(({ id, ...body }) => ({ url: `/api/parents/${id}`, method: "PATCH", body })),
      deleteParent: mutation((id) => ({ url: `/api/parents/${id}`, method: "DELETE" })),
      issueParentLogin: post((id) => `/api/parents/${id}/login`),

      downloadTemplate: builder.mutation({
        query: (lang) => ({
          url: "/api/imports/students/template",
          params: { lang },
          responseHandler: saveAs("somclass-students.xlsx"),
        }),
      }),
      checkImport: builder.mutation({
        query: (body) => ({ url: "/api/imports/students/validate", method: "POST", body }),
      }),
      commitImport: mutation((id) => ({ url: `/api/imports/${id}/commit`, method: "POST" })),
      promoteStudents: mutation((body) => ({ url: "/api/promotions", method: "POST", body })),
    };
  },
});

export const {
  useGetStudentsQuery,
  useGetStudentQuery,
  useCreateStudentMutation,
  useUpdateStudentMutation,
  useDeleteStudentMutation,
  useSetStudentStatusMutation,
  useTransferStudentMutation,
  useIssueStudentLoginMutation,
  useExportStudentsMutation,
  useAddParentMutation,
  useUpdateParentLinkMutation,
  useRemoveParentMutation,
  useGetParentsQuery,
  useGetParentQuery,
  useUpdateParentMutation,
  useDeleteParentMutation,
  useIssueParentLoginMutation,
  useDownloadTemplateMutation,
  useCheckImportMutation,
  useCommitImportMutation,
  usePromoteStudentsMutation,
} = studentsApiSlice;
