import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { ErrorBanner, Spinner, useToast } from "../components/ui";
import { parseLines } from "../lib/format";
import { errorText } from "../lib/hooks";
import type { Site } from "../types";

const fromSite = (site: Site) => ({
  origins: site.allowed_origins.join("\n"),
  embeds: site.embed_origins.join("\n"),
  redirect: site.redirect_url,
  active: site.active,
  exact: site.origin_mode === "exact",
});

/** 誰可以送、誰可以嵌入、送出後去哪裡。 */
export function OriginSettings({
  site,
  onSaved,
  onDirty,
}: {
  site: Site;
  onSaved: (site: Site) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState(() => fromSite(site));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = JSON.stringify(form) !== JSON.stringify(fromSite(site));
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = await api.updateSite(site.id, {
        active: form.active,
        origin_mode: form.exact ? "exact" : undefined,
        allowed_origins: parseLines(form.origins),
        embed_origins: parseLines(form.embeds),
        redirect_url: form.redirect.trim(),
      });
      // 伺服器會整理網址（只留來源的部分），畫面換成實際存下來的內容
      setForm(fromSite(saved));
      onSaved(saved);
      toast("設定存好了");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={(e) => void save(e)}>
      <header className="card-heading">
        <h2>來源與送出後</h2>
        <p>從分享連結打開的表單不受這裡的來源限制。</p>
      </header>
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <div>
          <label className="label" htmlFor="site-origins">
            允許的來源
          </label>
          <textarea
            id="site-origins"
            className="input min-h-24 font-mono text-xs"
            placeholder={"https://www.example.com\nhttps://example.com"}
            value={form.origins}
            onChange={(e) => change({ origins: e.target.value })}
          />
          <p className="hint">哪些網站可以用自己的表單送進來。一行一個，要有 https://；留白就只收分享連結送出的。</p>
          {site.origin_mode === "legacy_public" && (
            <label className="mt-2 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={form.exact} onChange={(e) => change({ exact: e.target.checked })} />
              將舊版公開模式改為精確來源限制
            </label>
          )}
        </div>
        <div>
          <label className="label" htmlFor="site-embeds">
            允許嵌入的來源
          </label>
          <textarea
            id="site-embeds"
            className="input min-h-24 font-mono text-xs"
            placeholder="https://www.example.com"
            value={form.embeds}
            onChange={(e) => change({ embeds: e.target.value })}
          />
          <p className="hint">哪些網站可以用 iframe 嵌入表單。和左邊分開設定；留白就不開放嵌入。</p>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="site-redirect">
            送出後轉去的網址
          </label>
          <input
            id="site-redirect"
            className="input"
            type="url"
            placeholder="https://www.example.com/thanks"
            value={form.redirect}
            onChange={(e) => change({ redirect: e.target.value })}
          />
          <p className="hint">留白就顯示內建的感謝頁。嵌入的表單一律用內建的感謝頁，不會離開你的網頁。</p>
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm sm:col-span-2">
          <input type="checkbox" className="mt-1 size-4" checked={form.active} onChange={(e) => change({ active: e.target.checked })} />
          <span>
            收新的訊息
            <span className="hint mt-0 block">關掉之後表單會顯示已關閉，已經收到的訊息都還在。</span>
          </span>
        </label>
        {error && (
          <div className="sm:col-span-2">
            <ErrorBanner message={error} />
          </div>
        )}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary" disabled={busy || !dirty}>
            {busy && <Spinner />}儲存設定
          </button>
          {dirty && <span className="hint mt-0">有還沒儲存的修改</span>}
        </div>
      </div>
    </form>
  );
}
