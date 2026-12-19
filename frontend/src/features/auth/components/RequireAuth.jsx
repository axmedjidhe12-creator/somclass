import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import {
  lastLoginPath,
  selectAuthStatus,
  selectCurrentUser,
} from "@/features/auth/store/authSlice";
import AuthStatus from "./AuthStatus";

const CHANGE_PASSWORD_PATH = "/auth/change-password";

export default function RequireAuth() {
  const status = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);
  const location = useLocation();

  if (status !== "ready") return <AuthStatus status={status} />;
  if (!user) return <Navigate to={lastLoginPath()} state={{ from: location.pathname }} replace />;

  // The API refuses everything else until the temporary password is replaced.
  if (user.must_change_password && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  }
  return <Outlet />;
}
