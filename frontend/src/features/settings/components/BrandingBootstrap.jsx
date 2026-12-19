import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectAuthStatus, selectCurrentUser } from "@/features/auth/store/authSlice";
import { useGetPublicBrandingQuery } from "@/features/settings/api/brandingApiSlice";
import { setBranding } from "@/features/settings/store/brandingSlice";

/** SOMclass's own look for visitors. A session brings its school's look. */
export default function BrandingBootstrap() {
  const dispatch = useDispatch();
  const isGuest = useSelector((state) => selectAuthStatus(state) === "ready" && !selectCurrentUser(state));
  const { data } = useGetPublicBrandingQuery(undefined, { skip: !isGuest });

  useEffect(() => {
    if (isGuest && data) dispatch(setBranding(data));
  }, [isGuest, data, dispatch]);

  return null;
}
