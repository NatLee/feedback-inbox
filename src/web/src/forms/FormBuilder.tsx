import { Plus, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, ErrorBanner, Loading, Spinner, useConfirm, useToast } from "../components/ui";
import { dateTime } from "../lib/format";
import { errorText, useAsync } from "../lib/hooks";
import { formsApi } from "./api";
import { FieldRow, Labeled } from "./FieldRow";
import { FormPreview } from "./FormPreview";
import { MAX_FIELDS, PRESETS, checkSchema, newField, nextKey, sameSchema, type Preset } from "./schema";
import type { FormDraft, FormField, FormSchema, FormState, FormVersion } from "./types";

function Editor({
  siteId,
  published,
  draft,
  versions,
  onChanged,
  onDirty,
}: {
  siteId: number;
  published: FormVersion;
  draft: FormDraft;
  versions: FormVersion[];
  onChanged: () => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const [ask, dialog] = useConfirm();
  const [schema, setSchema] = useState<FormSchema>(() => structuredClone(draft.schema));
  // 上一次存進伺服器的草稿；和它比對才知道有沒有還沒存的修改
  const [saved, setSaved] = useState<FormDraft>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 同時只打開一個欄位 */
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  // 版本由新到舊，所以同一個欄位會先找到最近一次的設定
  const known = (versions.length > 0 ? versions : [published]).flatMap((v) => v.schema.fields);
  const dirty = !sameSchema(schema, saved.schema);
  const unpublished = dirty || !sameSchema(schema, published.schema);
  const problems = checkSchema(schema, known);
  const removed = known.filter(
    (f, i) =>
      known.findIndex((k) => k.id === f.id) === i &&
      !schema.fields.some((s) => s.id === f.id || s.key === f.key) &&
      !PRESETS.some((p) => p.key === f.key),
  );
  const full = schema.fields.length >= MAX_FIELDS;

  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  useEffect(() => {
    // 重新載入後拿到新的草稿。自己存的內容相同，只更新版次；別人改過而這裡還有沒存的修改時不接手，
    // 讓儲存去撞版次衝突，不會默默蓋掉對方的內容。
    if (dirty && !sameSchema(draft.schema, saved.schema)) return;
    if (!dirty) setSchema(structuredClone(draft.schema));
    setSaved(draft);
  }, [draft]);
  useEffect(() => {
    if (!focusId) return;
    const body = list.current?.querySelector('[data-open="true"] .field-body');
    (body?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? body?.querySelector<HTMLElement>("input"))?.focus();
    setFocusId(null);
  }, [focusId]);

  const update = (patch: Partial<FormSchema>) => setSchema((s) => ({ ...s, ...patch }));
  const edit = (id: string, patch: Partial<FormField>) =>
    setSchema((s) => ({ ...s, fields: s.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  const append = (field: FormField) => {
    setSchema((s) => ({ ...s, fields: [...s.fields, field] }));
    setOpenId(field.id);
    setFocusId(field.id);
  };
  const addPreset = (key: Preset) => {
    // 以前發布過就沿用那一欄，舊資料才接得上
    const previous = known.find((f) => f.key === key);
    const kind = key === "email" ? "email" : key === "reply_requested" ? "checkbox" : "text";
    append(previous ? structuredClone(previous) : newField(key, PRESETS.find((p) => p.key === key)?.label, kind));
  };
  const move = (index: number, delta: -1 | 1) => {
    const fields = [...schema.fields];
    [fields[index], fields[index + delta]] = [fields[index + delta], fields[index]];
    update({ fields });
  };
  const remove = async (field: FormField) => {
    const locked = known.some((f) => f.id === field.id);
    const ok = await ask({
      title: `移除欄位「${field.label.trim() || field.key}」？`,
      body: locked
        ? "發布之後，新的表單不會再收這一欄；已經收到的來信不受影響。之後可以從「加回先前的欄位」放回來。"
        : "這一欄還沒發布過，移除之後設定就沒有了。",
      confirmLabel: "移除欄位",
      danger: true,
    });
    if (ok) setSchema((s) => ({ ...s, fields: s.fields.filter((f) => f.id !== field.id) }));
  };

  const save = async (publish: boolean) => {
    if (problems.count > 0) {
      const first = schema.fields.find((f) => problems.fields[f.id]);
      if (first && Object.keys(problems.form).length === 0) {
        setOpenId(first.id);
        setFocusId(first.id);
      }
      setError(`還有 ${problems.count} 個地方要改，改好才能${publish ? "發布" : "儲存"}。`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let revision = saved.revision;
      if (dirty) {
        const next = await formsApi.save(siteId, revision, schema);
        revision = next.revision;
        // 用畫面上的內容當基準：伺服器存的就是這一份
        setSaved({ revision, schema });
      }
      if (publish) await formsApi.publish(siteId, revision);
      toast(publish ? "表單已發布" : "草稿已儲存");
      await onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const status = dirty
    ? "有還沒儲存的修改"
    : unpublished
      ? "草稿存好了，訪客看到的還是上一版"
      : "草稿和訪客看到的一樣";
  return (
    <>
      <div className="builder-bar">
        <div className="min-w-0" role="group" aria-label="發布狀態">
          <Badge tone={unpublished ? "amber" : "green"}>已發布 · v{published.version}</Badge>
          <span className="builder-status">{status}</span>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy || !dirty} onClick={() => void save(false)}>
            儲存草稿
          </button>
          <button type="button" className="btn btn-primary" disabled={busy || !unpublished} onClick={() => void save(true)}>
            {busy && <Spinner />}發布表單
          </button>
        </div>
      </div>
      {error && <ErrorBanner message={error} />}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.7fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="card grid gap-3 p-4 sm:grid-cols-2 sm:p-5" aria-label="表單文字">
            <Labeled label="表單標題" problem={problems.form.title}>
              {(p) => <input {...p} className="input" maxLength={60} value={schema.title} onChange={(e) => update({ title: e.target.value })} />}
            </Labeled>
            <Labeled label="送出按鈕" problem={problems.form.submit_label}>
              {(p) => <input {...p} className="input" maxLength={40} value={schema.submit_label} onChange={(e) => update({ submit_label: e.target.value })} />}
            </Labeled>
            <Labeled label="表單說明" problem={problems.form.description} className="sm:col-span-2">
              {(p) => (
                <textarea {...p} className="input" rows={2} maxLength={1000} value={schema.description} onChange={(e) => update({ description: e.target.value })} />
              )}
            </Labeled>
            <Labeled label="收件回執" problem={problems.form.success_message} hint="送出之後訪客看到的一句話。" className="sm:col-span-2">
              {(p) => <input {...p} className="input" maxLength={1000} value={schema.success_message} onChange={(e) => update({ success_message: e.target.value })} />}
            </Labeled>
          </section>

          <section className="card field-list" aria-label="表單欄位">
            <header>
              <h2>欄位</h2>
              <span>
                {schema.fields.length} / {MAX_FIELDS}
              </span>
            </header>
            <div ref={list}>
              {schema.fields.map((field, index) => (
                <FieldRow
                  key={field.id}
                  field={field}
                  open={openId === field.id}
                  locked={known.some((f) => f.id === field.id)}
                  first={index === 0}
                  last={index === schema.fields.length - 1}
                  problems={problems.fields[field.id]}
                  onToggle={() => setOpenId(openId === field.id ? null : field.id)}
                  onEdit={(patch) => edit(field.id, patch)}
                  onMove={(delta) => move(index, delta)}
                  onRemove={() => void remove(field)}
                />
              ))}
            </div>
            {problems.form.fields && <p className="field-problem px-5">{problems.form.fields}</p>}
            <footer>
              <button type="button" className="btn btn-secondary" disabled={full} onClick={() => append(newField(nextKey([...schema.fields, ...known].map((f) => f.key))))}>
                <Plus className="size-4" /> 新增欄位
              </button>
              {PRESETS.filter((p) => !schema.fields.some((f) => f.key === p.key)).map((p) => (
                <button type="button" key={p.key} className="btn btn-ghost" disabled={full} onClick={() => addPreset(p.key)}>
                  {p.button}
                </button>
              ))}
            </footer>
            {removed.length > 0 && (
              <div className="field-restore" role="group" aria-label="加回先前的欄位">
                <p>加回先前的欄位</p>
                {removed.map((field) => (
                  <button type="button" key={field.id} className="btn btn-secondary" disabled={full} onClick={() => append(structuredClone(field))}>
                    <RotateCcw className="size-4" /> {field.label}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
        <div className="builder-preview">
          <FormPreview schema={schema} />
        </div>
      </div>
      {dialog}
    </>
  );
}

function History({ state, onRetire }: { state: FormState; onRetire: (version: number) => Promise<void> }) {
  const [ask, dialog] = useConfirm();
  const versions = state.versions ?? [];
  const retire = async (version: number) => {
    const ok = await ask({
      title: `停用版本 ${version}？`,
      body: (
        <ul className="list-inside list-disc">
          <li>網站上還在用版本 {version} 的程式碼，送出時會收到錯誤，訪客的訊息進不來。</li>
          <li>用版本 {version} 收到的來信，不能再執行 AI 分析。</li>
          <li>停用之後不能恢復。</li>
        </ul>
      ),
      confirmLabel: `停用版本 ${version}`,
      danger: true,
    });
    if (ok) await onRetire(version);
  };
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="font-semibold">發布紀錄</h2>
      <p className="hint">指定舊版本的程式碼在停用之前都還能送出。確定網站都換成新版之後，再停用舊的。</p>
      <ul className="version-list">
        {versions.map((v) => (
          <li key={v.id}>
            <strong>v{v.version}</strong>
            <span>{dateTime(v.published_at)}</span>
            {v.id === state.published.id ? (
              <Badge tone="green">目前版本</Badge>
            ) : v.retired_at ? (
              <Badge>已停用</Badge>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => void retire(v.version)}>
                停用版本 {v.version}
              </button>
            )}
          </li>
        ))}
      </ul>
      {dialog}
    </section>
  );
}

export function FormBuilder({ siteId, admin, onDirty }: { siteId: number; admin: boolean; onDirty: (dirty: boolean) => void }) {
  const { data, error, reload } = useAsync(() => formsApi.get(siteId), [siteId]);
  const toast = useToast();
  const retire = async (version: number) => {
    try {
      await formsApi.retire(siteId, version);
      toast(`版本 ${version} 已停用`);
      await reload();
    } catch (e) {
      toast(errorText(e), "error");
    }
  };
  if (!data) return error ? <ErrorBanner message={error} /> : <Loading />;
  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} />}
      {admin && data.draft ? (
        <Editor
          key={siteId}
          siteId={siteId}
          published={data.published}
          draft={data.draft}
          versions={data.versions ?? []}
          onChanged={reload}
          onDirty={onDirty}
        />
      ) : (
        <>
          <div>
            <Badge tone="green">已發布 · v{data.published.version}</Badge>
          </div>
          <div className="max-w-2xl">
            <FormPreview schema={data.published.schema} />
          </div>
        </>
      )}
      {admin && (data.versions?.length ?? 0) > 1 && <History state={data} onRetire={retire} />}
    </div>
  );
}
