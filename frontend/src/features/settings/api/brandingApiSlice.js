import { apiSlice } from "@/app/api/apiSlice";

export const brandingApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getPublicBranding: builder.query({
      query: () => "/api/branding/public",
      providesTags: ["Branding"],
    }),
    updateBranding: builder.mutation({
      query: (body) => ({ url: "/api/branding", method: "PUT", body }),
      invalidatesTags: ["Branding"],
    }),
  }),
});

export const { useGetPublicBrandingQuery, useUpdateBrandingMutation } = brandingApiSlice;
