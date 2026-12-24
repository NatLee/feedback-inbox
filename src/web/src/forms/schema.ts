import { randomId } from "../lib/id";
import type { FieldKind, FormField, FormSchema } from "./types";

export const KINDS: { value: FieldKind; label: string }[] = [
  { value: "text", label: "單行文字" },
  { value: "textarea", label: "長文字" },
  { value: "email", label: "電子信箱" },
  { value: "number", label: "數字" },
  { value: "select", label: "單選選單" },
  { value: "checkbox", label: "勾選同意" },
  { value: "hidden", label: "隱藏情境" },
];
export const kindLabel = (kind: FieldKind) => KINDS.find((k) => k.value === kind)?.label ?? kind;

export const MAX_FIELDS = 30;
export const MAX_OPTIONS = 50;

export type Preset = "member_id" | "email" | "reply_requested";
export const PRESETS: { key: Preset; button: string; label: string }[] = [
  { key: "member_id", button: "新增會員編號", label: "會員編號" },
  { key: "email", button: "新增電子信箱", label: "電子信箱" },
  { key: "reply_requested", button: "新增回覆同意", label: "我希望收到回覆" },
];

/** 換類型時，選項、長度和預設值都要跟著換成那個類型合理的值。 */
export function kindDefaults(kind: FieldKind): Pick<FormField, "type" | "options" | "validation" | "default_value"> {
  const length: Partial<Record<FieldKind, number>> = { text: 1000, textarea: 2000, email: 254, hidden: 500 };
  return {
    type: kind,
    options: kind === "select" ? [{ value: "option_1", label: "選項一" }] : [],
    validation: length[kind] ? { max_length: length[kind] } : {},
    default_value: null,
  };
}

