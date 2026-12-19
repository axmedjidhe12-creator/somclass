/** True if the user holds ANY of the required permissions, or none is required. */
export function hasPermission(userPermissions = [], requiredPermissions = []) {
  if (!requiredPermissions.length) return true;
  return requiredPermissions.some((permission) => userPermissions.includes(permission));
}
