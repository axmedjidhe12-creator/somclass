import { useCallback, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { SearchInput } from "@/components/common/SearchInput";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCreatePaymentMutation, useGetStatementQuery } from "@/features/fees/api/feesApiSlice";
import { Balance } from "@/features/fees/components/Balance";
import { useMoney } from "@/features/fees/components/useMoney";
import { isAmount, newKey, previewPayment } from "@/features/fees/utils/payment";
import { useGetStudentsQuery } from "@/features/students/api/studentsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { today } from "@/lib/format";

const METHODS = ["cash", "bank", "mobile_money"];

function FindStudent({ onChoose }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const search = useCallback((text) => setQ(text), []);
  // Former students can still pay what they owe
  const query = useGetStudentsQuery({ q, status: "all", pageSize: 10 }, { skip: q.length < 2 });

  return (
    <ContentPanel title={t("fees.findStudent")}>
      <div className="flex flex-col gap-3">
        <SearchInput autoFocus aria-label={t("students.search")} placeholder={t("students.search")} onSearch={search} />
        {q.length < 2 ? (
          <p className="text-sm text-muted-foreground">{t("fees.findStudentHint")}</p>
        ) : (
          <AsyncContent query={query}>
            {({ data }) =>
              data.length ? (
                <ul className="divide-y rounded-xl border bg-card">
                  {data.map((student) => (
                    <li key={student.id}>
                      <button
                        type="button"
                        className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
                        onClick={() => onChoose(student.id)}
                      >
                        <UserAvatar name={student.full_name} src={student.img_url} className="size-8" fallbackClassName="text-xs" />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{student.full_name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {[student.class?.name, student.student_code].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{t("activity.empty")}</p>
              )
            }
          </AsyncContent>
        )}
      </div>
    </ContentPanel>
  );
}

function PaymentForm({ statement, onChangeStudent }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useApiAction();
  const money = useMoney();
  const [createPayment] = useCreatePaymentMutation();
  // One per form: sending the same form twice records one payment
  const [key] = useState(newKey);
  const [form, setForm] = useState({ amount: "", method: "cash", reference: "", paid_on: today(), note: "" });
  const [confirming, setConfirming] = useState(false);
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const valid = isAmount(form.amount);
  const { parts, credit } = previewPayment(valid ? form.amount : 0, statement.lines);
  const { student } = statement;

  const submit = async () => {
    const body = { ...form, amount: form.amount.trim(), student_id: student.id, key };
    if (form.method === "cash") body.reference = "";
    const result = await run(createPayment(body), t("fees.paidToast"));
    if (result) navigate(`/fees/receipts/${result.id}`, { replace: true });
    return result;
  };

  return (
    <form
      className="grid items-start gap-6 lg:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        setConfirming(true);
      }}
    >
      <ContentPanel bodyClassName="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{student.full_name}</p>
            <p className="text-sm text-muted-foreground">
              {[statement.class?.name, student.student_code].filter(Boolean).join(" · ")}
            </p>
            <Balance value={statement.balance} />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onChangeStudent}>
            {t("fees.otherStudent")}
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="amount">{t("fees.amountPaid")}</Label>
          <Input
            id="amount"
            inputMode="decimal"
            autoComplete="off"
            autoFocus
            required
            value={form.amount}
            onChange={set("amount")}
            aria-invalid={Boolean(form.amount) && !valid}
            className="h-12 text-xl font-semibold md:text-xl"
          />
          {Number(statement.balance) > 0 ? (
            <Button
              type="button"
              variant="link"
              className="h-auto self-start p-0"
              onClick={() => setForm((current) => ({ ...current, amount: statement.balance }))}
            >
              {t("fees.payAll", { amount: money(statement.balance) })}
            </Button>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label id="method-label">{t("fees.methodLabel")}</Label>
          <ToggleGroup
            aria-labelledby="method-label"
            variant="outline"
            spacing={0}
            className="w-full"
            value={[form.method]}
            onValueChange={([method]) => method && setForm((current) => ({ ...current, method }))}
          >
            {METHODS.map((method) => (
              <ToggleGroupItem key={method} value={method} className="h-10 flex-1">
                {t(`fees.method.${method}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {form.method === "cash" ? null : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="reference">{t("fees.reference")}</Label>
              <Input id="reference" maxLength={60} autoComplete="off" value={form.reference} onChange={set("reference")} />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="paid_on">{t("fees.date")}</Label>
            <Input id="paid_on" type="date" required max={today()} value={form.paid_on} onChange={set("paid_on")} />
          </div>
          <div className="flex flex-col gap-2 sm:col-span-full">
            <Label htmlFor="note">{t("fees.note")}</Label>
            <Input id="note" maxLength={255} autoComplete="off" value={form.note} onChange={set("note")} />
          </div>
        </div>
      </ContentPanel>

      <ContentPanel title={t("fees.whereItGoes")} description={t("fees.whereItGoesHint")} bodyClassName="p-0">
        {parts.length ? (
          <ul className="divide-y">
            {parts.map((line) => (
              <li key={line.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                <span>
                  <span className="block font-medium">{line.item.name}</span>
                  <span className="text-muted-foreground">{line.period.name}</span>
                </span>
                <span className="text-right tabular-nums">
                  <span className="block">{money(line.open)}</span>
                  {Number(line.part) ? (
                    <span className="text-muted-foreground">
                      −{money(line.part)} = <b className="font-semibold text-foreground">{money(line.left)}</b>
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-sm text-muted-foreground">{t("fees.nothingOwed")}</p>
        )}
        {Number(credit) ? (
          <p className="border-t bg-muted/50 px-4 py-3 text-sm">{t("fees.creditHint", { amount: money(credit) })}</p>
        ) : null}
      </ContentPanel>

      <Button type="submit" size="lg" className="h-12 lg:col-start-1" disabled={!valid}>
        {valid ? t("fees.recordAmount", { amount: money(form.amount) }) : t("nav.newPayment")}
      </Button>
      {confirming ? (
        <ConfirmDialog
          title={t("fees.confirmTitle", { amount: money(form.amount), name: student.full_name })}
          description={`${t(`fees.method.${form.method}`)}. ${t("fees.confirmHint")}`}
          confirmLabel={t("fees.confirmDo")}
          onConfirm={submit}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </form>
  );
}

function ChosenStudent({ id, onChangeStudent }) {
  const query = useGetStatementQuery(id, { refetchOnMountOrArgChange: true });
  return (
    <AsyncContent query={query}>
      {(statement) => <PaymentForm statement={statement} onChangeStudent={onChangeStudent} />}
    </AsyncContent>
  );
}

export default function NewPaymentPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const id = params.get("student");

  return (
    <PageContainer>
      <PageHeader title={t("nav.newPayment")} description={t("fees.newPaymentSubtitle")} />
      {id ? (
        <ChosenStudent key={id} id={id} onChangeStudent={() => setParams({})} />
      ) : (
        <FindStudent onChoose={(student) => setParams({ student })} />
      )}
    </PageContainer>
  );
}
