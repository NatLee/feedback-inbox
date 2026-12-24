import { ExternalLink, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "../api";
import { CopyButton, ErrorBanner, Loading, TabBar, useConfirm, useToast } from "../components/ui";
import { useApp } from "../context";
import { errorText, useAsync } from "../lib/hooks";
import type { Site } from "../types";
import { formsApi } from "./api";
import { IdentityIntegration } from "./IdentityIntegration";
import { OriginSettings } from "./OriginSettings";
import type { IntegrationFormat } from "./types";

const FORMATS: { key: IntegrationFormat; label: string; hint: string }[] = [
  { key: "iframe", label: "嵌入表單", hint: "把整張表單放進你的網頁。網頁的網址要先列在下方的「允許嵌入的來源」。" },
  { key: "html", label: "HTML", hint: "自己排版的表單，送出後前往感謝頁。欄位名稱要和範例相同。" },
  { key: "fetch", label: "JavaScript", hint: "在自己的程式裡送出。網頁的網址要先列在下方的「允許的來源」；不需要登入或 API 金鑰。" },
  { key: "curl", label: "curl", hint: "從命令列送一則，用來確認收件網址可用。" },
  { key: "node", label: "Node 後端", hint: "從伺服器送出，不受瀏覽器來源限制；要自己檢查輸入和登入狀態。" },
];

export function Integrations({
  site,
  admin,
  onChanged,
  onDirty,
}: {
  site: Site;
  admin: boolean;
  onChanged: (site: Site) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const { meta } = useApp();
  const toast = useToast();
  const [ask, dialog] = useConfirm();
  const [format, setFormat] = useState<IntegrationFormat>("html");
  const { data, error, stale } = useAsync(() => formsApi.integration(site.id, format), [site.id, site.key, format]);
  const endpoint = `${meta?.public_url || location.origin}/f/${site.key}`;
  const linkText = useRef<HTMLElement>(null);
  const codeText = useRef<HTMLPreElement>(null);

  const rotate = async () => {
    const ok = await ask({
      title: `更換「${site.name}」的表單網址？`,
      body: "舊網址會馬上失效：分享出去的連結打不開，網站上的表單也送不進來，要全部換成新的。已經收到的來信不受影響。",
      confirmLabel: "更換網址",
      danger: true,
    });
    if (!ok) return;
    try {
      onChanged(await api.rotateKey(site.id));
      toast("換成新的表單網址了，記得更新網站和分享的連結");
    } catch (e) {
      toast(errorText(e), "error");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="card p-4 sm:p-5">
        <h2 className="font-semibold">分享表單</h2>
        <p className="hint">沒有自己的網頁也能用：把這個連結給人，打開就能填最新發布的表單。</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code ref={linkText} className="share-link">
            {endpoint}
          </code>
          <CopyButton text={endpoint} label="複製連結" source={linkText} />
          <a className="btn btn-secondary" href={endpoint} target="_blank" rel="noreferrer noopener">
            <ExternalLink className="size-4" />
            開啟表單
          </a>
          {admin && (
            <button type="button" className="btn btn-ghost" onClick={() => void rotate()}>
              <RefreshCw className="size-4" />
              換網址
            </button>
          )}
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <h2 className="mb-2 font-semibold">放到自己的網站</h2>
        <TabBar label="整合方式" tabs={FORMATS} value={format} onChange={setFormat} />
        <p className="text-sm text-zinc-600 dark:text-zinc-300">{FORMATS.find((f) => f.key === format)?.hint}</p>
        {format === "iframe" && site.embed_origins.length === 0 && (
          <p className="ai-notice mt-3">目前沒有允許任何網站嵌入，貼上這段程式碼會顯示「尚未開放嵌入」。</p>
        )}
        {site.origin_mode === "legacy_public" && (
          <p className="ai-notice mt-3">舊版公開模式：目前接受所有瀏覽器來源。可以在下方改成精確來源限制。</p>
        )}
        {error && (
          <div className="mt-3">
            <ErrorBanner message={error} />
          </div>
        )}
        {(!data || stale) && !error && <Loading />}
        {data && !stale && (
          <>
            <div className="mt-4 mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="hint mt-0">對應已發布的版本 {data.version}</span>
              <CopyButton text={data.code} label="複製程式碼" source={codeText} />
            </div>
            <pre ref={codeText} className="code-block" tabIndex={0} aria-label="整合程式碼">
              {data.code}
            </pre>
          </>
        )}
      </section>

      {admin && <OriginSettings key={site.id} site={site} onSaved={onChanged} onDirty={onDirty} />}
      <IdentityIntegration siteId={site.id} endpoint={endpoint} admin={admin} />
      {dialog}
    </div>
  );
}
