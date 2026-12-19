import { useSelector } from "react-redux";
import { selectCurrentPermissions, selectCurrentUser } from "@/features/auth/store/authSlice";
import { hasPermission } from "@/utils/permissions";

export function usePermissions() {
  const permissions = useSelector(selectCurrentPermissions);
  const roleKey = useSelector(selectCurrentUser)?.role_key;

  return {
    permissions,
    // Administrators may grant anything in their school; other staff only
    // what they hold themselves. The API enforces the same rule.
    isAdmin: roleKey === "super_admin" || roleKey === "school_admin",
    canAccess: (required = []) => hasPermission(permissions, required),
  };
}
