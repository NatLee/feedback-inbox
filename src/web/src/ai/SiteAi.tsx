import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router';
import {ErrorBanner,Loading,TabBar,TabPanel} from '../components/ui';
import {dateTime} from '../lib/format';
import {useAsync} from '../lib/hooks';
import {aiApi} from './api';
import type {SiteAiContext} from './types';
import {ActionStatus,AiSection,Field,SaveButton,StateStamp,failureText,useAction} from './shared';
import {KnowledgeManager} from './Knowledge';
import {ReplyPolicy} from './ReplyPolicy';
function SettingsEditor({siteId,context,admin,onSaved,onDirty}:{siteId:number;context:SiteAiContext;admin:boolean;onSaved:()=>Promise<void>;onDirty:(dirty:boolean)=>void}){
 const[s,setS]=useState(context.settings);const[categories,setCategories]=useState(s.categories.join('\n'));const[tags,setTags]=useState(s.tags.join('\n'));const action=useAction();const parse=(v:string)=>v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const dirty=JSON.stringify({...s,categories:parse(categories),tags:parse(tags)})!==JSON.stringify(context.settings);useEffect(()=>{onDirty(dirty);return()=>onDirty(false);},[dirty,onDirty]);
 return <form className="space-y-5" onSubmit={e=>{e.preventDefault();void action.run(async()=>{await aiApi.settings(siteId,{...s,categories:parse(categories),tags:parse(tags)});await onSaved();});}}><fieldset disabled={!admin||action.busy} className="space-y-5">
 <div className="grid gap-4 sm:grid-cols-2"><label className="ai-editor flex gap-3"><input type="checkbox" className="mt-1" checked={s.enabled} onChange={e=>setS({...s,enabled:e.target.checked,...(!e.target.checked?{auto_mode:'off' as const}:{})})}/><span><strong className="block text-sm">啟用 AI 建議</strong><span className="hint">可手動分析來信；預設不傳送任何資料。</span></span></label><label className="ai-editor flex gap-3"><input type="checkbox" className="mt-1" checked={s.generate_on_receipt} disabled={!s.enabled} onChange={e=>setS({...s,generate_on_receipt:e.target.checked})}/><span><strong className="block text-sm">收到新來信後產生建議</strong><span className="hint">產生分類與草稿；寄送另外設定。</span></span></label></div>
 <Field label="這個網站使用的模型" hint="供應商需先啟用並通過目前版本的連線測試。"><select className="input" value={s.provider_id??''} onChange={e=>setS({...s,provider_id:e.target.value?Number(e.target.value):null})}><option value="">尚未選擇</option>{context.providers.map(p=><option key={p.id} value={p.id}>{p.name} · {p.model}{!p.enabled?'（已停用）':p.tested_revision!==p.revision?'（待測試）':''}</option>)}</select></Field>
 <fieldset><legend className="label">明確選擇可送往模型的欄位</legend><p className="hint mb-3">姓名、Email、電話等已知資料會以代號遮蔽；無法保證辨識自由文字中的所有個人資訊。IP、瀏覽器資訊、會員簽章與密鑰不會送出。</p><label className="mb-4 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={s.include_personal} onChange={e=>setS({...s,include_personal:e.target.checked,field_ids:e.target.checked?s.field_ids:s.field_ids.filter(id=>context.fields.find(f=>f.id===id)?.sensitivity==='public')})}/><span>允許選取標示為個人資料的欄位</span></label><div className="grid gap-2 sm:grid-cols-2">{context.fields.map(f=>{const forbidden=f.sensitivity==='sensitive'||(!s.include_personal&&f.sensitivity==='personal')||['member_id','reply_requested'].includes(f.key);return <label className={`flex items-start gap-2 ai-choice p-3 text-sm ${forbidden?'opacity-50':''}`} key={f.id}><input type="checkbox" className="mt-1" checked={s.field_ids.includes(f.id)} disabled={forbidden} onChange={e=>setS({...s,field_ids:e.target.checked?[...s.field_ids,f.id]:s.field_ids.filter(id=>id!==f.id)})}/><span>{f.label}<span className="hint block">{f.key} · {f.sensitivity==='public'?'一般':f.sensitivity==='personal'?'個人':'敏感'}</span></span></label>})}</div></fieldset>
 <div className="grid gap-4 sm:grid-cols-2"><Field label="允許分類（每行一項）"><textarea className="input min-h-28" value={categories} onChange={e=>setCategories(e.target.value)}/></Field><Field label="允許標籤（每行一項）"><textarea className="input min-h-28" value={tags} onChange={e=>setTags(e.target.value)}/></Field></div>
 <div className="grid gap-4 sm:grid-cols-3"><Field label="每日 AI 嘗試上限（UTC）"><input className="input" type="number" min={1} max={1000} value={s.daily_attempt_limit} onChange={e=>setS({...s,daily_attempt_limit:Number(e.target.value)})}/></Field><Field label="單次逾時（秒）"><input className="input" type="number" min={5} max={120} value={s.timeout_seconds} onChange={e=>setS({...s,timeout_seconds:Number(e.target.value)})}/></Field><Field label="單次輸出 token 上限" hint="模型的思考也算在內。"><input className="input" type="number" min={128} max={16000} value={s.max_output_tokens} onChange={e=>setS({...s,max_output_tokens:Number(e.target.value)})}/></Field></div>
 <div className="border-t border-zinc-200 pt-5 dark:border-zinc-700"><span className="section-index">自動寄送</span><h3 className="font-semibold">只寄出已核准的固定範本</h3><p className="hint mt-2">需有後端驗證的 Email、明確回覆意願、唯一規則、無風險分析及有效額度。模型自由文字一律留給人工審核。啟用或恢復只適用之後的新來信。</p>
 {!context.capabilities.auto_send_enabled&&<p className="ai-notice mt-3">部署尚未開啟 FI_AI_AUTO_SEND_ENABLED，自動寄送無法啟用。</p>}{!context.capabilities.smtp_ready&&<p className="ai-notice mt-3">尚未設定 SMTP，目前可整理草稿，無法寄送。</p>}
 <label className="my-4 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={s.auto_mode==='auto_template'} disabled={!s.enabled||!context.capabilities.auto_send_enabled||!context.capabilities.smtp_ready} onChange={e=>setS({...s,auto_mode:e.target.checked?'auto_template':'off'})}/><span>啟用未來來信的範本自動回覆</span></label><Field label="每日自動回覆保留上限（UTC）" hint="額度包含已排入佇列的回覆；同一收件者每個網站 24 小時最多一次。"><input className="input max-w-40" type="number" min={1} max={200} value={s.auto_daily_limit} onChange={e=>setS({...s,auto_daily_limit:Number(e.target.value)})}/></Field><p className="hint mt-3">儲存關閉會取消尚未開始傳送的自動回覆；傳送中的郵件無法收回。</p></div>
 {admin&&<SaveButton busy={action.busy} disabled={!dirty}>{s.auto_mode==='auto_template'&&context.settings.auto_mode==='off'?'儲存並啟用未來自動回覆':'儲存 AI 與回覆設定'}</SaveButton>}
 </fieldset><ActionStatus action={action}/>{!admin&&<p className="hint">只有管理員可以修改網站 AI 設定。</p>}</form>;
}
function Jobs({ siteId }: { siteId: number }) {
  const { data, error, reload } = useAsync(() => aiApi.jobs(siteId), [siteId]);
  const kinds: Record<string, string> = { analysis: "AI 分析", reply: "客戶回覆" };
  return (
    <AiSection
      eyebrow="工作紀錄"
      title="每個工作都有明確結果"
      action={
        <button type="button" className="btn btn-secondary" onClick={() => void reload()}>
          重新整理
        </button>
      }
    >
      {error && <ErrorBanner message={error} />}
      {!data && !error && <Loading />}
      {data?.items.length === 0 && <p className="ai-empty">尚無背景工作。</p>}
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-700">
        {data?.items.map((job) => (
          <li className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm" key={job.id}>
            <div className="min-w-0">
              <strong>
                {kinds[job.kind] ?? "團隊通知"} #{job.id}
              </strong>
              <p className="hint">
                {dateTime(job.created_at)}・試了 {job.attempt} 次{job.error_code && `・${failureText(job.error_code)}`}
              </p>
            </div>
            <StateStamp state={job.state} />
          </li>
        ))}
      </ul>
    </AiSection>
  );
}

