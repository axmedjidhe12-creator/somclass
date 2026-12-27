import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { DetailRow } from "@/components/common/DetailRow";
import { FormDialog } from "@/components/common/FormDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Phone } from "@/features/messages/components/MessageButton";
import {
  useDeleteParentMutation,
  useGetParentQuery,
  useUpdateParentMutation,
} from "@/features/students/api/studentsApiSlice";
import { LinkChildDialog } from "@/features/students/components/LinkChildDialog";
import { LoginPanel } from "@/features/students/components/LoginPanel";
import { StudentStatus } from "@/features/students/components/StudentStatus";
import { useLoginIssuer } from "@/features/students/components/useLoginIssuer";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

function Children({ items }) {
  const { t } = useTranslation();
  if (!items.length) return <p className="p-4 text-sm text-muted-foreground">{t("parents.noChildren")}</p>;
  return (
    <ul className="divide-y">
      {items.map((child) => (
        <li key={child.id}>
          <Link to={`/students/${child.id}`} className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted/50">
            <span className="min-w-0 flex-1">
              <b className="font-medium">{child.full_name}</b>{" "}
              <span className="text-muted-foreground">· {child.student_code}</span>
            </span>
            <StudentStatus status={child.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function ParentDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useApiAction();
  const query = useGetParentQuery(id);
  const { canAccess } = usePermissions();
  const canManage = canAccess(["parents.manage"]);
  const [updateParent] = useUpdateParentMutation();
  const [deleteParent] = useDeleteParentMutation();
  const { ask, loginDialogs } = useLoginIssuer();
  // "edit", "child" or "delete"
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);

  const askLogin = (parent) =>
    ask({
      kind: "parent",
      id: parent.id,
      name: parent.full_name,
      exists: Boolean(parent.login),
      whatsapp: parent.phone,
    });
  const confirmDelete = async () => {
    const result = await run(deleteParent(id), t("common.deleted"));
    if (result) navigate("/parents", { replace: true });
    return result;
  };

  return (
    <PageContainer>
      <PageHeader title={query.data?.full_name ?? t("parents.title")} backTo="/parents">
        {query.data && canManage ? (
          <Button onClick={() => setOpen("edit")}>
            <PencilIcon />
            {t("common.edit")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(parent) => (
          <>
            <ContentPanel bodyClassName="py-2">
              <DetailRow
                label={t("form.phone")}
                value={<Phone phone={parent.phone} message={{ title: parent.full_name, parent_id: parent.id }} />}
              />
            </ContentPanel>

            <section className="overflow-hidden rounded-xl border bg-card">
              <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2">
                <h2 className="text-sm font-semibold">{t("parents.children")}</h2>
                {canManage && canAccess(["students.view"]) ? (
                  <Button variant="outline" size="sm" onClick={() => setOpen("child")}>
                    <PlusIcon />
                    {t("parents.addChild")}
                  </Button>
                ) : null}
              </div>
              <Children items={parent.children} />
            </section>

            <LoginPanel login={parent.login} onIssue={canManage ? () => askLogin(parent) : null} />

            {canManage && !parent.login && !parent.children.length ? (
              <div className="flex justify-end">
                <Button variant="ghost" className="text-destructive" onClick={() => setOpen("delete")}>
                  <Trash2Icon />
                  {t("parents.delete")}
                </Button>
              </div>
            ) : null}

            {open === "child" ? <LinkChildDialog parent={parent} onClose={close} /> : null}
            {open === "edit" ? (
              <FormDialog
                title={t("parents.edit")}
                description={parent.login ? t("parents.editHint") : null}
                initial={parent}
                schema={{
                  full_name: { type: "text", label: t("students.fullName"), required: true, fullWidth: true },
                  phone: { type: "phone", label: t("form.phone"), required: true, fullWidth: true },
                }}
                submitLabel={t("common.save")}
                onSubmit={(values) => run(updateParent({ id, ...values }), t("common.saved"))}
                onClose={close}
              />
            ) : null}
            {open === "delete" ? (
              <ConfirmDialog
                title={t("parents.deleteTitle", { name: parent.full_name })}
                description={t("common.cannotUndo")}
                confirmLabel={t("common.delete")}
                destructive
                onConfirm={confirmDelete}
                onClose={close}
              />
            ) : null}
          </>
        )}
      </AsyncContent>
      {loginDialogs}
    </PageContainer>
  );
}
