import { apiSlice } from "@/app/api/apiSlice";
import { filled } from "@/lib/download";

export const attendanceApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => {
    const read = (urlOf) =>
      builder.query({
        query: ({ id, ...params }) => ({ url: urlOf(id), params: filled(params) }),
        providesTags: ["Attendance"],
      });
    const change = (query) => builder.mutation({ query, invalidatesTags: ["Attendance", "Audit"] });

    return {
      // Without a date: today, as the school's server sees it
      getAttendanceClasses: read(() => "/api/attendance/classes"),
      getAttendanceSheet: read(() => "/api/attendance"),
      saveAttendance: change((body) => ({ url: "/api/attendance", method: "PUT", body })),
      getAttendanceRates: read(() => "/api/attendance/reports/class"),
      getAbsentees: read(() => "/api/attendance/reports/chronic"),
      getStudentAttendance: read((id) => `/api/students/${id}/attendance`),

      getHolidays: read(() => "/api/holidays"),
      createHoliday: change((body) => ({ url: "/api/holidays", method: "POST", body })),
      deleteHoliday: change((id) => ({ url: `/api/holidays/${id}`, method: "DELETE" })),
    };
  },
});

export const {
  useGetAttendanceClassesQuery,
  useGetAttendanceSheetQuery,
  useSaveAttendanceMutation,
  useGetAttendanceRatesQuery,
  useGetAbsenteesQuery,
  useGetStudentAttendanceQuery,
  useGetHolidaysQuery,
  useCreateHolidayMutation,
  useDeleteHolidayMutation,
} = attendanceApiSlice;
