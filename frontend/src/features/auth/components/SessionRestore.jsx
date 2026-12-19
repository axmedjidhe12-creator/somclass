import { useCallback, useEffect } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useTranslation } from "react-i18next";
import { refreshSession } from "@/app/api/apiSlice";
import {
  SESSION_KEY,
  logOut,
  selectAuthStatus,
  selectCurrentUser,
  setStatus,
} from "@/features/auth/store/authSlice";

/** Restores the session after a reload, and follows sign-outs in other tabs. */
export default function SessionRestore({ children }) {
  const dispatch = useDispatch();
  const store = useStore();
  const { i18n } = useTranslation();
  const status = useSelector(selectAuthStatus);
  const language = useSelector(selectCurrentUser)?.language;

  const restore = useCallback(async () => {
    const result = await refreshSession(store);
    if (result === "offline") dispatch(setStatus("offline"));
  }, [store, dispatch]);

  useEffect(() => {
    if (status === "restoring") restore();
  }, [status, restore]);

  useEffect(() => {
    const onStorage = ({ key, newValue }) => {
      if (key === SESSION_KEY && newValue === null) dispatch(logOut());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [dispatch]);

  // The language chosen on the account follows the user to a new device.
  useEffect(() => {
    if (language) i18n.changeLanguage(language);
  }, [language, i18n]);

  return children;
}
