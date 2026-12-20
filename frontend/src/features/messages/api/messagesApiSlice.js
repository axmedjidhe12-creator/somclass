import { apiSlice } from "@/app/api/apiSlice";
import { filled } from "@/lib/download";

export const messagesApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMessageTemplates: builder.query({ query: () => "/api/messages/templates", providesTags: ["Messages"] }),
    saveMessageTemplate: builder.mutation({
      query: ({ key, ...body }) => ({ url: `/api/messages/templates/${key}`, method: "PUT", body }),
      invalidatesTags: ["Messages", "Audit"],
    }),
    // A question, although it is a POST: { name, phone, language, text }
    prepareMessage: builder.query({
      query: (body) => ({ url: "/api/messages/prepare", method: "POST", body }),
      keepUnusedDataFor: 0,
    }),
    logMessage: builder.mutation({
      query: (body) => ({ url: "/api/messages/log", method: "POST", body }),
      invalidatesTags: ["Messages"],
    }),
    getMessageLog: builder.query({
      query: (params) => ({ url: "/api/messages/log", params: filled(params) }),
      providesTags: ["Messages"],
    }),
  }),
});

export const {
  useGetMessageTemplatesQuery,
  useSaveMessageTemplateMutation,
  usePrepareMessageQuery,
  useLogMessageMutation,
  useGetMessageLogQuery,
} = messagesApiSlice;
