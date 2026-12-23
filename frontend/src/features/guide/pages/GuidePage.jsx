import { useTranslation } from "react-i18next";
import { MessageCircle, PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supportWhatsAppUrl } from "@/config/contact";
import LandingLayout from "@/features/landing/components/LandingLayout";
import { useAppName } from "@/hooks/useBranding";
import { cn } from "@/lib/utils";
import en from "../content/en";
import so from "../content/so";

const GUIDES = { en, so };

/** Text in which **…** are words from the screen. */
const Text = ({ children }) =>
  children.split("**").map((part, index) =>
    index % 2 ? (
      <strong key={index} className="font-semibold text-foreground">
        {part}
      </strong>
    ) : (
      part
    )
  );

function Topic({ topic: { title, steps, note, image }, language }) {
  return (
    <section className={cn("grid gap-4 print:break-inside-avoid", image?.phone && "sm:grid-cols-[1fr_200px]")}>
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">{title}</h3>
        <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
          {steps.map((step) => (
            <li key={step}>
              <Text>{step}</Text>
            </li>
          ))}
        </ol>
        {note ? (
          <p className="rounded-lg border-l-4 border-primary bg-muted/50 p-3 text-sm">
            <Text>{note}</Text>
          </p>
        ) : null}
      </div>
      {image ? (
        <img
          src={`/guide/${language}/${image.name}.webp`}
          alt={title}
          loading="lazy"
          width={image.phone ? 360 : 1200}
          height={image.phone ? 640 : 750}
          className={cn("h-auto rounded-lg border", image.phone ? "w-50 max-w-full" : "w-full")}
        />
      ) : null}
    </section>
  );
}

export default function GuidePage() {
  const { t, i18n } = useTranslation();
  const appName = useAppName();
  const language = GUIDES[i18n.language] ? i18n.language : "en";
  const sections = GUIDES[language];

  return (
    <LandingLayout>
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <header className="flex flex-col gap-4">
          <h1 className="text-3xl font-bold tracking-tight">{t("guide.title", { appName })}</h1>
          <p className="text-muted-foreground">{t("guide.subtitle")}</p>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" onClick={() => window.print()}>
              <PrinterIcon />
              {t("table.print")}
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              render={<a href={supportWhatsAppUrl()} target="_blank" rel="noreferrer" />}
            >
              <MessageCircle />
              {t("guide.ask")}
            </Button>
          </div>
        </header>

        <nav className="my-8 rounded-xl border p-4 print:hidden" aria-label={t("guide.contents")}>
          <ul className="grid gap-1 sm:grid-cols-2">
            {sections.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`} className="flex min-h-10 items-center underline-offset-4 hover:underline">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {sections.map(({ id, title, intro, topics }) => (
          <article key={id} id={id} className="scroll-mt-20 border-t py-8">
            <h2 className="text-xl font-bold tracking-tight">{title}</h2>
            {intro ? <p className="mt-2 text-muted-foreground">{intro}</p> : null}
            <div className="mt-6 flex flex-col gap-10">
              {topics.map((topic) => (
                <Topic key={topic.title} topic={topic} language={language} />
              ))}
            </div>
          </article>
        ))}
      </div>
    </LandingLayout>
  );
}
