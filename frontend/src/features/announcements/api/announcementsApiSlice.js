import { apiSlice } from "@/app/api/apiSlice";

const BASE = "/api/announcements";
const CHANGED = ["Announcements", "Audit"];

export const announcementsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // For the signed-in user; with `all` also past and coming ones, to manage them
    getAnnouncements: builder.query({
      query: ({ all } = {}) => ({ url: BASE, params: all ? { all: 1 } : {} }),
      providesTags: ["Announcements"],
    }),
    createAnnouncement: builder.mutation({
      query: (body) => ({ url: BASE, method: "POST", body }),
      invalidatesTags: CHANGED,
    }),
    updateAnnouncement: builder.mutation({
      query: ({ id, ...body }) => ({ url: `${BASE}/${id}`, method: "PUT", body }),
      invalidatesTags: CHANGED,
    }),
    deleteAnnouncement: builder.mutation({
      query: (id) => ({ url: `${BASE}/${id}`, method: "DELETE" }),
      invalidatesTags: CHANGED,
    }),
  }),
});

export const {
  useGetAnnouncementsQuery,
  useCreateAnnouncementMutation,
  useUpdateAnnouncementMutation,
  useDeleteAnnouncementMutation,
} = announcementsApiSlice;
