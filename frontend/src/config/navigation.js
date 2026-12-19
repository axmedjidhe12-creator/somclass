import { useTranslation } from "react-i18next";
import { History, LayoutDashboard, Palette, School, Shield, UserCircle, Users } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";

// title and section: keys in i18n, nav
const NAVIGATION = [
  {
    section: "main",
    items: [
      { title: "dashboard", path: "/dashboard", icon: LayoutDashboard },
      { title: "schools", path: "/platform/schools", icon: School, permissions: ["platform.schools.view"] },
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
      .filter((item) => canAccess(item.permissions) && (isSchool || !item.schoolOnly))
      .map((item) => ({ ...item, title: t(`nav.${item.title}`) })),
  })).filter(({ items }) => items.length);
}
