import { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TemporaryPasswordDialog } from "@/components/common/TemporaryPasswordDialog";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import {
  useIssueParentLoginMutation,
  useIssueStudentLoginMutation,
} from "@/features/students/api/studentsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

/**
 * Gives a student or parent a login, or a new password when they have one, and
 * shows it once. ask({ kind, id, name, exists, whatsapp }); render `loginDialogs`.
 */
export function useLoginIssuer() {
  const { t } = useTranslation();
  const run = useApiAction();
  const code = useSelector(selectCurrentUser).school?.code;
  const [issueStudent] = useIssueStudentLoginMutation();
  const [issueParent] = useIssueParentLoginMutation();
  const [person, setPerson] = useState(null);
  const [account, setAccount] = useState(null);

  const issue = async () => {
    const { kind, id, whatsapp } = person;
    const result = await run((kind === "parent" ? issueParent : issueStudent)({ id }));
    // Parents know their phone better than a username.
    if (result) setAccount({ ...result, username: result.phone || result.username, code, whatsapp });
    return result;
  };

  const loginDialogs = (
    <>
      {person ? (
        <ConfirmDialog
          title={t(person.exists ? "users.resetTitle" : "login.createTitle", { name: person.name })}
          description={t(person.exists ? "users.resetHint" : `login.hint.${person.kind}`)}
          confirmLabel={t(person.exists ? "users.resetPassword" : "login.create")}
          onConfirm={issue}
          onClose={() => setPerson(null)}
        />
      ) : null}
      {account ? <TemporaryPasswordDialog account={account} onClose={() => setAccount(null)} /> : null}
    </>
  );

  return { ask: setPerson, loginDialogs };
}
