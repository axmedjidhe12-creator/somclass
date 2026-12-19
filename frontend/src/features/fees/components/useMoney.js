import { useCallback } from "react";
import { useSelector } from "react-redux";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { formatMoney } from "@/lib/format";

/** money("1500.00") is "1,500 ETB", in the currency of the user's school. */
export function useMoney() {
  const currency = useSelector(selectCurrentUser)?.school?.currency;
  return useCallback((value) => formatMoney(value, currency), [currency]);
}
