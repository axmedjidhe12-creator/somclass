import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { RowActions } from "@/components/common/RowActions";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import {
  useCreateAnnouncementMutation,
  useDeleteAnnouncementMutation,
  useGetAnnouncementsQuery,
  useUpdateAnnouncementMutation,
} from "@/features/announcements/api/announcementsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDate, today } from "@/lib/format";

const AUDIENCES = ["all", "staff", "parents", "students", "class"];

/** A new announcement, or an existing one when `item` has an id. */
function AnnouncementDialog({ item, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const classes = useGetClassesQuery({});
  const [create, creating] = useCreateAnnouncementMutation();
  const [update, updating] = useUpdateAnnouncementMutation();
  const fields = {
    title: { type: "text", label: t("announcements.name"), required: true, fullWidth: true },
    body: { type: "textarea", label: t("announcements.text"), rows: 5, required: true },
    audience: {
      type: "select",
      label: t("announcements.audience"),
      required: true,
      fullWidth: true,
      options: AUDIENCES.map((value) => ({ value, label: t(`announcements.for.${value}`) })),
    },
    class_id: {
      type: "select",
      label: t("students.class"),
      placeholder: t("common.select"),
      required: true,
      fullWidth: true,
      options: (classes.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
    },
    published_at: { type: "date", label: t("announcements.from"), required: true },
    expires_at: { type: "date", label: t("announcements.until"), helperText: t("announcements.untilHint") },
  };
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(fields, { audience: "all", published_at: today(), ...item, class_id: item.class_id ?? "" })
  );
  const { class_id: classField, ...others } = fields;
  const schema = formData.audience.value === "class" ? { ...fields, class_id: classField } : others;

  const submit = async () => {
    const values = Object.fromEntries(Object.keys(schema).map((name) => [name, formData[name].value]));
    const saving = item.id ? update({ id: item.id, ...values }) : create(values);
    if (await run(saving, t(item.id ? "common.saved" : "announcements.sentToast"))) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(item.id ? "announcements.edit" : "announcements.new")}</DialogTitle>
        </DialogHeader>
        <SchemaForm
          plain
          schema={schema}
          formData={formData}
          setFormData={setFormData}
          onSubmit={submit}
          submitLabel={t(item.id ? "common.save" : "announcements.send")}
          loading={creating.isLoading || updating.isLoading}
        />
      </DialogContent>
    </Dialog>
  );
}

const stateOf = ({ published_at: from, expires_at: until }) => {
  const now = today();
  if (from > now) return "coming";
  return until && until < now ? "past" : null;
};

export default function AnnouncementsPage() {
  const { t } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const canManage = canAccess(["announcements.manage"]);
  const query = useGetAnnouncementsQuery({ all: canManage });
  const [remove] = useDeleteAnnouncementMutation();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  return (
    <PageContainer>
      <PageHeader
        title={t("nav.announcements")}
        description={t(canManage ? "announcements.subtitleOffice" : "announcements.subtitle")}
      >
        {canManage ? (
          <Button onClick={() => setEditing({})}>
            <PlusIcon />
            {t("announcements.new")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(items) =>
          items.length ? (
            <ul className="flex flex-col gap-4">
              {items.map((item) => (
                <li key={item.id} className="flex gap-3 rounded-xl border bg-card p-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{item.title}</h2>
                      {canManage ? (
                        <Badge variant="secondary">{item.class ?? t(`announcements.for.${item.audience}`)}</Badge>
                      ) : null}
                      {stateOf(item) ? <Badge variant="outline">{t(`announcements.state.${stateOf(item)}`)}</Badge> : null}
                    </div>
                    <p className="text-sm wrap-break-word whitespace-pre-line">{item.body}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.author} · {formatDate(item.published_at)}
                      {canManage && item.expires_at ? ` – ${formatDate(item.expires_at)}` : null}
                    </p>
                  </div>
                  {canManage ? (
                    <RowActions
                      actions={[
                        { label: t("common.edit"), icon: PencilIcon, onSelect: () => setEditing(item) },
                        {
                          label: t("common.delete"),
                          icon: Trash2Icon,
                          destructive: true,
                          onSelect: () => setDeleting(item),
                        },
                      ]}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("announcements.empty")}</p>
          )
        }
      </AsyncContent>
      {editing ? <AnnouncementDialog item={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={t("announcements.deleteTitle", { title: deleting.title })}
          description={t("common.cannotUndo")}
          confirmLabel={t("common.delete")}
          destructive
          onConfirm={() => run(remove(deleting.id), t("common.deleted"))}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </PageContainer>
  );
}
