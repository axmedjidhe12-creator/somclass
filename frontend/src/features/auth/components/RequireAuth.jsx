import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import {
  lastLoginPath,
  selectAuthStatus,
  selectCurrentUser,
  setupPath,
} from "@/features/auth/store/authSlice";
import AuthStatus from "./AuthStatus";

export default function RequireAuth() {
  const status = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);
  const location = useLocation();

  if (status !== "ready") return <AuthStatus status={status} />;
  if (!user) return <Navigate to={lastLoginPath()} state={{ from: location.pathname }} replace />;

  // The API refuses everything else until this is done.
  const setup = setupPath(user);
  if (setup && location.pathname !== setup) return <Navigate to={setup} replace />;
  return <Outlet />;
}
