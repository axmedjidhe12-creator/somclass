import { useSelector } from "react-redux";
import { selectCurrentPermissions, selectCurrentUser } from "@/features/auth/store/authSlice";
import { hasPermission } from "@/utils/permissions";

export function usePermissions() {
  const permissions = useSelector(selectCurrentPermissions);
  const roleKey = useSelector(selectCurrentUser)?.role_key;

  return {
    permissions,
    // Only the Super Admin shapes roles and grants anything; everyone else,
    // the School Admin included, only what they hold. The API does the same.
    isSuperAdmin: roleKey === "super_admin",
    canAccess: (required = []) => hasPermission(permissions, required),
  };
}