/** `field_1`、`field_2`…：第一個沒被草稿或任何發布過的版本用掉的名稱。 */
export function nextKey(taken: Iterable<string>, prefix = "field_"): string {
  const used = new Set(taken);
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export function newField(key: string, label = "新欄位", kind: FieldKind = "text"): FormField {
  return {
    id: randomId(),
    key,
    label,
    required: false,
    help_text: "",
    sensitivity: kind === "checkbox" ? "public" : "personal",
    ...kindDefaults(kind),
  };
}

/** 兩份設定的內容是不是一樣（忽略省略的欄位和預設值寫法的差異）。 */
export function sameSchema(a: FormSchema, b: FormSchema): boolean {
  return canonical(a) === canonical(b);
}
function canonical(s: FormSchema): string {
  return JSON.stringify([
    s.title,
    s.description,
    s.submit_label,
    s.success_message,
    s.fields.map((f) => [
      f.id,
      f.key,
      f.label,
      f.type,
      f.required,
      f.help_text,
      f.sensitivity,
      f.validation.max_length ?? null,
      f.validation.min ?? null,
      f.validation.max ?? null,
      f.validation.integer_only ?? false,
      f.options.map((o) => [o.value, o.label]),
      f.default_value ?? null,
    ]),
  ]);
}

export type FieldProblem = "label" | "key" | "help_text" | "length" | "range" | "options" | "default_value";
export type FieldProblems = Partial<Record<FieldProblem, string>>;
export interface SchemaProblems {
  /** 表單標題、按鈕這些不屬於任何欄位的 */
  form: Partial<Record<"title" | "description" | "submit_label" | "success_message" | "fields", string>>;
  /** 欄位 id → 問題 */
  fields: Record<string, FieldProblems>;
  count: number;
}

const RESERVED = new Set([
  "fullname", "full_name", "mail", "e-mail", "tel", "telephone", "mobile", "company_name",
  "organization", "organisation", "text", "content", "body", "extra",
]);
const BUILTIN: Record<string, { kind: FieldKind; limit: number }> = {
  email: { kind: "email", limit: 254 },
  message: { kind: "textarea", limit: 10_000 },
  name: { kind: "text", limit: 100 },
  phone: { kind: "text", limit: 50 },
  company: { kind: "text", limit: 200 },
};
const length = (s: string) => [...s].length;

export function lengthLimit(field: Pick<FormField, "key" | "type">): number {
  const byKind: Partial<Record<FieldKind, number>> = { textarea: 10_000, email: 254, hidden: 500 };
  const builtin = BUILTIN[field.key];
  return builtin?.kind === field.type ? builtin.limit : (byKind[field.type] ?? 2000);
}

/**
 * 和伺服器的 `validate_schema`（src/api/src/forms/validation.rs）同一套規則，先在畫面上指出是哪一欄、要改什麼。
 * `published` 是所有發布過的版本裡的欄位。
 */
export function checkSchema(schema: FormSchema, published: FormField[]): SchemaProblems {
  const form: SchemaProblems["form"] = {};
  if (!schema.title.trim()) form.title = "要有表單標題。";
  else if (length(schema.title) > 60) form.title = "最多 60 個字。";
  if (length(schema.description) > 1000) form.description = "最多 1000 個字。";
  if (!schema.submit_label.trim()) form.submit_label = "送出按鈕上要有字。";
  else if (length(schema.submit_label) > 40) form.submit_label = "最多 40 個字。";
  if (length(schema.success_message) > 1000) form.success_message = "最多 1000 個字。";
  if (schema.fields.every((f) => f.type === "hidden")) form.fields = "至少要有一個訪客看得到的欄位。";
  else if (schema.fields.length > MAX_FIELDS) form.fields = `最多 ${MAX_FIELDS} 個欄位。`;

  const fields: SchemaProblems["fields"] = {};
  for (const field of schema.fields) {
    const problems = checkField(field, schema.fields, published);
    if (Object.keys(problems).length > 0) fields[field.id] = problems;
  }
  return { form, fields, count: Object.keys(form).length + Object.keys(fields).length };
}

function checkField(field: FormField, all: FormField[], published: FormField[]): FieldProblems {
  const out: FieldProblems = {};
  if (!field.label.trim()) out.label = "要有顯示標籤，訪客才知道要填什麼。";
  else if (length(field.label) > 100) out.label = "最多 100 個字。";
  if (length(field.help_text) > 300) out.help_text = "最多 300 個字。";

  const builtin = BUILTIN[field.key];
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(field.key)) {
    out.key = "用小寫英文開頭，只能有小寫英文、數字和底線，最多 40 個字。";
  } else if (RESERVED.has(field.key)) {
    out.key = `「${field.key}」是保留名稱，請換一個。`;
  } else if (all.some((f) => f.id !== field.id && f.key === field.key)) {
    out.key = "已經有另一個欄位用這個名稱。";
  } else if (published.some((f) => f.key === field.key && f.id !== field.id)) {
    out.key = "這個名稱以前發布過。要用回原本的欄位，請移除這一欄，再從「加回先前的欄位」選。";
  } else if (builtin && builtin.kind !== field.type) {
    out.key = `「${field.key}」是基本欄位，類型要是「${kindLabel(builtin.kind)}」；請換名稱或改類型。`;
  }

  const max = field.validation.max_length;
  const limit = lengthLimit(field);
  if (max != null && !(Number.isInteger(max) && max >= 1 && max <= limit)) out.length = `要在 1 到 ${limit} 之間。`;
  const { min, max: top } = field.validation;
  if ([min, top].some((n) => n != null && (!Number.isFinite(n) || Math.abs(n) > 1e12))) out.range = "數字太大了。";
  else if (min != null && top != null && min > top) out.range = "最小值不能比最大值大。";
  if (field.default_value && length(field.default_value) > 500) out.default_value = "最多 500 個字。";

  if (field.type === "select") {
    if (field.options.length === 0) out.options = "至少要有一個選項。";
    else if (field.options.length > MAX_OPTIONS) out.options = `最多 ${MAX_OPTIONS} 個選項。`;
    else out.options = field.options.map((_, i) => optionProblem(field.options, i)).find(Boolean);
    if (!out.options) delete out.options;
  }
  return out;
}

export function optionProblem(options: FormField["options"], index: number): string | undefined {
  const { value, label } = options[index];
  if (!label.trim()) return `第 ${index + 1} 個選項沒有顯示名稱。`;
  if (length(label) > 100) return `第 ${index + 1} 個選項的顯示名稱最多 100 個字。`;
  if (!value) return `第 ${index + 1} 個選項沒有值。`;
  if (length(value) > 80) return `第 ${index + 1} 個選項的值最多 80 個字。`;
  if (options.some((o, i) => i !== index && o.value === value)) return `「${value}」這個值用了兩次。`;
  return undefined;
}