const VIEWS = [
  { key: "settings", label: "資料與寄送開關" },
  { key: "knowledge", label: "核准知識" },
  { key: "templates", label: "回覆範本" },
  { key: "rules", label: "自動規則" },
  { key: "jobs", label: "工作紀錄" },
] as const;
type View = (typeof VIEWS)[number]["key"];

export function SiteAi({ siteId, admin, onDirty }: { siteId: number; admin: boolean; onDirty: (dirty: boolean) => void }) {
  const { data, error, reload } = useAsync(() => aiApi.context(siteId), [siteId]);
  const [params, setParams] = useSearchParams();
  const requested = params.get("view");
  const view: View = VIEWS.find((v) => v.key === requested)?.key ?? "settings";
  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => onDirty(unsaved), [unsaved, onDirty]);
  const show = (next: View) => setParams({ tab: "ai", ...(next === "settings" ? {} : { view: next }) });
  if (!data) return error ? <ErrorBanner message={error} /> : <Loading />;
  const { settings } = data;
  return (
    <div>
      {error && <ErrorBanner message={error} />}
      <TabBar
        label="AI 工作流程"
        value={view}
        onChange={show}
        tabs={VIEWS.map((v) => ({ ...v, unsaved: v.key === "settings" && unsaved }))}
      />
      <TabPanel active={view === "settings"} unsaved={unsaved}>
        <AiSection
          eyebrow="網站 AI"
          title="先決定資料與權限，再開始分析"
          hint={`設定版本 ${settings.revision}・${settings.enabled ? "AI 已啟用" : "AI 尚未啟用"}・${settings.auto_mode === "off" ? "自動寄送關閉" : "範本自動寄送啟用"}`}
          action={
            admin ? (
              <Link className="btn btn-secondary" to="/settings">
                管理供應商
              </Link>
            ) : undefined
          }
        >
          <SettingsEditor key={settings.revision} siteId={siteId} context={data} admin={admin} onSaved={reload} onDirty={setUnsaved} />
        </AiSection>
      </TabPanel>
      {(view === "knowledge" || view === "templates") && (
        <KnowledgeManager key={view} siteId={siteId} admin={admin} kind={view} onChanged={reload} />
      )}
      {view === "rules" && <ReplyPolicy siteId={siteId} context={data} admin={admin} onChanged={reload} />}
      {view === "jobs" && <Jobs siteId={siteId} />}
    </div>
  );
}
