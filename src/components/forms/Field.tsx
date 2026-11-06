"use client";

import { useId, useState, type ReactNode } from "react";
import styles from "./Field.module.css";

type Common = {
  id?: string;
  name?: string;
  label: string;
  /** "optional" shows "(optional)"; "publish" shows the "Needed to publish" tag. */
  marker?: "optional" | "publish";
  hint?: ReactNode;
  /** Shown only once `showError` is true (after blur or submit), never while typing. */
  error?: string;
  showError?: boolean;
  onBlur?: () => void;
};

// Showing an error on blur moves everything below the field. When the blur comes from tapping
// or clicking something further down (the next field, a checkbox, Submit), that shift would land
// the tap on the wrong spot, so the error waits until the tap or click has finished.
let pointerDown = false;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", () => (pointerDown = true), true);
  for (const type of ["pointerup", "pointercancel"])
    window.addEventListener(type, () => setTimeout(() => (pointerDown = false)), true);
}

function afterGesture(fn?: () => void) {
  if (!fn) return undefined;
  return () => {
    if (!pointerDown) return void setTimeout(fn);
    let waiting = true;
    const done = () => {
      if (!waiting) return;
      waiting = false;
      for (const type of ["click", "pointercancel"]) window.removeEventListener(type, done, true);
      setTimeout(fn);
    };
    for (const type of ["click", "pointercancel"]) window.addEventListener(type, done, true);
    // A press that ends without a click (dragged away) still shows the error soon after.
    setTimeout(done, 1500);
  };
}

function describedBy(...ids: unknown[]) {
  const v = ids.filter((x): x is string => typeof x === "string" && x !== "").join(" ");
  return v || undefined;
}

function Label({
  htmlFor,
  label,
  marker,
}: {
  htmlFor: string;
  label: string;
  marker?: Common["marker"];
}) {
  return (
    <label htmlFor={htmlFor} className={styles.label}>
      {label}
      {marker === "optional" && <span className={styles.optional}> (optional)</span>}
      {marker === "publish" && <span className={styles.publishTag}>Needed to publish</span>}
    </label>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className={styles.error}>
      <span aria-hidden="true" className={styles.errorIcon}>
        !
      </span>
      {message}
    </p>
  );
}

type TextFieldProps = Common & {
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "email" | "url" | "date" | "password";
  placeholder?: string;
  autoComplete?: string;
  inputMode?: "text" | "email" | "url" | "numeric";
  maxLength?: number;
  required?: boolean;
};

export function TextField(p: TextFieldProps) {
  const auto = useId();
  const id = p.id ?? auto;
  const [reveal, setReveal] = useState(false);
  const invalid = !!(p.showError && p.error);
  const isPassword = p.type === "password";
  return (
    <div className={styles.field}>
      <Label htmlFor={id} label={p.label} marker={p.marker} />
      {p.hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {p.hint}
        </p>
      )}
      <div className={styles.inputWrap}>
        <input
          id={id}
          name={p.name}
          className={`${styles.input} ${invalid ? styles.invalid : ""} ${isPassword ? styles.withToggle : ""}`}
          type={isPassword ? (reveal ? "text" : "password") : (p.type ?? "text")}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          onBlur={afterGesture(p.onBlur)}
          placeholder={p.placeholder}
          autoComplete={p.autoComplete}
          inputMode={p.inputMode}
          maxLength={p.maxLength}
          aria-required={p.required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy(p.hint && `${id}-hint`, invalid && `${id}-error`)}
        />
        {isPassword && (
          <button
            type="button"
            className={styles.toggle}
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? "Hide password" : "Show password"}
            aria-pressed={reveal}
          >
            {reveal ? "Hide" : "Show"}
          </button>
        )}
      </div>
      <FieldError id={`${id}-error`} message={invalid ? p.error : undefined} />
    </div>
  );
}

type TextAreaProps = Common & {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  max?: number;
  placeholder?: string;
  required?: boolean;
};

