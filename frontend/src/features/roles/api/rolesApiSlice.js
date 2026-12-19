import { apiSlice } from "@/app/api/apiSlice";

const mutation = (method) => ({
  query: (body) => ({ url: "/api/roles", method, body }),
  invalidatesTags: ["Roles", "Users", "Audit"],
});

export const rolesApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getRoles: builder.query({ query: () => "/api/roles", providesTags: ["Roles"] }),
    getPermissions: builder.query({ query: () => "/api/roles/permissions", providesTags: ["Permissions"] }),
    createRole: builder.mutation(mutation("POST")),
    updateRole: builder.mutation(mutation("PUT")),
    deleteRole: builder.mutation(mutation("DELETE")),
  }),
});

export const {
  useGetRolesQuery,
  useGetPermissionsQuery,
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
} = rolesApiSlice;
