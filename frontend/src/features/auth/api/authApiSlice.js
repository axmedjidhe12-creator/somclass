import { apiSlice, startSession } from "@/app/api/apiSlice";
import { setUser } from "@/features/auth/store/authSlice";

export const authApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation({
      query: ({ platform, ...body }) => ({
        url: platform ? "/api/auth/platform/login" : "/api/auth/login",
        method: "POST",
        body,
      }),
      onQueryStarted: async (_, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(startSession(result.data));
      },
    }),
    logout: builder.mutation({
      query: () => ({ url: "/api/auth/logout", method: "POST" }),
    }),
    changePassword: builder.mutation({
      query: (body) => ({ url: "/api/auth/change-password", method: "POST", body }),
      onQueryStarted: async (_, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(setUser(result.data.user));
      },
    }),
    updateProfile: builder.mutation({
      query: (body) => ({ url: "/api/users/profile", method: "PUT", body }),
      onQueryStarted: async (_, { dispatch, queryFulfilled }) => {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(setUser(result.data.user));
      },
      invalidatesTags: ["Users"],
    }),
  }),
});

export const {
  useLoginMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  useUpdateProfileMutation,
} = authApiSlice;
