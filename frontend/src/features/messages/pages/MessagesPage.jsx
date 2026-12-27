import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PencilIcon, RotateCcwIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Pager } from "@/components/common/Pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  useGetMessageLogQuery,
  useGetMessageTemplatesQuery,
  useSaveMessageTemplateMutation,
} from "@/features/messages/api/messagesApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { LANGUAGES } from "@/i18n";
import { formatDateTime } from "@/lib/format";

function EditText({ template, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [save, { isLoading }] = useSaveMessageTemplateMutation();
  const [texts, setTexts] = useState({ so: template.so, en: template.en });
  const submit = async (body) => {
    if (await run(save({ key: template.key, ...body }), t("common.saved"))) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(`messages.kind.${template.key}`)}</DialogTitle>
          <DialogDescription>{t("messages.placeholdersHint")}</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-x-4 gap-y-1 rounded-lg border bg-muted/50 p-3 text-sm sm:grid-cols-2">
          {template.placeholders.map((name) => (
            <div key={name} className="flex flex-wrap gap-x-2">
              <dt>
                <code className="select-all">{`{${name}}`}</code>
              </dt>
              <dd className="text-muted-foreground">{t(`messages.placeholder.${name}`)}</dd>
            </div>
          ))}
        </dl>
        {LANGUAGES.map(({ code, label }) => (
          <div key={code} className="flex flex-col gap-1.5">
            <Label htmlFor={`text-${code}`}>{label}</Label>
            <Textarea
              id={`text-${code}`}
              rows={6}
              maxLength={1500}
              value={texts[code]}
              onChange={(event) => setTexts({ ...texts, [code]: event.target.value })}
            />
          </div>
        ))}
        <DialogFooter className="flex-wrap">
          {template.changed ? (
            <Button variant="outline" disabled={isLoading} onClick={() => submit({ so: "", en: "" })}>
              <RotateCcwIcon />
              {t("messages.usualText")}
            </Button>
          ) : null}
          <Button disabled={isLoading} onClick={() => submit(texts)}>
            {isLoading ? <Spinner /> : t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Templates() {
  const { t, i18n } = useTranslation();
  const query = useGetMessageTemplatesQuery();
  const [editing, setEditing] = useState(null);

  return (
    <AsyncContent query={query}>
      {(templates) => (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {templates.map((template) => (
              <li key={template.key} className="flex flex-col overflow-hidden rounded-xl border bg-card">
                <div className="flex min-h-12 items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2">
                  <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {t(`messages.kind.${template.key}`)}
                    {template.changed ? <Badge variant="secondary">{t("messages.changed")}</Badge> : null}
                  </h2>
                  <Button variant="outline" size="sm" onClick={() => setEditing(template)}>
                    <PencilIcon />
                    {t("common.edit")}
                  </Button>
                </div>
                <p className="p-4 text-sm whitespace-pre-line text-muted-foreground">{template[i18n.language]}</p>
              </li>
            ))}
          </ul>
          {editing ? <EditText template={editing} onClose={() => setEditing(null)} /> : null}
        </>
      )}
    </AsyncContent>
  );
}

function Log() {
  const { t } = useTranslation();
  const [filters, setFilters] = useState({ template: "", page: 1 });
  const query = useGetMessageLogQuery(filters);
  const templates = useGetMessageTemplatesQuery();

  return (
    <>
      <FilterSelect
        id="log-template"
        className="sm:w-64"
        label={t("messages.about")}
        value={filters.template}
        onChange={(template) => setFilters({ template, page: 1 })}
        options={[
          { value: "", label: t("activity.all") },
          ...(templates.data ?? []).map(({ key }) => ({ value: key, label: t(`messages.kind.${key}`) })),
        ]}
      />
      <AsyncContent query={query}>
        {({ data, meta }) =>
          data.length ? (
            <>
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {data.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p>
                        <b className="font-medium">{row.name}</b>{" "}
                        <span className="text-muted-foreground tabular-nums">{row.phone}</span>
                      </p>
                      <p className="text-muted-foreground">
                        {t(`messages.kind.${row.template}`)}
                        {row.student ? (
                          <>
                            {" · "}
                            <Link to={`/students/${row.student.id}`} className="hover:underline">
                              {row.student.full_name}
                            </Link>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <p className="text-muted-foreground">
                      {row.by} · {formatDateTime(row.at)}
                    </p>
                  </li>
                ))}
              </ul>
              <Pager meta={meta} onPage={(page) => setFilters({ ...filters, page })} />
            </>
          ) : (
            <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("messages.logEmpty")}</p>
          )
        }
      </AsyncContent>
      <p className="text-sm text-muted-foreground">{t("messages.logHint")}</p>
    </>
  );
}

export default function MessagesPage() {
  const { t } = useTranslation();
  return (
    <PageContainer>
      <PageHeader title={t("nav.messages")} description={t("messages.subtitle")} />
      <Tabs defaultValue="texts">
        <TabsList>
          <TabsTrigger value="texts">{t("messages.texts")}</TabsTrigger>
          <TabsTrigger value="log">{t("messages.log")}</TabsTrigger>
        </TabsList>
        <TabsContent value="texts" className="pt-2">
          <Templates />
        </TabsContent>
        <TabsContent value="log" className="flex flex-col gap-4 pt-2">
          <Log />
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
