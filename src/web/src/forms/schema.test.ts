import { expect, test } from "vitest";
import { checkSchema, kindDefaults, newField, nextKey, sameSchema } from "./schema";
import type { FormField, FormSchema } from "./types";

const field = (patch: Partial<FormField>): FormField => ({ ...newField("topic", "主題"), ...patch });
const schema = (fields: FormField[]): FormSchema => ({
  schema_version: 1,
  title: "聯絡我們",
  description: "",
  submit_label: "送出",
  success_message: "",
  fields,
});
const problems = (f: FormField, published: FormField[] = []) => checkSchema(schema([f]), published).fields[f.id] ?? {};

test("a fresh field of every kind is valid as it stands", () => {
  for (const kind of ["text", "textarea", "email", "number", "select", "checkbox"] as const) {
    expect(problems(newField("topic", "主題", kind))).toEqual({});
  }
});

// 對照 src/api/src/forms/validation.rs 的 validate_schema
test.each<[string, Partial<FormField>, string]>([
  ["empty label", { label: " " }, "label"],
  ["Chinese key", { key: "主題" }, "key"],
  ["key starting with a digit", { key: "1st" }, "key"],
  ["41-character key", { key: "a".repeat(41) }, "key"],
  ["reserved alias", { key: "mobile" }, "key"],
  ["built-in key with another type", { key: "email" }, "key"],
  ["phone longer than its built-in limit", { key: "phone", validation: { max_length: 1000 } }, "length"],
  ["zero length", { validation: { max_length: 0 } }, "length"],
  ["min above max", { ...kindDefaults("number"), validation: { min: 5, max: 1 } }, "range"],
  ["no options", { ...kindDefaults("select"), options: [] }, "options"],
  ["option without a label", { ...kindDefaults("select"), options: [{ value: "a", label: "" }] }, "options"],
  ["repeated option value", { ...kindDefaults("select"), options: [{ value: "a", label: "甲" }, { value: "a", label: "乙" }] }, "options"],
])("%s is reported on that field", (_name, patch, key) => {
  expect(Object.keys(problems(field(patch)))).toEqual([key]);
});

test("a published name can only come back as the same field", () => {
  const published = field({ key: "plan" });
  expect(problems(field({ key: "plan" }), [published]).key).toContain("加回先前的欄位");
  expect(problems(published, [published])).toEqual({});
});

test("a form needs one visible field and a title", () => {
  const hidden = { ...newField("source", "來源", "hidden") };
  const result = checkSchema({ ...schema([hidden]), title: "" }, []);
  expect(Object.keys(result.form)).toEqual(["title", "fields"]);
});

test("the next key skips names that are taken or were ever published", () => {
  expect(nextKey(["field_1", "field_3", "name"])).toBe("field_2");
});

test("comparison ignores how defaults are written but not the content", () => {
  const a = field({ validation: { max_length: 10 } });
  const b: FormField = { ...a, validation: { max_length: 10, min: null, max: null, integer_only: false }, default_value: null };
  expect(sameSchema(schema([a]), schema([b]))).toBe(true);
  expect(sameSchema(schema([a]), schema([{ ...a, required: true }]))).toBe(false);
});
