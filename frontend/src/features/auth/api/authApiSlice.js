import { apiSlice, startSession } from "@/app/api/apiSlice";
import { setUser } from "@/features/auth/store/authSlice";

const twoFactor = (name) => (body) => ({ url: `/api/auth/two-factor/${name}`, method: "POST", body });
const keepUser = async (_, { dispatch, queryFulfilled }) => {
  const result = await queryFulfilled.catch(() => null);
  if (result) dispatch(setUser(result.data.user));
};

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
        // Without a session the answer asks for the code of the second step
        if (result?.data.accessToken) dispatch(startSession(result.data));
      },
    }),
    logout: builder.mutation({
      query: () => ({ url: "/api/auth/logout", method: "POST" }),
    }),
    changePassword: builder.mutation({
      query: (body) => ({ url: "/api/auth/change-password", method: "POST", body }),
      onQueryStarted: keepUser,
    }),
    setUpTwoFactor: builder.mutation({ query: twoFactor("setup") }),
    confirmTwoFactor: builder.mutation({ query: twoFactor("confirm"), onQueryStarted: keepUser }),
    newRecoveryCodes: builder.mutation({ query: twoFactor("recovery-codes") }),
    turnOffTwoFactor: builder.mutation({ query: twoFactor("off"), onQueryStarted: keepUser }),
    updateProfile: builder.mutation({
      query: (body) => ({ url: "/api/users/profile", method: "PUT", body }),
      onQueryStarted: keepUser,
      invalidatesTags: ["Users"],
    }),
  }),
});

export const {
  useLoginMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  useSetUpTwoFactorMutation,
  useConfirmTwoFactorMutation,
  useNewRecoveryCodesMutation,
  useTurnOffTwoFactorMutation,
  useUpdateProfileMutation,
} = authApiSlice;
