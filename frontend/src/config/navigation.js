import { useSelector } from "react-redux";
import {
  LayoutDashboard,
  Users,
  Shield,
  Building2,
  Building,
  UserCircle,
  Settings,
} from "lucide-react";
import { filterNavByPermissions } from "@/utils/permissions";
import { selectCurrentPermissions } from "@/features/auth/store/authSlice";

export const useNavigation = () => {
  const permissions = useSelector((state) => state.common.permissions);
  const userPermissions = useSelector(selectCurrentPermissions);

  const navigation = [
    {
      section: "Main",
      items: [
        {
          title: "Dashboard",
          path: "/dashboard",
          icon: LayoutDashboard,
          permissions: ["Public Access"],
        },
      ],
    },
    {
      section: "Administration",
      items: [
        {
          title: "Users",
          path: "/users",
          icon: Users,
          permissions: permissions.user.view,
        },
        {
          title: "Roles",
          path: "/roles",
          icon: Shield,
          permissions: permissions.role.view,
        },
      ],
    },
    {
      section: "Account",
      items: [
        {
          title: "Profile",
          path: "/profile",
          icon: UserCircle,
          permissions: permissions.account.view,
        },
      ],
    },
    {
      section: "Settings",
      items: [
        {
          title: "Companies",
          path: "/companies",
          icon: Building2,
          permissions: permissions.company.view,
        },
        {
          title: "Clients",
          path: "/clients",
          icon: Building,
          permissions: permissions.client.view,
        },
        {
          title: "General",
          path: "/settings/general",
          icon: Settings,
          permissions: permissions.settings.view,
        },
      ],
    },
  ];

  const visibleNav = navigation
    .map((section) => ({
      ...section,
      items: filterNavByPermissions(section.items, userPermissions),
    }))
    .filter((section) => section.items.length > 0);

  const firstItem = visibleNav[0]?.items[0];
  const initialPath = firstItem?.path || "/";

  return {
    navigation,
    visibleNav,
    initialPath,
  };
};
