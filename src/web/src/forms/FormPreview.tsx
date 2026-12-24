import type { FormField, FormSchema } from "./types";

function Control({ field, id }: { field: FormField; id: string }) {
  if (field.type === "textarea") return <textarea id={id} className="input min-h-28" readOnly />;
  if (field.type === "select") {
    return (
      <select id={id} className="input" defaultValue="">
        <option value="">請選擇</option>
        {field.options.map((o, i) => (
          <option key={i} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  return <input id={id} type={field.type === "number" || field.type === "email" ? field.type : "text"} className="input" readOnly />;
}

/** 和訪客看到的表單（src/api/src/forms/render.rs）同樣的順序和文字。 */
export function FormPreview({ schema }: { schema: FormSchema }) {
  return (
    <section className="form-paper card p-5 sm:p-7" aria-label="表單預覽">
      <span className="section-index">留一封來信</span>
      <h2 className="text-2xl font-semibold break-words">{schema.title}</h2>
      <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{schema.description}</p>
      <div className="mt-5 border-t border-zinc-200 dark:border-zinc-700">
        {schema.fields
          .filter((f) => f.type !== "hidden")
          .map((f) => {
            const id = `preview-${f.id}`;
            const mark = f.required && (
              <span className="ml-1 text-brand-600 dark:text-brand-300" aria-hidden="true">
                *
              </span>
            );
            return (
              <div key={f.id} className="mt-4">
                {f.type === "checkbox" ? (
                  <label className="flex items-start gap-2 text-sm">
                    <input id={id} type="checkbox" className="mt-1" />
                    <span>
                      {f.label}
                      {mark}
                    </span>
                  </label>
                ) : (
                  <>
                    <label className="label" htmlFor={id}>
                      {f.label}
                      {mark}
                    </label>
                    <Control field={f} id={id} />
                  </>
                )}
                {f.help_text && <p className="hint">{f.help_text}</p>}
              </div>
            );
          })}
      </div>
      <button type="button" className="btn btn-secondary mt-6" disabled>
        {schema.submit_label}
      </button>
      <p className="hint mt-4">這是預覽，不會送出資料。</p>
    </section>
  );
}
