import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { LanguageSwitch } from "@/components/language-switch";
import { ModeToggle } from "@/components/mode-toggle";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { useAppName } from "@/hooks/useBranding";

export default function LoginPage({ platform }) {
  const appName = useAppName();

  return (
    <div className="flex min-h-svh flex-col bg-muted/40 p-4">
      <div className="flex justify-end gap-2">
        <LanguageSwitch />
        <ModeToggle />
      </div>
      <div className="m-auto flex w-full max-w-sm flex-col gap-6 py-6">
        <Link to="/" className="flex items-center gap-2 self-center font-medium">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap className="size-4" />
          </span>
          {appName}
        </Link>
        <LoginForm platform={platform} />
      </div>
    </div>
  );
}
