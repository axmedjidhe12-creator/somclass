import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  CalendarCheck,
  FileText,
  MessageCircle,
  ReceiptText,
  ShieldCheck,
  Users,
} from "lucide-react";
import { supportWhatsAppUrl } from "@/config/contact";
import { useAppName } from "@/hooks/useBranding";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import LandingLayout from "../components/LandingLayout";

// Texts in i18n, landing
const FEATURES = [
  { key: "students", icon: Users },
  { key: "fees", icon: ReceiptText },
  { key: "attendance", icon: CalendarCheck },
  { key: "grades", icon: FileText },
  { key: "messages", icon: MessageCircle },
  { key: "separate", icon: ShieldCheck },
];
const STEPS = ["contact", "lists", "train", "daily"];
const FAQS = ["who", "account", "equipment"];

export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const appName = useAppName();
  const demoUrl = supportWhatsAppUrl(t("landing.demoMessage", { appName }));

  return (
    <LandingLayout>
      <section id="home" className="border-b bg-linear-to-b from-primary/5 to-background">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div className="flex flex-col gap-6">
            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              {t("landing.tagline")} <span className="text-primary-ink">{t("landing.taglineAccent")}</span>
            </h1>
            <p className="max-w-md text-lg text-muted-foreground">{t("landing.intro")}</p>
            <div>
              <Button
                size="lg"
                nativeButton={false}
                render={<a href={demoUrl} target="_blank" rel="noreferrer" />}
              >
                {t("landing.demo")}
                <ArrowRight />
              </Button>
            </div>
          </div>

          <img
            src={`/guide/${i18n.language}/dashboard.webp`}
            alt={t("landing.screenshot")}
            width={1200}
            height={750}
            className="h-auto w-full rounded-2xl border shadow-lg"
          />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="mb-8 text-2xl font-semibold tracking-tight">{t("landing.featuresTitle", { appName })}</h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ key, icon: Icon }) => (
            <div key={key} className="rounded-xl border p-6">
              <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary-ink">
                <Icon className="size-6" />
              </div>
              <h3 className="font-semibold">{t(`landing.features.${key}.title`)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{t(`landing.features.${key}.text`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="mb-8 text-2xl font-semibold tracking-tight">{t("landing.stepsTitle")}</h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((key, index) => (
              <li key={key}>
                <span className="text-3xl font-bold text-primary-ink/30">{index + 1}</span>
                <h3 className="mt-2 font-semibold">{t(`landing.steps.${key}.title`)}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{t(`landing.steps.${key}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="faq" className="border-t bg-muted/30">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="mb-8 text-center text-2xl font-semibold tracking-tight">{t("landing.faqTitle")}</h2>
          <Accordion>
            {FAQS.map((key) => (
              <AccordionItem key={key} value={key}>
                <AccordionTrigger>{t(`landing.faq.${key}.q`)}</AccordionTrigger>
                <AccordionContent>{t(`landing.faq.${key}.a`)}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>
    </LandingLayout>
  );
}
