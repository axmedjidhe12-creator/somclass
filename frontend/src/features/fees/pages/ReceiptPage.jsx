import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeftIcon, MessageCircleIcon, PrinterIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGetReceiptQuery } from "@/features/fees/api/feesApiSlice";
import { whatsappLink } from "@/features/fees/utils/payment";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const SIZE_KEY = "somclass_receipt_size";
const MM_PER_PX = 25.4 / 96;

const Row = ({ label, children, strong }) => (
  <div className={cn("flex justify-between gap-4 py-0.5", strong && "text-base font-bold")}>
    <dt className={strong ? undefined : "text-neutral-600"}>{label}</dt>
    <dd className="text-right tabular-nums">{children}</dd>
  </div>
);

/** Black on white whatever the theme is, because it is made for paper. */
function Receipt({ receipt, size }) {
  const { t } = useTranslation();
  const money = (value) => formatMoney(value, receipt.school.currency);
  const cancelled = receipt.status === "cancelled";
  const balance = Number(receipt.balance_after);
  // A roll has no page height, but CSS needs one: as long as this receipt
  const paper = useRef(null);
  const [length, setLength] = useState(200);
  useEffect(() => {
    const observer = new ResizeObserver(() => setLength(Math.ceil(paper.current.offsetHeight * MM_PER_PX) + 8));
    observer.observe(paper.current);
    return () => observer.disconnect();
  }, []);
  const page = size === "a5" ? "size: A5; margin: 10mm;" : `size: 80mm ${length}mm; margin: 3mm;`;

  return (
    <article
      ref={paper}
      className={cn(
        "relative mx-auto w-full overflow-hidden bg-white text-black shadow-sm print:max-w-none print:p-0 print:shadow-none",
        size === "a5" ? "max-w-[148mm] p-8 text-sm" : "max-w-[80mm] p-4 text-xs"
      )}
    >
      <style>{`@media print { @page { ${page} } html, body { background: #fff !important; } }`}</style>
      <header className="border-b border-dashed border-neutral-400 pb-3 text-center">
        <h1 className="text-lg font-bold">{receipt.school.full_name}</h1>
        {receipt.school.motto ? <p className="italic">{receipt.school.motto}</p> : null}
        <p>{[receipt.school.address, receipt.school.phone].filter(Boolean).join(" · ")}</p>
      </header>
      <h2 className="py-3 text-center text-base font-semibold">{t("fees.receipt")}</h2>
      <dl>
        <Row label={t("fees.receiptNo")}>
          <b>{receipt.receipt_no}</b>
        </Row>
        <Row label={t("fees.date")}>{formatDate(receipt.paid_on)}</Row>
        <Row label={t("fees.student")}>{receipt.student.full_name}</Row>
        <Row label={t("students.code")}>{receipt.student.student_code}</Row>
        {receipt.class ? <Row label={t("students.class")}>{receipt.class.name}</Row> : null}
        <Row label={t("fees.methodLabel")}>
          {[t(`fees.method.${receipt.method}`), receipt.reference].filter(Boolean).join(" · ")}
        </Row>
      </dl>
      <dl className="my-3 border-y border-dashed border-neutral-400 py-2">
        {receipt.lines.map((line) => (
          <Row key={line.id} label={`${line.item}, ${line.period}`}>
            {money(line.amount)}
          </Row>
        ))}
        {Number(receipt.credit) ? <Row label={t("fees.credit")}>{money(receipt.credit)}</Row> : null}
        <Row strong label={t("fees.totalPaid")}>
          {money(receipt.amount)}
        </Row>
      </dl>
      {cancelled ? null : (
        <dl>
          <Row label={t(balance < 0 ? "fees.creditAfter" : "fees.balanceAfter")}>{money(Math.abs(balance))}</Row>
        </dl>
      )}
      <footer className="flex justify-between gap-4 pt-6">
        <span>
          {t("fees.cashier")}: {receipt.cashier}
        </span>
        <span className="min-w-24 border-t border-neutral-400 text-center">{t("fees.signature")}</span>
      </footer>
      {cancelled ? (
        <>
          <p className="mt-4 border border-red-600 p-2 text-red-700">
            {t("fees.cancelledOn", { date: formatDate(receipt.cancelled_at), reason: receipt.cancel_reason })}
          </p>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-5xl font-black tracking-widest text-red-600/25 uppercase"
          >
            <span className="-rotate-30">{t("fees.status.cancelled")}</span>
          </span>
        </>
      ) : null}
    </article>
  );
}

export default function ReceiptPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const query = useGetReceiptQuery(id);
  const [size, setSize] = useState(() => (localStorage.getItem(SIZE_KEY) === "thermal" ? "thermal" : "a5"));
  const chooseSize = ([value]) => {
    if (!value) return;
    localStorage.setItem(SIZE_KEY, value);
    setSize(value);
  };

  const message = (receipt) => {
    const money = (value) => formatMoney(value, receipt.school.currency);
    const balance = Number(receipt.balance_after);
    return t(balance > 0 ? "fees.receiptMessage" : "fees.receiptMessagePaid", {
      school: receipt.school.full_name,
      receipt: receipt.receipt_no,
      name: receipt.student.full_name,
      amount: money(receipt.amount),
      date: formatDate(receipt.paid_on),
      balance: money(Math.abs(balance)),
    });
  };

  return (
    <main className="min-h-svh bg-muted p-4 print:min-h-0 print:bg-white print:p-0">
      <AsyncContent query={query}>
        {(receipt) => (
          <>
            <div className="mx-auto mb-4 flex max-w-[148mm] flex-wrap items-center justify-between gap-2 print:hidden">
              <Button variant="outline" nativeButton={false} render={<Link to={`/students/${receipt.student.id}/fees`} />}>
                <ArrowLeftIcon />
                {t("fees.statementTitle")}
              </Button>
              <ToggleGroup aria-label={t("fees.paper")} className="bg-background" variant="outline" spacing={0} value={[size]} onValueChange={chooseSize}>
                <ToggleGroupItem value="a5">A5</ToggleGroupItem>
                <ToggleGroupItem value="thermal">80 mm</ToggleGroupItem>
              </ToggleGroup>
              <div className="flex gap-2">
                {receipt.parent && receipt.status === "valid" ? (
                  <Button
                    variant="outline"
                    nativeButton={false}
                    render={<a href={whatsappLink(receipt.parent.phone, message(receipt))} target="_blank" rel="noreferrer" />}
                  >
                    <MessageCircleIcon />
                    WhatsApp
                  </Button>
                ) : null}
                <Button onClick={() => window.print()}>
                  <PrinterIcon />
                  {t("table.print")}
                </Button>
              </div>
            </div>
            <Receipt receipt={receipt} size={size} />
          </>
        )}
      </AsyncContent>
    </main>
  );
}
