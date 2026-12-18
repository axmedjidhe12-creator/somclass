import { useSelector } from "react-redux";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import {
  selectCurrentToken,
  selectCurrentUser,
} from "@/features/auth/store/authSlice";

const CHANGE_PASSWORD_PATH = "/auth/change-password";

export default function RequireAuth() {
  const token = useSelector(selectCurrentToken);
  const user = useSelector(selectCurrentUser);
  const location = useLocation();

  if (token && user) {
    // The API refuses everything else until the temporary password is replaced.
    if (user.must_change_password && location.pathname !== CHANGE_PASSWORD_PATH) {
      return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
    }
    return <Outlet />;
  }

  return <Navigate to="/auth/login" state={{ from: location }} replace />;
}
