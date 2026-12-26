import { useGetPermissionsQuery } from "@/features/roles/api/rolesApiSlice";
import { usePermissions } from "@/hooks/usePermissions";

/** Grouped permissions this user may give to a role or to another user. */
export function useGrantablePermissions() {
  const { data = [] } = useGetPermissionsQuery();
  const { isSuperAdmin, permissions: own } = usePermissions();

  return data
    .map((group) => ({
      ...group,
      permissions: group.permissions.filter(({ permission }) => isSuperAdmin || own.includes(permission)),
    }))
    .filter((group) => group.permissions.length);
}
