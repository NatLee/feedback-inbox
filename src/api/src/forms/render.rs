use super::{FieldKind, FormSchema, FormVersion};
use crate::notify::escape_html as e;
use serde_json::Value;

pub const STYLE: &str = r#"
:root{color-scheme:light dark;--bg:#fbf8f3;--paper:#fffdf9;--line:#e2d9cd;--ink:#382e28;--muted:#746558;--accent:#b5412b;--shadow:0 1px 2px rgba(56,46,40,.05),0 12px 32px rgba(56,46,40,.06)}
@media(prefers-color-scheme:dark){:root{--bg:#191512;--paper:#261f1b;--line:#514338;--ink:#f2ece3;--muted:#b9aa9a;--accent:#f1a78a;--shadow:none}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.7 -apple-system,'Noto Sans TC','PingFang TC',sans-serif;padding:40px 16px}main{position:relative;overflow:hidden;max-width:600px;margin:auto;padding:36px 32px 28px;border:1px solid var(--line);background:var(--paper);border-radius:14px;box-shadow:var(--shadow)}main::before{content:"";position:absolute;inset:0 0 auto 0;height:4px;background:repeating-linear-gradient(135deg,var(--accent) 0 14px,transparent 14px 28px);opacity:.85}header{border-bottom:1px solid var(--line);padding-bottom:16px;margin-bottom:20px}.stamp{color:var(--accent);font-size:13px;font-weight:600;letter-spacing:.04em}h1{font-size:26px;line-height:1.35;font-weight:600;margin:4px 0 8px}p{margin:8px 0}.muted,.hint{font-size:13px;color:var(--muted)}label{display:block;margin:18px 0 6px;font-weight:600;font-size:14px}input,textarea,select{font:inherit;font-size:16px;max-width:100%;width:100%;min-height:46px;background:transparent;color:inherit;border:1px solid var(--line);padding:10px 12px;border-radius:8px}textarea{min-height:130px;resize:vertical}input[type=checkbox]{min-height:0;width:18px;height:18px;flex:none;margin:4px 0 0;padding:0;accent-color:var(--accent)}.check{display:flex;gap:10px;align-items:flex-start;font-weight:400;font-size:15px}button,.button{display:inline-block;font:inherit;font-weight:600;padding:10px 24px;border:0;border-radius:8px;background:var(--accent);color:var(--paper);margin-top:22px;cursor:pointer;text-decoration:none}input:focus,textarea:focus,select:focus,button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.trap{position:absolute;left:-9999px}.error{border:1px solid var(--accent);border-radius:8px;padding:12px;color:var(--accent)}a{color:var(--accent)}footer{margin-top:24px;border-top:1px solid var(--line);padding-top:12px;font-size:13px;color:var(--muted)}@media(max-width:480px){body{padding:12px}main{padding:28px 20px 20px}}body.embed{padding:0;background:var(--paper)}.embed main{max-width:none;border:0;border-radius:0;box-shadow:none}
"#;

pub fn controls(schema: &FormSchema, values: &Value) -> String {
    let mut out = String::new();
    for f in &schema.fields {
        let key = e(&f.key);
        let label = e(&f.label);
        let max = f.validation.max_length.unwrap_or(match f.kind {
            FieldKind::Textarea => 2000,
            FieldKind::Email => 254,
            FieldKind::Hidden => 500,
            _ => 1000,
        });
        let attrs = format!(
            "id=\"field-{}\" name=\"{key}\"{}",
            f.id,
            if f.required { " required" } else { "" }
        );
        // 瀏覽器和密碼管理工具靠這個帶入訪客自己的資料
        let autocomplete = match f.key.as_str() {
            "name" => " autocomplete=\"name\"",
            "email" => " autocomplete=\"email\"",
            "phone" => " autocomplete=\"tel\"",
            "company" => " autocomplete=\"organization\"",
            _ => "",
        };
        let value = values
            .get(&f.key)
            .and_then(Value::as_str)
            .or(f.default_value.as_deref())
            .unwrap_or("");
        let control = match f.kind {
            FieldKind::Textarea => format!(
                "<textarea {attrs} maxlength=\"{max}\">{}</textarea>",
                e(value)
            ),
            FieldKind::Select => {
                let mut options = "<option value=\"\">請選擇</option>".to_owned();
                for o in &f.options {
                    options.push_str(&format!(
                        "<option value=\"{}\"{}>{}</option>",
                        e(&o.value),
                        if value == o.value { " selected" } else { "" },
                        e(&o.label)
                    ));
                }
                format!("<select {attrs}>{options}</select>")
            }
            FieldKind::Checkbox => format!(
                "<input {attrs} type=\"checkbox\" value=\"true\"{}>",
                if values
                    .get(&f.key)
                    .is_some_and(|v| v == true || v == "true" || v == "on")
                {
                    " checked"
                } else {
                    ""
                }
            ),
            FieldKind::Number => format!(
                "<input {attrs} type=\"number\" value=\"{}\" step=\"{}\"{}{}>",
                e(value),
                if f.validation.integer_only {
                    "1"
                } else {
                    "any"
                },
                f.validation
                    .min
                    .map(|v| format!(" min=\"{v}\""))
                    .unwrap_or_default(),
                f.validation
                    .max
                    .map(|v| format!(" max=\"{v}\""))
                    .unwrap_or_default()
            ),
            _ => format!(
                "<input {attrs} type=\"{}\" maxlength=\"{max}\" value=\"{}\"{autocomplete}>",
                match f.kind {
                    FieldKind::Email => "email",
                    FieldKind::Hidden => "hidden",
                    _ if f.key == "phone" => "tel",
                    _ => "text",
                },
                e(value)
            ),
        };
        if f.kind == FieldKind::Hidden {
            out.push_str(&control);
            out.push('\n');
            continue;
        }
        // 星號只給眼睛看；輔助技術從 required 屬性就知道必填
        let mark = if f.required {
            " <span aria-hidden=\"true\">*</span>"
        } else {
            ""
        };
        let id = &f.id;
        out.push_str(&if f.kind == FieldKind::Checkbox {
            format!("<label class=\"check\" for=\"field-{id}\">{control}<span>{label}{mark}</span></label>")
        } else {
            format!("<label for=\"field-{id}\">{label}{mark}</label>{control}")
        });
        if !f.help_text.is_empty() {
            out.push_str(&format!("<p class=\"hint\">{}</p>", e(&f.help_text)));
        }
        // 一欄一行，貼到網站上的 HTML 範例才讀得懂
        out.push('\n');
    }
    out
}
pub fn form(
    version: &FormVersion,
    action: &str,
    submission_id: &str,
    values: &Value,
    error: Option<&str>,
) -> String {
    let s = &version.schema;
    format!("<header><span class=\"stamp\">留一封來信</span><h1>{}</h1><p class=\"muted\">{}</p>{}</header>{}<form method=\"post\" action=\"{}\">{}<input type=\"hidden\" name=\"_form_version\" value=\"{}\"><input type=\"hidden\" name=\"_submission_id\" value=\"{}\"><div class=\"trap\" aria-hidden=\"true\"><label for=\"_gotcha\">這一格請留白</label><input id=\"_gotcha\" name=\"_gotcha\" tabindex=\"-1\" autocomplete=\"off\"></div><button type=\"submit\">{}</button></form><footer>表單版本 {} · 內容將送到網站負責人的收件匣。</footer>",e(&s.title),e(&s.description),if s.fields.iter().any(|f|f.required){"<p class=\"hint\">標 * 的欄位要填。</p>"}else{""},error.map(|m|format!("<p role=\"alert\" class=\"error\">{}</p>",e(m))).unwrap_or_default(),e(action),controls(s,values),version.version,e(submission_id),e(&s.submit_label),version.version)
}
pub fn document(title: &str, body: &str, embed: bool) -> String {
    format!("<!doctype html><html lang=\"zh-Hant\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta name=\"robots\" content=\"noindex\"><title>{}</title><style>{STYLE}</style></head><body{}><main>{body}</main></body></html>",e(title),if embed {" class=\"embed\""} else {""})
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::forms::FormField;

    #[test]
    fn controls_carry_autofill_hints_and_keep_checkboxes_inside_their_label() {
        let mut schema = FormSchema::legacy("測試", &["name".into()]);
        let consent: FormField = serde_json::from_value(serde_json::json!({
            "id": "b".repeat(32), "key": "reply_requested", "label": "希望收到回覆",
            "type": "checkbox", "required": true, "default_value": null
        }))
        .unwrap();
        schema.fields.push(consent);
        let html = controls(&schema, &Value::Null);
        for hint in ["name", "email", "tel", "organization"] {
            assert!(html.contains(&format!("autocomplete=\"{hint}\"")), "{hint}");
        }
        // 必填由 required 屬性表達；星號不會被念出來，也不會變成標籤文字的一部分
        assert!(html.contains("姓名 <span aria-hidden=\"true\">*</span></label>"));
        assert!(!html.contains("aria-label"));
        let start = html.find("<label class=\"check\"").unwrap();
        let label = &html[start..start + html[start..].find("</label>").unwrap()];
        assert!(label.contains("type=\"checkbox\"") && label.contains("希望收到回覆"));
    }

    #[test]
    fn only_the_embedded_page_drops_its_own_frame() {
        assert!(document("t", "", true).contains("<body class=\"embed\">"));
        assert!(document("t", "", false).contains("<body><main>"));
    }
}
