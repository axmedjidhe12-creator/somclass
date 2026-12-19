import { apiSlice } from "@/app/api/apiSlice";
import { filled } from "@/lib/download";

const CHANGED = ["Years", "Classes", "Subjects", "Students", "Fees", "Attendance", "Grades", "Dashboard", "Audit"];

export const academicsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => {
    const list = (url, tag) => builder.query({ query: () => url, providesTags: [tag] });
    const mutation = (query) => builder.mutation({ query, invalidatesTags: CHANGED });
    const create = (url) => mutation((body) => ({ url, method: "POST", body }));
    const update = (url) => mutation(({ id, ...body }) => ({ url: `${url}/${id}`, method: "PATCH", body }));
    const remove = (url) => mutation((id) => ({ url: `${url}/${id}`, method: "DELETE" }));

    return {
      getYears: list("/api/academic-years", "Years"),
      createYear: create("/api/academic-years"),
      updateYear: update("/api/academic-years"),
      deleteYear: remove("/api/academic-years"),
      activateYear: mutation((id) => ({ url: `/api/academic-years/${id}/activate`, method: "POST" })),
      copyYear: mutation(({ id, ...body }) => ({
        url: `/api/academic-years/${id}/copy-structure`,
        method: "POST",
        body,
      })),

      createTerm: mutation(({ yearId, ...body }) => ({
        url: `/api/academic-years/${yearId}/terms`,
        method: "POST",
        body,
      })),
      updateTerm: update("/api/terms"),
      deleteTerm: remove("/api/terms"),
      setCurrentTerm: mutation((id) => ({ url: `/api/terms/${id}/set-current`, method: "POST" })),

      getSubjects: list("/api/subjects", "Subjects"),
      createSubject: create("/api/subjects"),
      updateSubject: update("/api/subjects"),
      deleteSubject: remove("/api/subjects"),

      // Without a year: the classes of the active year
      getClasses: builder.query({
        query: ({ yearId } = {}) => ({ url: "/api/classes", params: filled({ yearId }) }),
        providesTags: ["Classes"],
      }),
      getClass: builder.query({ query: (id) => `/api/classes/${id}`, providesTags: ["Classes"] }),
      getTeachers: builder.query({ query: () => "/api/classes/teachers", providesTags: ["Users"] }),
      createClass: create("/api/classes"),
      updateClass: update("/api/classes"),
      deleteClass: remove("/api/classes"),
      addClassSubjects: mutation(({ classId, ...body }) => ({
        url: `/api/classes/${classId}/subjects`,
        method: "POST",
        body,
      })),
      assignTeacher: update("/api/class-subjects"),
      removeClassSubject: remove("/api/class-subjects"),
    };
  },
});

export const {
  useGetYearsQuery,
  useCreateYearMutation,
  useUpdateYearMutation,
  useDeleteYearMutation,
  useActivateYearMutation,
  useCopyYearMutation,
  useCreateTermMutation,
  useUpdateTermMutation,
  useDeleteTermMutation,
  useSetCurrentTermMutation,
  useGetSubjectsQuery,
  useCreateSubjectMutation,
  useUpdateSubjectMutation,
  useDeleteSubjectMutation,
  useGetClassesQuery,
  useGetClassQuery,
  useGetTeachersQuery,
  useCreateClassMutation,
  useUpdateClassMutation,
  useDeleteClassMutation,
  useAddClassSubjectsMutation,
  useAssignTeacherMutation,
  useRemoveClassSubjectMutation,
} = academicsApiSlice;