export function TextArea(p: TextAreaProps) {
  const auto = useId();
  const id = p.id ?? auto;
  const over = p.max !== undefined && p.value.length > p.max;
  // Too long is shown straight away: nothing saves until it's shortened.
  const message = over
    ? `Too long to save. Remove ${p.value.length - p.max!} character${p.value.length - p.max! === 1 ? "" : "s"}.`
    : p.showError
      ? p.error
      : undefined;
  const invalid = !!message;
  return (
    <div className={styles.field}>
      <Label htmlFor={id} label={p.label} marker={p.marker} />
      {p.hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {p.hint}
        </p>
      )}
      <textarea
        id={id}
        name={p.name}
        className={`${styles.input} ${styles.textarea} ${invalid ? styles.invalid : ""}`}
        rows={p.rows ?? 3}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        onBlur={afterGesture(p.onBlur)}
        placeholder={p.placeholder}
        aria-required={p.required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy(
          p.hint && `${id}-hint`,
          invalid && `${id}-error`,
          p.max !== undefined && `${id}-count`,
        )}
      />
      <div className={styles.under}>
        <FieldError id={`${id}-error`} message={message} />
        {p.max !== undefined && (
          <p id={`${id}-count`} className={`${styles.counter} ${over ? styles.counterOver : ""}`}>
            {p.value.length} / {p.max}
          </p>
        )}
      </div>
    </div>
  );
}

export type Choice = { value: string; label: string; description?: string; swatch?: ReactNode };

type ChoiceGroupProps = Common & {
  value: string;
  onChange: (v: string) => void;
  options: Choice[];
  columns?: "auto" | 2 | 3 | 4;
  required?: boolean;
  /** Clicking the selected option again clears it (for optional choices). */
  allowClear?: boolean;
};

/** Radio cards. Arrow keys move between options (native radio behaviour). */
export function ChoiceGroup(p: ChoiceGroupProps) {
  const auto = useId();
  const id = p.id ?? auto;
  const invalid = !!(p.showError && p.error);
  return (
    <fieldset
      className={styles.fieldset}
      id={id}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy(p.hint && `${id}-hint`, invalid && `${id}-error`)}
      data-err={invalid || undefined}
      tabIndex={-1}
    >
      <legend className={styles.label}>
        {p.label}
        {p.marker === "optional" && <span className={styles.optional}> (optional)</span>}
      </legend>
      {p.hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {p.hint}
        </p>
      )}
      <div className={`${styles.choices} ${styles[`cols${p.columns ?? "auto"}`]}`}>
        {p.options.map((o) => {
          const checked = p.value === o.value;
          return (
            <label key={o.value} className={`${styles.choice} ${checked ? styles.checked : ""}`}>
              <input
                type="radio"
                className={styles.radio}
                name={p.name ?? id}
                value={o.value}
                checked={checked}
                onChange={() => p.onChange(o.value)}
                onClick={() => {
                  if (checked && p.allowClear) p.onChange("");
                }}
                onBlur={afterGesture(p.onBlur)}
                required={p.required}
              />
              <span className={styles.choiceBody}>
                <span className={styles.choiceHead}>
                  {o.swatch}
                  <span className={styles.choiceLabel}>{o.label}</span>
                </span>
                {o.description && <span className={styles.choiceDesc}>{o.description}</span>}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError id={`${id}-error`} message={invalid ? p.error : undefined} />
    </fieldset>
  );
}

type SelectProps = Common & {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
};

export function SelectField(p: SelectProps) {
  const auto = useId();
  const id = p.id ?? auto;
  return (
    <div className={styles.field}>
      <Label htmlFor={id} label={p.label} marker={p.marker} />
      {p.hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {p.hint}
        </p>
      )}
      <select
        id={id}
        className={`${styles.input} ${styles.select}`}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        aria-describedby={p.hint ? `${id}-hint` : undefined}
      >
        {p.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Banner({
  children,
  tone = "error",
}: {
  children: ReactNode;
  tone?: "error" | "info";
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`${styles.banner} ${tone === "error" ? styles.bannerError : styles.bannerInfo}`}
    >
      {children}
    </div>
  );
}
