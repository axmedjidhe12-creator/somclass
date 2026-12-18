import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  useLogoutMutation,
  useRefreshTokenMutation,
} from "@/features/auth/api/authApiSlice";
import { logOut, setCredentials } from "@/features/auth/store/authSlice";
import { ChangePasswordForm } from "@/features/profile/components/ChangePasswordForm";
import { Button } from "@/components/ui/button";

export default function ChangePasswordPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [refreshToken] = useRefreshTokenMutation();
  const [logout] = useLogoutMutation();

  // A new access token is needed: the current one still carries the
  // "must change password" flag.
  const handleChanged = async () => {
    try {
      const session = await refreshToken().unwrap();
      dispatch(setCredentials(session));
      navigate("/dashboard", { replace: true });
    } catch {
      toast.info("Please sign in with your new password");
      dispatch(logOut());
    }
  };

  const handleLogout = async () => {
    await logout();
    dispatch(logOut());
  };

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-4 md:p-10">
      <div className="flex w-full max-w-lg flex-col gap-4">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">
            You are using a temporary password. Replace it to continue.
          </p>
        </div>
        <ChangePasswordForm onChanged={handleChanged} />
        <Button variant="ghost" onClick={handleLogout}>
          Log out
        </Button>
      </div>
    </div>
  );
}
