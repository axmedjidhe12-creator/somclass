import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { WifiOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { setStatus } from "@/features/auth/store/authSlice";

/** Shown while we do not know yet whether the user is signed in. */
export default function AuthStatus({ status }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      {status === "offline" ? (
        <>
          <WifiOffIcon className="size-10 text-muted-foreground" />
          <div>
            <h1 className="text-xl font-semibold">{t("auth.offline")}</h1>
            <p className="text-muted-foreground">{t("auth.offlineHint")}</p>
          </div>
          <Button onClick={() => dispatch(setStatus("restoring"))}>{t("common.retry")}</Button>
        </>
      ) : (
        <Spinner />
      )}
    </div>
  );
}
