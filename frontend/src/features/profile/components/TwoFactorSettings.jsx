import { useState } from "react";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon, DownloadIcon } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useConfirmTwoFactorMutation,
  useNewRecoveryCodesMutation,
  useSetUpTwoFactorMutation,
  useTurnOffTwoFactorMutation,
} from "@/features/auth/api/authApiSlice";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useApiAction } from "@/hooks/useApiAction";

/** Asks for the password, a code, or both, and gives them to `onSubmit`. */
function ProofForm({ fields, submitLabel, loading, onSubmit }) {
  const { t } = useTranslation();
  const schema = {
    ...(fields.includes("password") && {
      password: { type: "password", label: t("auth.currentPassword"), autoComplete: "current-password", fullWidth: true, required: true },
    }),
    ...(fields.includes("code") && {
      code: {
        type: "text",
        label: t("twoFactor.code"),
        placeholder: t("twoFactor.codePlaceholder"),
        autoComplete: "one-time-code",
        fullWidth: true,
        required: true,
      },
    }),
  };
  const [formData, setFormData] = useState(() => buildInitialFormData(schema));

  return (
    <SchemaForm
      plain
      schema={schema}
      formData={formData}
      setFormData={setFormData}
      onSubmit={() => onSubmit(Object.fromEntries(fields.map((name) => [name, formData[name].value])))}
      submitLabel={submitLabel}
      loading={loading}
    />
  );
}

/** Shown once: the way in when the phone is lost. */
function RecoveryCodes({ codes, onDone }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h4 className="font-semibold">{t("twoFactor.recoveryTitle")}</h4>
        <p className="text-sm text-muted-foreground">{t("twoFactor.recoveryHint")}</p>
      </div>
      <ul className="grid gap-x-6 gap-y-2 rounded-lg border p-4 font-mono text-sm select-text sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={copy}>
          {copied ? <CheckIcon /> : <CopyIcon />}
          {t(copied ? "common.copied" : "common.copy")}
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<a href={`data:text/plain,${encodeURIComponent(text)}`} download="somclass-recovery-codes.txt" />}
        >
          <DownloadIcon />
          {t("twoFactor.download")}
        </Button>
        <Button onClick={onDone}>{t("twoFactor.saved")}</Button>
      </div>
    </div>
  );
}

/**
 * The second step at sign-in: a code from an app on the phone. Turning it on
 * goes password → QR code → first code → recovery codes.
 */
export function TwoFactorSettings({ onDone }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const { two_factor: state } = useSelector(selectCurrentUser);
  const [setUp, settingUp] = useSetUpTwoFactorMutation();
  const [confirm, confirming] = useConfirmTwoFactorMutation();
  const [newCodes, renewing] = useNewRecoveryCodesMutation();
  const [turnOff, turningOff] = useTurnOffTwoFactorMutation();
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  // "codes" or "off" while its form is open
  const [change, setChange] = useState(null);

  if (codes) {
    const done = () => {
      setCodes(null);
      onDone?.();
    };
    return <RecoveryCodes codes={codes} onDone={done} />;
  }

  if (setup) {
    const handleConfirm = async (body) => {
      const result = await run(confirm(body), t("twoFactor.turnedOn"));
      if (!result) return;
      setSetup(null);
      setCodes(result.recovery_codes);
    };
    return (
      <div className="flex flex-col gap-4">
        <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm">
          <li>{t("twoFactor.stepApp")}</li>
          <li>
            {t("twoFactor.stepScan")}
            <div className="mt-3 w-fit rounded-lg border bg-white p-3">
              <QRCodeSVG value={setup.uri} size={176} title={t("twoFactor.qr")} />
            </div>
            <p className="mt-3 text-muted-foreground">{t("twoFactor.byHand")}</p>
            <code className="font-mono break-all select-text" data-testid="two-factor-key">
              {setup.secret.match(/.{1,4}/g).join(" ")}
            </code>
          </li>
          <li>{t("twoFactor.stepCode")}</li>
        </ol>
        <ProofForm key="confirm" fields={["code"]} submitLabel={t("twoFactor.turnOn")} loading={confirming.isLoading} onSubmit={handleConfirm} />
      </div>
    );
  }

  if (!state.enabled) {
    const handleStart = async (body) => {
      const result = await run(setUp(body));
      if (result) setSetup(result);
    };
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("twoFactor.explain")}</p>
        <ProofForm key="start" fields={["password"]} submitLabel={t("twoFactor.start")} loading={settingUp.isLoading} onSubmit={handleStart} />
      </div>
    );
  }

  const handleChange = async (body) => {
    const result =
      change === "off" ? await run(turnOff(body), t("twoFactor.turnedOff")) : await run(newCodes(body));
    if (!result) return;
    setChange(null);
    if (result.recovery_codes) setCodes(result.recovery_codes);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="success">{t("twoFactor.on")}</Badge>
        {t("twoFactor.onHint")}
      </div>
      {change ? (
        <>
          <p className="text-sm text-muted-foreground">{t(change === "off" ? "twoFactor.offHint" : "twoFactor.renewHint")}</p>
          <ProofForm
            key={change}
            fields={["password", "code"]}
            submitLabel={t(change === "off" ? "twoFactor.turnOff" : "twoFactor.renew")}
            loading={renewing.isLoading || turningOff.isLoading}
            onSubmit={handleChange}
          />
          <Button variant="ghost" className="w-fit" onClick={() => setChange(null)}>
            {t("common.cancel")}
          </Button>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setChange("codes")}>
            {t("twoFactor.renew")}
          </Button>
          <Button variant="outline" onClick={() => setChange("off")}>
            {t("twoFactor.turnOff")}
          </Button>
        </div>
      )}
    </div>
  );
}
