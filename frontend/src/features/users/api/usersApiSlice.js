import { apiSlice } from "@/app/api/apiSlice";

const CHANGED = ["Users", "Roles", "Audit", "Dashboard"];
const action = (name) => ({
  query: (id) => ({ url: `/api/users/${id}/${name}`, method: "POST" }),
  invalidatesTags: CHANGED,
});

export const usersApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getUsers: builder.query({ query: () => "/api/users", providesTags: ["Users"] }),
    getUser: builder.query({ query: (id) => `/api/users/${id}`, providesTags: ["Users"] }),
    createUser: builder.mutation({
      query: (body) => ({ url: "/api/users", method: "POST", body }),
      invalidatesTags: CHANGED,
    }),
    updateUser: builder.mutation({
      query: (body) => ({ url: "/api/users", method: "PUT", body }),
      invalidatesTags: CHANGED,
    }),
    activateUser: builder.mutation(action("activate")),
    deactivateUser: builder.mutation(action("deactivate")),
    resetUserPassword: builder.mutation(action("reset-password")),
  }),
});

export const {
  useGetUsersQuery,
  useGetUserQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useActivateUserMutation,
  useDeactivateUserMutation,
  useResetUserPasswordMutation,
} = usersApiSlice;
