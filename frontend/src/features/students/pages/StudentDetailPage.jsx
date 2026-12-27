import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowRightLeftIcon, CalendarCheckIcon, ClipboardListIcon, PencilIcon, PlusIcon, ReceiptTextIcon, StarIcon, Trash2Icon, UserCogIcon } from "lucide-react";
import { formatDate } from "@/lib/format";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { DetailRow } from "@/components/common/DetailRow";
import { FormDialog } from "@/components/common/FormDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import {
  useAddParentMutation,
  useDeleteStudentMutation,
  useGetStudentQuery,
  useRemoveParentMutation,
  useSetStudentStatusMutation,
  useTransferStudentMutation,
  useUpdateParentLinkMutation,
} from "@/features/students/api/studentsApiSlice";
import { Phone } from "@/features/messages/components/MessageButton";
import { LoginPanel } from "@/features/students/components/LoginPanel";
import { StudentStatus } from "@/features/students/components/StudentStatus";
import { useLoginIssuer } from "@/features/students/components/useLoginIssuer";
import { useStudentOptions } from "@/features/students/components/useStudentOptions";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

/** Still in a class of an earlier year: the promotion has not been done yet. */
const enrollmentsOf = ({ enrollments, class: current }) =>
  enrollments.map((row) => ({
    ...row,
    status: row.status === "active" && row.class.id !== current?.id ? "waiting" : row.status,
  }));

