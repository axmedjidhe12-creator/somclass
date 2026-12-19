import { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { KeyRoundIcon, UserCheckIcon, UserXIcon } from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TemporaryPasswordDialog } from "@/components/common/TemporaryPasswordDialog";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import {
  useActivateUserMutation,
  useDeactivateUserMutation,
  useResetUserPasswordMutation,
} from "@/features/users/api/usersApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

/**
 * Reset password, activate and deactivate, with their dialogs.
 * Returns { actionsFor(user), dialogs }.
 */
export function useUserActions() {
  const { t } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const me = useSelector(selectCurrentUser);
  const [pending, setPending] = useState(null); // { kind, user }
  const [account, setAccount] = useState(null);
  const [activate] = useActivateUserMutation();
  const [deactivate] = useDeactivateUserMutation();
  const [resetPassword] = useResetUserPasswordMutation();

  // Nobody does these to themselves; the API refuses it too.
  const actionsFor = (user) =>
    user.id === me.id
      ? []
      : [
          canAccess(["Edit Users"]) && {
            label: t("users.resetPassword"),
            icon: KeyRoundIcon,
            onSelect: () => setPending({ kind: "reset", user }),
          },
          canAccess(["Deactivate Users"]) &&
            (user.active
              ? {
                  label: t("users.deactivate"),
                  icon: UserXIcon,
                  destructive: true,
                  onSelect: () => setPending({ kind: "deactivate", user }),
                }
              : {
                  label: t("users.activate"),
                  icon: UserCheckIcon,
                  onSelect: () => setPending({ kind: "activate", user }),
                }),
        ].filter(Boolean);

  const confirm = {
    reset: {
      label: t("users.resetPassword"),
      hint: t("users.resetHint"),
      onConfirm: async (user) => {
        const result = await run(resetPassword(user.id));
        if (result) setAccount({ ...result, code: me.school?.code });
        return result;
      },
    },
    deactivate: {
      label: t("users.deactivate"),
      hint: t("users.deactivateHint"),
      destructive: true,
      onConfirm: (user) => run(deactivate(user.id), t("common.saved")),
    },
    activate: {
      label: t("users.activate"),
      hint: t("users.activateHint"),
      onConfirm: (user) => run(activate(user.id), t("common.saved")),
    },
  }[pending?.kind];

  const dialogs = (
    <>
      {pending ? (
        <ConfirmDialog
          title={t(`users.${pending.kind}Title`, { name: `${pending.user.first_name} ${pending.user.last_name}` })}
          description={confirm.hint}
          confirmLabel={confirm.label}
          destructive={confirm.destructive}
          onConfirm={() => confirm.onConfirm(pending.user)}
          onClose={() => setPending(null)}
        />
      ) : null}
      {account ? <TemporaryPasswordDialog account={account} onClose={() => setAccount(null)} /> : null}
    </>
  );

  return { actionsFor, dialogs };
}
