import { useTranslation } from "react-i18next";
import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  ChartNoAxesColumn,
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  Contact,
  DoorOpen,
  Download,
  FileBadge,
  FileText,
  GraduationCap,
  HandCoins,
  History,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Palette,
  ReceiptText,
  School,
  Shield,
  SlidersHorizontal,
  Tags,
  TrendingUp,
  UserCircle,
  Users,
} from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";

// title and section: keys in i18n, nav
const NAVIGATION = [
  {
    section: "main",
    items: [
      { title: "dashboard", path: "/dashboard", icon: LayoutDashboard },
      { title: "schools", path: "/platform/schools", icon: School, permissions: ["platform.schools.view"] },
      // One page, named after what this user finds there.
      { title: "myChildren", path: "/students", icon: GraduationCap, permissions: ["self.children.view"] },
      { title: "myRecord", path: "/students", icon: GraduationCap, permissions: ["self.records.view"] },
      {
        title: "students",
        path: "/students",
        icon: GraduationCap,
        permissions: ["students.view"],
        unless: ["self.children.view", "self.records.view"],
      },
      { title: "parents", path: "/parents", icon: Contact, permissions: ["parents.view"] },
    ],
  },
  {
    section: "teaching",
    items: [
      // A family finds these on the page of the student.
      ...[
        { title: "attendance", path: "/attendance", icon: ClipboardCheck, permissions: ["attendance.take", "attendance.view"] },
        { title: "grades", path: "/grades", icon: ClipboardList, permissions: ["grades.enter", "grades.publish"] },
        { title: "reportCards", path: "/report-cards", icon: FileBadge, permissions: ["reportcards.view"] },
      ].map((item) => ({ ...item, unless: ["self.children.view", "self.records.view"] })),
      {
        title: "attendanceReports",
        path: "/attendance/reports",
        icon: ChartNoAxesColumn,
        permissions: ["attendance.reports.view"],
      },
      { title: "gradingSetup", path: "/grading", icon: SlidersHorizontal, permissions: ["grading.templates.manage"] },
    ],
  },
  {
    section: "communication",
    items: [
      { title: "announcements", path: "/announcements", icon: Megaphone, permissions: ["announcements.view"], schoolOnly: true },
      { title: "messages", path: "/messages", icon: MessageCircle, permissions: ["messages.templates.manage"] },
    ],
  },
  {
    section: "fees",
    items: [
      { title: "newPayment", path: "/fees/payments/new", icon: HandCoins, permissions: ["fees.payments.create"] },
      // A parent finds the fees of each child on the child's own page.
      ...[
        { title: "payments", path: "/fees/payments", icon: ReceiptText, permissions: ["fees.payments.view"] },
        { title: "outstanding", path: "/fees/outstanding", icon: CircleAlert, permissions: ["fees.invoices.view"] },
        { title: "invoices", path: "/fees/invoices", icon: FileText, permissions: ["fees.invoices.view"] },
      ].map((item) => ({ ...item, unless: ["self.children.view"] })),
      { title: "feeReports", path: "/fees/reports", icon: ChartColumn, permissions: ["fees.reports.view"] },
      { title: "feeSetup", path: "/fees/setup", icon: Tags, permissions: ["fees.structure.view"] },
    ],
  },
  {
    section: "academics",
    items: [
      { title: "classes", path: "/academics/classes", icon: DoorOpen, permissions: ["academics.classes.view"] },
      { title: "subjects", path: "/academics/subjects", icon: BookOpen, permissions: ["academics.subjects.manage"] },
      { title: "years", path: "/academics/years", icon: CalendarDays, permissions: ["academics.years.manage"] },
      { title: "promotion", path: "/academics/promotion", icon: TrendingUp, permissions: ["students.promote"] },
    ],
  },
  {
    section: "administration",
    items: [
      { title: "users", path: "/users", icon: Users, permissions: ["View Users"] },
      { title: "roles", path: "/roles", icon: Shield, permissions: ["View Role"] },
      { title: "activity", path: "/activity", icon: History, permissions: ["audit.view", "platform.audit.view"] },
    ],
  },
  {
    section: "settings",
    items: [
      // The platform is not a school, so it has no school profile.
      { title: "school", path: "/settings/school", icon: School, permissions: ["Preferences"], schoolOnly: true },
      { title: "export", path: "/settings/export", icon: Download, permissions: ["Preferences"], schoolOnly: true },
      { title: "appearance", path: "/settings/appearance", icon: Palette, permissions: ["Preferences"] },
      { title: "profile", path: "/profile", icon: UserCircle },
    ],
  },
];

/** The menu entry of an address: the most exact one, so one at most. */
export const findActiveItem = (sections, pathname) =>
  sections
    .flatMap(({ items }) => items)
    .filter(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];

/** The menu: only what this user may open, with translated titles. */
export function useNavigation(isSchool) {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();

  return NAVIGATION.map(({ section, items }) => ({
    section: t(`nav.${section}`),
    items: items
      .filter((item) => canAccess(item.permissions) && !(item.unless && canAccess(item.unless)) && (isSchool || !item.schoolOnly))
      .map((item) => ({ ...item, title: t(`nav.${item.title}`) })),
  })).filter(({ items }) => items.length);
}