function StudentParents({ student, canManage, openForm }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const { relationships } = useStudentOptions();
  const [addParent] = useAddParentMutation();
  const [updateLink] = useUpdateParentLinkMutation();
  const [removeParent] = useRemoveParentMutation();
  const [toRemove, setToRemove] = useState(null);

  const add = () =>
    openForm({
      title: t("parents.add"),
      description: t("parents.addHint"),
      initial: { relationship: "father" },
      schema: {
        phone: { type: "phone", label: t("form.phone"), required: true, fullWidth: true },
        full_name: { type: "text", label: t("students.fullName"), helperText: t("parents.nameHint"), fullWidth: true },
        relationship: {
          type: "select",
          label: t("parents.relationship"),
          required: true,
          fullWidth: true,
          options: relationships,
        },
      },
      onSubmit: async (values) => {
        const result = await run(addParent({ id: student.id, ...values }));
        // A known phone keeps its name, so say whose it is.
        if (result) toast.success(t(result.existed ? "parents.linkedExisting" : "parents.linked", { name: result.full_name }));
        return result;
      },
    });

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2">
        <h2 className="text-sm font-semibold">{t("nav.parents")}</h2>
        {canManage ? (
          <Button variant="outline" size="sm" onClick={add}>
            <PlusIcon />
            {t("parents.add")}
          </Button>
        ) : null}
      </div>
      {student.parents.length ? (
        <ul className="divide-y">
          {student.parents.map((parent) => (
            <li key={parent.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <Link to={`/parents/${parent.id}`} className="font-medium hover:underline">
                    {parent.full_name}
                  </Link>
                  {parent.is_primary ? <Badge variant="secondary">{t("parents.primary")}</Badge> : null}
                </p>
                <div className="flex flex-wrap items-center gap-x-1 text-muted-foreground">
                  {t(`parents.relation.${parent.relationship}`)} ·{" "}
                  <Phone
                    phone={parent.phone}
                    message={{ title: parent.full_name, student_id: student.id, parent_id: parent.id }}
                  />
                </div>
              </div>
              {canManage ? (
                <RowActions
                  actions={[
                    !parent.is_primary && {
                      label: t("parents.makePrimary"),
                      icon: StarIcon,
                      onSelect: () =>
                        run(updateLink({ id: student.id, parentId: parent.id, is_primary: true }), t("common.saved")),
                    },
                    {
                      label: t("common.remove"),
                      icon: Trash2Icon,
                      destructive: true,
                      onSelect: () => setToRemove(parent),
                    },
                  ]}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-4 text-sm text-muted-foreground">{t("parents.noneLinked")}</p>
      )}
      {toRemove ? (
        <ConfirmDialog
          title={t("parents.removeTitle", { parent: toRemove.full_name, student: student.full_name })}
          description={t("parents.removeHint")}
          confirmLabel={t("common.remove")}
          destructive
          onConfirm={() => run(removeParent({ id: student.id, parentId: toRemove.id }), t("common.saved"))}
          onClose={() => setToRemove(null)}
        />
      ) : null}
    </section>
  );
}

export default function StudentDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useApiAction();
  const query = useGetStudentQuery(id);
  const { canAccess } = usePermissions();
  const canManage = canAccess(["students.manage"]);
  const classes = useGetClassesQuery({}, { skip: !canManage });
  const { statuses } = useStudentOptions();
  const [transfer] = useTransferStudentMutation();
  const [setStatus] = useSetStudentStatusMutation();
  const [deleteStudent] = useDeleteStudentMutation();
  const { ask, loginDialogs } = useLoginIssuer();
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const changeClass = (student) =>
    setForm({
      title: t(student.class ? "students.changeClass" : "students.placeInClass"),
      description: t("students.changeClassHint"),
      schema: {
        class_id: {
          type: "select",
          label: t("students.class"),
          placeholder: t("common.select"),
          required: true,
          fullWidth: true,
          options: (classes.data ?? [])
            .filter((item) => item.id !== student.class?.id)
            .map((item) => ({
              value: item.id,
              label: `${item.name} (${item.students}${item.capacity ? ` / ${item.capacity}` : ""})`,
            })),
        },
      },
      onSubmit: (values) => run(transfer({ id, ...values }), t("common.saved")),
    });

  const changeStatus = (student) =>
    setForm({
      title: t("students.changeStatus"),
      description: t("students.changeStatusHint"),
      initial: { status: student.status },
      schema: {
        status: { type: "select", label: t("users.status"), required: true, fullWidth: true, options: statuses },
        reason: { type: "textarea", label: t("form.reason"), rows: 2 },
      },
      onSubmit: (values) => run(setStatus({ id, ...values }), t("common.saved")),
    });

  return (
    <PageContainer>
      <PageHeader title={query.data?.full_name ?? t("students.detailTitle")} backTo="/students">
        {query.data
          ? [
              { to: "attendance", permission: "attendance.view", icon: CalendarCheckIcon, label: t("nav.attendance") },
              { to: "grades", permission: "grades.view", icon: ClipboardListIcon, label: t("nav.grades") },
              { to: "fees", permission: "fees.invoices.view", icon: ReceiptTextIcon, label: t("fees.statementTitle") },
            ]
              .filter(({ permission }) => canAccess([permission]))
              .map(({ to, icon: Icon, label }) => (
                <Button key={to} variant="outline" nativeButton={false} render={<Link to={`/students/${id}/${to}`} />}>
                  <Icon />
                  {label}
                </Button>
              ))
          : null}
        {query.data && canManage ? (
          <>
            {query.data.status === "active" ? (
              <Button variant="outline" onClick={() => changeClass(query.data)}>
                <ArrowRightLeftIcon />
                {t(query.data.class ? "students.changeClass" : "students.placeInClass")}
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => changeStatus(query.data)}>
              <UserCogIcon />
              {t("students.changeStatus")}
            </Button>
            <Button nativeButton={false} render={<Link to={`/students/${id}/edit`} />}>
              <PencilIcon />
              {t("common.edit")}
            </Button>
          </>
        ) : null}
      </PageHeader>

      <AsyncContent query={query}>
        {(student) => (
          <>
            <ContentPanel title={t("students.details")}>
              <div className="mb-4 flex items-center gap-4">
                <UserAvatar name={student.full_name} src={student.img_url} className="size-20" fallbackClassName="text-lg" />
                <div className="flex flex-col items-start gap-1">
                  <p className="text-lg font-semibold">{student.class?.name ?? t("students.withoutClass")}</p>
                  <StudentStatus status={student.status} />
                </div>
              </div>
              <DetailRow label={t("students.code")} value={student.student_code} />
              <DetailRow label={t("form.gender")} value={t(`common.${student.gender}`)} />
              <DetailRow label={t("form.dateOfBirth")} value={formatDate(student.date_of_birth)} />
              <DetailRow label={t("students.admissionDate")} value={formatDate(student.admission_date)} />
            </ContentPanel>

            {student.parents ? (
              <StudentParents student={student} canManage={canAccess(["parents.manage"])} openForm={setForm} />
            ) : null}

            <ContentPanel title={t("students.history")} bodyClassName="p-0">
              {student.enrollments.length ? (
                <ul className="divide-y">
                  {enrollmentsOf(student).map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                      <span>
                        <b className="font-medium">{row.class.name}</b>{" "}
                        <span className="text-muted-foreground">
                          · {row.year.name} · {formatDate(row.start_date)} – {formatDate(row.end_date) || "…"}
                        </span>
                      </span>
                      <Badge variant={row.status === "active" ? "success" : "outline"}>
                        {t(`students.enrollment.${row.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-sm text-muted-foreground">{t("students.noHistory")}</p>
              )}
            </ContentPanel>

            {canManage ? (
              <LoginPanel
                login={student.login}
                disabled={student.status !== "active"}
                onIssue={() =>
                  ask({
                    kind: "student",
                    id: student.id,
                    name: student.full_name,
                    exists: Boolean(student.login),
                    whatsapp: student.parents?.[0]?.phone,
                  })
                }
              />
            ) : null}

            {canManage && !student.login && student.enrollments.length < 2 ? (
              <div className="flex justify-end">
                <Button variant="ghost" className="text-destructive" onClick={() => setDeleting(true)}>
                  <Trash2Icon />
                  {t("students.delete")}
                </Button>
              </div>
            ) : null}
            {deleting ? (
              <ConfirmDialog
                title={t("students.deleteTitle", { name: student.full_name })}
                description={t("students.deleteHint")}
                confirmLabel={t("common.delete")}
                destructive
                onConfirm={async () => {
                  const result = await run(deleteStudent(student.id), t("common.deleted"));
                  if (result) navigate("/students", { replace: true });
                  return result;
                }}
                onClose={() => setDeleting(false)}
              />
            ) : null}
          </>
        )}
      </AsyncContent>
      {form ? <FormDialog submitLabel={t("common.save")} {...form} onClose={() => setForm(null)} /> : null}
      {loginDialogs}
    </PageContainer>
  );
}
