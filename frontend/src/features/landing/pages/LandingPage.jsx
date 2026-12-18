import {
  ArrowRight,
  CalendarCheck,
  FileText,
  GraduationCap,
  MessageCircle,
  ReceiptText,
  ShieldCheck,
  Users,
} from "lucide-react";

import { supportWhatsAppUrl } from "@/config/contact";
import { useAppName } from "@/hooks/useBranding";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import LandingLayout from "../components/LandingLayout";

const FEATURES = [
  {
    icon: Users,
    title: "Students and parents",
    description: "One record per student, linked to their parents and class.",
  },
  {
    icon: ReceiptText,
    title: "Fees and receipts",
    description: "Invoices, partial payments, receipts and a clear list of who still owes.",
  },
  {
    icon: CalendarCheck,
    title: "Attendance",
    description: "Teachers take attendance for the whole class from a phone.",
  },
  {
    icon: FileText,
    title: "Grades and report cards",
    description: "Teachers enter marks, the school approves, parents see the results.",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp messages",
    description: "Prepared reminders and notices to parents in Somali and English.",
  },
  {
    icon: ShieldCheck,
    title: "Separate for every school",
    description: "Each school works in its own space and sees only its own data.",
  },
];

const FAQS = [
  {
    question: "Who is SOMclass for?",
    answer:
      "Private primary and secondary schools in Jigjiga and the Somali Region of Ethiopia.",
  },
  {
    question: "How does my school get an account?",
    answer:
      "Contact us on WhatsApp. Our team creates your school and gives the director the first administrator account.",
  },
  {
    question: "Do we need special equipment?",
    answer:
      "No. SOMclass runs in the browser of a phone or a computer with an internet connection.",
  },
];

export default function LandingPage() {
  const appName = useAppName();
  const demoUrl = supportWhatsAppUrl(
    `Hello, I would like a demo of ${appName} for my school.`
  );

  return (
    <LandingLayout>
      <section
        id="home"
        className="border-b bg-linear-to-b from-primary/5 to-background"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div className="flex flex-col gap-6">
            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Run your whole school{" "}
              <span className="text-primary">from one place.</span>
            </h1>
            <p className="max-w-md text-lg text-muted-foreground">
              Students, fees, attendance, grades and report cards for schools in
              Jigjiga and the Somali Region.
            </p>
            <div>
              <Button
                size="lg"
                nativeButton={false}
                render={<a href={demoUrl} target="_blank" rel="noreferrer" />}
              >
                Request a demo
                <ArrowRight />
              </Button>
            </div>
          </div>

          <div className="hidden aspect-4/3 w-full items-center justify-center rounded-2xl bg-primary/10 lg:flex">
            <GraduationCap className="size-24 text-primary/40" />
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="mb-8 text-2xl font-semibold tracking-tight">
          What {appName} does
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="rounded-xl border p-6">
              <div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <feature.icon className="size-6" />
              </div>
              <h3 className="font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="border-t bg-muted/30">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="mb-8 text-center text-2xl font-semibold tracking-tight">
            Frequently asked questions
          </h2>
          <Accordion>
            {FAQS.map((faq, index) => (
              <AccordionItem key={faq.question} value={`faq-${index}`}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent>{faq.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>
    </LandingLayout>
  );
}
