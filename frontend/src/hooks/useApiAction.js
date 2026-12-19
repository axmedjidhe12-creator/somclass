import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { errorMessage } from "@/i18n";

/**
 * Runs an RTK Query mutation and tells the user how it went. Resolves to the
 * answer, or null when it failed.
 *
 *   const result = await run(createUser(form), t("users.createdToast"));
 */
export function useApiAction() {
  const { t } = useTranslation();

  return useCallback(
    async (mutation, success) => {
      try {
        const result = await mutation.unwrap();
        if (success) toast.success(success);
        return result ?? {};
      } catch (error) {
        toast.error(t("common.actionFailed"), { description: errorMessage(error) });
        return null;
      }
    },
    [t]
  );
}
