import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useGetAnnouncementsQuery } from "@/features/announcements/api/announcementsApiSlice";
import { formatDate } from "@/lib/format";

const SHOWN = 3;

/** On the dashboard: the newest announcements, or nothing when there are none. */
export function LatestAnnouncements() {
  const { t } = useTranslation();
  const { data = [] } = useGetAnnouncementsQuery({}, { refetchOnMountOrArgChange: true });
  if (!data.length) return null;

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2 text-sm">
        <h2 className="font-semibold">{t("nav.announcements")}</h2>
        {data.length > SHOWN ? (
          <Link to="/announcements" className="underline underline-offset-4">
            {t("announcements.seeAll", { count: data.length })}
          </Link>
        ) : null}
      </div>
      <ul className="divide-y">
        {data.slice(0, SHOWN).map((item) => (
          <li key={item.id} className="flex flex-col gap-1 px-4 py-3 text-sm">
            <p className="flex flex-wrap items-baseline justify-between gap-x-4">
              <b className="font-medium">{item.title}</b>
              <span className="text-xs text-muted-foreground">{formatDate(item.published_at)}</span>
            </p>
            <p className="wrap-break-word whitespace-pre-line text-muted-foreground">{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
