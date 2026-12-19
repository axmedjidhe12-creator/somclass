import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { selectAuthStatus, selectCurrentUser } from "@/features/auth/store/authSlice";
import AuthStatus from "./AuthStatus";

export default function RequireGuest() {
  const status = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);
  const location = useLocation();

  if (status !== "ready") return <AuthStatus status={status} />;
  // Back to the page that asked for the login; it checks its own permission.
  if (user) return <Navigate to={location.state?.from ?? "/dashboard"} replace />;
  return <Outlet />;
}
