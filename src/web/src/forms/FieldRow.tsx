import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useId, type ReactNode } from "react";
import { KINDS, MAX_OPTIONS, kindDefaults, kindLabel, lengthLimit, nextKey, optionProblem, type FieldProblems } from "./schema";
import type { FieldKind, FormField } from "./types";

/** 標籤＋輸入框＋（有問題時）說明要改什麼。 */
export function Labeled({
  label,
  problem,
  hint,
  className = "",
  children,
}: {
  label: string;
  problem?: string;
  hint?: ReactNode;
  className?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode;
}) {
  const id = useId();
  const described = problem || hint ? `${id}-note` : undefined;
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children({ id, "aria-invalid": !!problem, "aria-describedby": described })}
      {(problem || hint) && (
        <p id={described} className={problem ? "field-problem" : "hint"}>
          {problem ?? hint}
        </p>
      )}
    </div>
  );
}

function Options({ field, onEdit }: { field: FormField; onEdit: (patch: Partial<FormField>) => void }) {
  const { options } = field;
  const change = (index: number, patch: Partial<FormField["options"][number]>) =>
    onEdit({ options: options.map((o, i) => (i === index ? { ...o, ...patch } : o)) });
  return (
    <fieldset className="sm:col-span-2">
      <legend className="label">選項</legend>
      <p className="hint mt-0 mb-2">訪客看到「顯示名稱」；「值」是寫進資料和自動規則比對用的代號。</p>
      <div className="option-row option-head" aria-hidden="true">
        <span>顯示名稱</span>
        <span>值</span>
        <span />
      </div>
      {options.map((option, index) => {
        const bad = !!optionProblem(options, index);
        return (
          <div className="option-row" key={index}>
            <input
              className="input"
              aria-label={`第 ${index + 1} 個選項的顯示名稱`}
              aria-invalid={bad && !option.label.trim()}
              maxLength={100}
              value={option.label}
              onChange={(e) => change(index, { label: e.target.value })}
            />
            <input
              className="input font-mono text-xs"
              aria-label={`第 ${index + 1} 個選項的值`}
              aria-invalid={bad && !!option.label.trim()}
              maxLength={80}
              value={option.value}
              onChange={(e) => change(index, { value: e.target.value })}
            />
            <button
              type="button"
              className="btn btn-ghost px-2"
              aria-label={`移除第 ${index + 1} 個選項`}
              disabled={options.length === 1}
              onClick={() => onEdit({ options: options.filter((_, i) => i !== index) })}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="btn btn-secondary"
        disabled={options.length >= MAX_OPTIONS}
        onClick={() => onEdit({ options: [...options, { value: nextKey(options.map((o) => o.value), "option_"), label: "" }] })}
      >
        <Plus className="size-4" /> 新增選項
      </button>
    </fieldset>
  );
}

const numberOrNull = (text: string) => (text === "" ? null : Number(text));

/** 一個欄位：平常只有一行，打開才看到全部設定。 */
export function FieldRow({
  field,
  open,
  locked,
  first,
  last,
  problems,
  onToggle,
  onEdit,
  onMove,
  onRemove,
}: {
  field: FormField;
  open: boolean;
  /** 發布過的欄位：名稱和類型固定 */
  locked: boolean;
  first: boolean;
  last: boolean;
  problems?: FieldProblems;
  onToggle: () => void;
  onEdit: (patch: Partial<FormField>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const body = useId();
  const rule = (patch: Partial<FormField["validation"]>) => onEdit({ validation: { ...field.validation, ...patch } });
  return (
    <fieldset className="field-row" aria-label={`欄位 ${field.key}`} data-open={open}>
      <div className="field-head">
        <button type="button" className="field-toggle" aria-expanded={open} aria-controls={body} onClick={onToggle}>
          <ChevronDown className="field-chevron size-4" />
          <span className="min-w-0">
            <span className="field-name">{field.label.trim() || "（沒有標籤）"}</span>
            <span className="field-meta">
              {kindLabel(field.type)}・<code>{field.key || "（沒有名稱）"}</code>
            </span>
          </span>
        </button>
        {problems && <span className="field-flag">要修改</span>}
        <label className="field-required">
          <input type="checkbox" checked={field.required} onChange={(e) => onEdit({ required: e.target.checked })} />
          必填
        </label>
        <div className="field-tools">
          <button type="button" className="btn btn-ghost px-2" aria-label={`上移 ${field.key}`} disabled={first} onClick={() => onMove(-1)}>
            <ArrowUp className="size-4" />
          </button>
          <button type="button" className="btn btn-ghost px-2" aria-label={`下移 ${field.key}`} disabled={last} onClick={() => onMove(1)}>
            <ArrowDown className="size-4" />
          </button>
          <button type="button" className="btn btn-ghost px-2" aria-label={`移除 ${field.key}`} onClick={onRemove}>
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
      {open && (
        <div id={body} className="field-body">
          <Labeled label="顯示標籤" problem={problems?.label}>
            {(p) => <input {...p} className="input" maxLength={100} value={field.label} onChange={(e) => onEdit({ label: e.target.value })} />}
          </Labeled>
          <Labeled label="填寫提示" problem={problems?.help_text} hint="可以不填；顯示在欄位下方。">
            {(p) => <input {...p} className="input" maxLength={300} value={field.help_text} onChange={(e) => onEdit({ help_text: e.target.value })} />}
          </Labeled>
          <Labeled
            label="欄位類型"
            hint={locked ? "發布過的欄位，類型和名稱都固定；要換請新增欄位。" : undefined}
          >
            {(p) => (
              <select {...p} className="input" value={field.type} disabled={locked} onChange={(e) => onEdit(kindDefaults(e.target.value as FieldKind))}>
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            )}
          </Labeled>
          <Labeled label="欄位名稱" problem={problems?.key} hint={locked ? undefined : "程式和匯出用的代號，發布之後不能改。"}>
            {(p) => (
              <input
                {...p}
                className="input font-mono text-xs"
                value={field.key}
                disabled={locked}
                maxLength={40}
                autoCapitalize="none"
                spellCheck={false}
                onChange={(e) => onEdit({ key: e.target.value })}
              />
            )}
          </Labeled>
          {field.type === "select" && <Options field={field} onEdit={onEdit} />}
          {problems?.options && <p className="field-problem -mt-2 sm:col-span-2">{problems.options}</p>}
          {field.type === "number" && (
            <>
              <Labeled label="最小值" problem={problems?.range}>
                {(p) => <input {...p} className="input" type="number" value={field.validation.min ?? ""} onChange={(e) => rule({ min: numberOrNull(e.target.value) })} />}
              </Labeled>
              <Labeled label="最大值">
                {(p) => <input {...p} className="input" type="number" value={field.validation.max ?? ""} onChange={(e) => rule({ max: numberOrNull(e.target.value) })} />}
              </Labeled>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={field.validation.integer_only ?? false} onChange={(e) => rule({ integer_only: e.target.checked })} />
                只接受整數
              </label>
            </>
          )}
          {field.type === "hidden" && (
            <Labeled label="公開預設值" problem={problems?.default_value} hint="會寫在網頁裡，訪客看得到原始碼。">
              {(p) => <input {...p} className="input" maxLength={500} value={field.default_value ?? ""} onChange={(e) => onEdit({ default_value: e.target.value })} />}
            </Labeled>
          )}
          {!["number", "checkbox", "select"].includes(field.type) && (
            <Labeled label="最多字數" problem={problems?.length} hint={`上限 ${lengthLimit(field).toLocaleString()}`}>
              {(p) => (
                <input
                  {...p}
                  className="input"
                  type="number"
                  min={1}
                  max={lengthLimit(field)}
                  value={field.validation.max_length ?? ""}
                  onChange={(e) => rule({ max_length: numberOrNull(e.target.value) })}
                />
              )}
            </Labeled>
          )}
          <Labeled label="資料性質" hint="決定能不能交給 AI：敏感資料一律不會送出。">
            {(p) => (
              <select {...p} className="input" value={field.sensitivity} onChange={(e) => onEdit({ sensitivity: e.target.value as FormField["sensitivity"] })}>
                <option value="public">一般內容</option>
                <option value="personal">個人資料</option>
                <option value="sensitive">敏感資料</option>
              </select>
            )}
          </Labeled>
        </div>
      )}
    </fieldset>
  );
}
