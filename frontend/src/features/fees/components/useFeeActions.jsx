import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BanIcon, RotateCcwIcon } from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import {
  useCancelPaymentMutation,
  useRestoreInvoiceMutation,
  useVoidInvoiceMutation,
} from "@/features/fees/api/feesApiSlice";
import { useMoney } from "@/features/fees/components/useMoney";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

const MIN_REASON = 10;

/**
 * Taking back money: menu entries for an invoice line and a payment, and the
 * dialog they open. Empty for those who may not.
 */
export function useFeeActions() {
  const { t } = useTranslation();
  const run = useApiAction();
  const money = useMoney();
  const { canAccess } = usePermissions();
  const may = canAccess(["fees.payments.cancel"]);
  const [voidInvoice] = useVoidInvoiceMutation();
  const [restoreInvoice] = useRestoreInvoiceMutation();
  const [cancelPayment] = useCancelPaymentMutation();
  const [dialog, setDialog] = useState(null);
  const ask = (props) => setDialog(<ConfirmDialog onClose={() => setDialog(null)} {...props} />);

  const invoiceActions = (line) => [
    may &&
      line.status !== "void" && {
        label: t("fees.void"),
        icon: BanIcon,
        destructive: true,
        onSelect: () =>
          ask({
            title: t("fees.voidTitle", { item: line.item.name, period: line.period.name }),
            description: t("fees.voidHint"),
            confirmLabel: t("fees.void"),
            destructive: true,
            needsReason: true,
            minReason: MIN_REASON,
            onConfirm: (reason) => run(voidInvoice({ id: line.id, reason }), t("common.saved")),
          }),
      },
    may &&
      line.status === "void" && {
        label: t("fees.restore"),
        icon: RotateCcwIcon,
        onSelect: () =>
          ask({
            title: t("fees.restoreTitle", { item: line.item.name, period: line.period.name }),
            description: t("fees.restoreHint"),
            confirmLabel: t("fees.restore"),
            onConfirm: () => run(restoreInvoice({ id: line.id }), t("common.saved")),
          }),
      },
  ];

  const paymentActions = (payment) => [
    may &&
      payment.status === "valid" && {
        label: t("fees.cancelPayment"),
        icon: BanIcon,
        destructive: true,
        onSelect: () =>
          ask({
            title: t("fees.cancelTitle", { receipt: payment.receipt_no, amount: money(payment.amount) }),
            description: t("fees.cancelHint"),
            confirmLabel: t("fees.cancelPayment"),
            destructive: true,
            needsReason: true,
            minReason: MIN_REASON,
            onConfirm: (reason) => run(cancelPayment({ id: payment.id, reason }), t("fees.cancelledToast")),
          }),
      },
  ];

  return { invoiceActions, paymentActions, feeDialog: dialog };
}
