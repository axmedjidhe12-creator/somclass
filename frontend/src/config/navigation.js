import { useTranslation } from "react-i18next";
import {
  BookOpen,
  CalendarDays,
  Contact,
  DoorOpen,
  GraduationCap,
  History,
  LayoutDashboard,
  Palette,
  School,
  Shield,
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
      { title: "appearance", path: "/settings/appearance", icon: Palette, permissions: ["Preferences"] },
      { title: "profile", path: "/profile", icon: UserCircle },
    ],
  },
];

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
