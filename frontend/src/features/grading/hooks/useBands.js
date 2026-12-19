import { useTranslation } from "react-i18next";
import { usualBands } from "@/features/grading/utils/scores";

/** The school's own names of totals, else the usual ones in the user's language. [{ min, label }] */
export function useBands({ bands, pass_mark: passMark }) {
  const { t } = useTranslation();
  return bands ?? usualBands(passMark).map(({ min, key }) => ({ min, label: t(`grades.band.${key}`) }));
}
