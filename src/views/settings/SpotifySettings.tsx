import { useEffect, useId, useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { openExternal, spotifySetClientId, spotifySignIn, spotifySignOut, spotifyStatus, type SpotifyAccount } from "../../lib/bridge";
import { useT } from "../../lib/i18n";
import { spotifyStatusText } from "../../lib/spotifyLibrary";

export function SpotifySettings() {
  const t = useT();
  const redirectLabel = useId();
  const [account, setAccount] = useState<SpotifyAccount | null>(null);
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState<"signIn" | "save" | "disconnect" | null>(null);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    spotifyStatus().then((next) => {
      if (live) {
        setAccount(next);
        setClientId(next.ownClientId ?? "");
      }
    }).catch(() => {
      if (live) setMessage(t("settings.spotify.loadError"));
    });
    return () => { live = false; };
  }, []);

  async function update(action: "signIn" | "disconnect" | "save") {
    setBusy(action);
    setMessage("");
    try {
      const next = action === "save" ? await spotifySetClientId(clientId.trim())
        : action === "disconnect" ? await spotifySignOut() : await spotifySignIn();
      setAccount(next);
      setClientId(next.ownClientId ?? "");
      if (action === "save") setMessage(t("settings.spotify.saved"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  }

  async function copyRedirect() {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.redirectUri);
      setCopied(true);
    } catch {
      setMessage(t("settings.spotify.copyError"));
    }
  }

  const value = clientId.trim();
  const invalid = value.length > 0 && !/^[a-f0-9]{32}$/i.test(value);
  const changed = value !== (account?.ownClientId ?? "");
  return (
    <section aria-label={t("settings.spotify.name")} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-body font-medium">{t("settings.spotify.name")}</h3>
          <p role="status" className="text-meta text-ink-2">
            {account && !account.configured ? t("settings.spotify.unavailable") : spotifyStatusText(account, busy === "signIn") || (!message ? t("settings.spotify.loading") : "")}
          </p>
          {account?.configured && (
            <p className="text-meta text-ink-2">{t(account.ownClientId ? "settings.spotify.ownActive" : "settings.spotify.builtInActive")}</p>
          )}
        </div>
        {account?.signedIn && (
          <div className="shrink-0">
            <Button disabled={!!busy} onClick={() => void update("disconnect")}>{t("settings.action.disconnect")}</Button>
          </div>
        )}
        {account && !account.signedIn && account.configured && (
          <div className="shrink-0">
            <Button disabled={!!busy} onClick={() => void update("signIn")}>{t("settings.spotify.connect")}</Button>
          </div>
        )}
      </div>
      {account && (
        <details className="group">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">{t("settings.spotify.ownSetup")}</span>
            <span className="shrink-0 group-open:rotate-180">
              <Icon icon={CaretDown} />
            </span>
          </summary>
          <ol className="mb-4 list-decimal space-y-2 pl-5 text-meta text-ink-2">
            <li>
              {t("settings.spotify.stepCreate")}{" "}
              <a href="https://developer.spotify.com/dashboard" className="text-ink-1 underline"
                onClick={(event) => {
                  event.preventDefault();
                  void openExternal(event.currentTarget.href).catch(() => setMessage(t("settings.spotify.dashboardError")));
                }}>
                {t("settings.spotify.dashboard")}
              </a>
            </li>
            <li>{t("settings.spotify.stepRedirect")}</li>
            <li>{t("settings.spotify.stepUsers")}</li>
            <li>{t("settings.spotify.stepClient")}</li>
          </ol>
          <div className="mb-4">
            <label id={redirectLabel} className="block text-meta">{t("settings.spotify.redirect")}</label>
            <div className="mt-1 flex items-center gap-2">
              <input readOnly aria-labelledby={redirectLabel} value={account.redirectUri}
                onFocus={(event) => event.currentTarget.select()}
                className="h-10 min-w-0 flex-1 select-all rounded-lg border border-separator bg-surface px-3 font-mono text-meta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              <Button onClick={() => void copyRedirect()}>{t(copied ? "settings.action.copied" : "settings.action.copy")}</Button>
            </div>
          </div>
          <label className="block text-meta">{t("settings.spotify.clientId")}
            <input value={clientId} onChange={(event) => setClientId(event.target.value)} disabled={!!busy}
              spellCheck={false} autoCapitalize="none" autoComplete="off" aria-invalid={invalid}
              className="my-1 block min-h-10 w-full select-text rounded-lg border border-separator bg-surface px-3 text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          </label>
          <p className="mb-2 text-meta text-ink-2">
            {t(invalid ? "settings.spotify.invalidId" : account.ownClientId ? "settings.spotify.clearId" : account.configured ? "settings.spotify.overrideId" : "settings.spotify.requiredId")}
          </p>
          {(!changed || account.signedIn) && (
            <p className="mb-2 text-meta text-ink-2">
              {t(changed ? "settings.spotify.signOutOnChange" : "settings.spotify.noChanges")}
            </p>
          )}
          <Button disabled={!!busy || invalid || !changed} onClick={() => void update("save")}>{t("dialog.save")}</Button>
        </details>
      )}
      {message && <p role="status" className="text-meta">{message}</p>}
    </section>
  );
}
