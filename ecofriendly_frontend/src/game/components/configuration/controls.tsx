/** Input controls shared by every form in the Studio and the scenario editor. */
import { useId, useState, type ReactNode } from "react";
import { clockText, formatUnit, rangeText, readNumber } from "../../domain/configuration/paramFormat";
import type { ParamUnit } from "../../domain/configuration/paramRegistry";
import { HEX_COLOR } from "../../domain/configuration/safeData";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";

/** Above this many steps a slider is too coarse to be useful. */
const SLIDER_STEPS = 620;

const SUFFIX: Partial<Record<ParamUnit, string>> = {
  percent: "%",
  factor: "×",
  coins: "coins",
  minutes: "min",
  seconds: "s",
  days: "days",
};

const decimals = (step: number) => (String(step).split(".")[1] ?? "").length;

export interface NumberControlProps {
  value: number;
  min: number;
  max: number;
  step: number;
  unit: ParamUnit;
  label: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  describedBy?: string;
  /** Leave the slider out where space is short. */
  compact?: boolean;
}

export function NumberControl({ value, min, max, step, unit, label, onChange, disabled, describedBy, compact }: NumberControlProps) {
  const scale = unit === "percent" ? 100 : 1;
  const digits = Math.max(0, decimals(step) - (scale === 100 ? 2 : 0));
  const show = (amount: number) => String(Number((amount * scale).toFixed(digits + 2)));
  // While typing, the text may be unfinished, such as "-" or "1.".
  const [typed, setTyped] = useState<string | null>(null);
  /** What a typed number outside the range became. */
  const [cut, setCut] = useState<number | null>(null);
  const range = rangeText(min, max, unit);
  const slider = !compact && (max - min) / step <= SLIDER_STEPS;

  const settle = (raw: number) => {
    const snapped = min + Math.round((raw - min) / step) * step;
    return Number(Math.max(min, Math.min(max, snapped)).toFixed(6));
  };

  if (unit === "clock") {
    return (
      <div className="flex w-full items-center gap-2">
        <input
          type="range"
          className="min-w-0 flex-1"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={label}
          aria-valuetext={clockText(value)}
          aria-describedby={describedBy}
          onChange={(event) => onChange(settle(Number(event.target.value)))}
        />
        <span className="w-12 flex-none text-right font-pixel text-[0.8rem] tabular-nums text-cream-100">
          {clockText(value)}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative flex items-center gap-2 ${compact ? "flex-none" : "w-full"}`}>
      {slider && (
        <input
          type="range"
          className="min-w-0 flex-1"
          min={min}
          max={max}
          step={step}
          value={Math.max(min, Math.min(max, value))}
          disabled={disabled}
          aria-label={label}
          aria-valuetext={formatUnit(value, unit)}
          aria-describedby={describedBy}
          onChange={(event) => onChange(settle(Number(event.target.value)))}
        />
      )}
      <span className={`flex flex-none items-center gap-1 ${slider ? "" : "ml-auto"}`}>
        <input
          type="text"
          inputMode="decimal"
          className={`pixel-input min-h-[1.7rem] px-1.5 py-0.5 text-right tabular-nums ${slider || compact ? "w-[4.1rem]" : "w-28"}`}
          value={typed ?? show(value)}
          disabled={disabled}
          aria-label={slider ? t("{name}, exact value", { name: label }) : label}
          aria-describedby={describedBy}
          title={range}
          onFocus={(event) => {
            setCut(null);
            event.target.select();
          }}
          onChange={(event) => {
            const text = event.target.value;
            setTyped(text);
            const read = readNumber(text, max * scale);
            if (read !== null && read / scale >= min && read / scale <= max) onChange(settle(read / scale));
          }}
          onBlur={() => {
            if (typed === null) return;
            const read = readNumber(typed, max * scale);
            // Usually the number arrived while it was typed. What is left is one outside the range.
            if (read !== null) {
              const settled = settle(read / scale);
              if (settled !== value) onChange(settled);
              if (read / scale < min || read / scale > max) setCut(settled);
            }
            setTyped(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <span className="min-w-[1.1rem] text-[0.66rem] text-cream-300/60">{SUFFIX[unit] ? t(SUFFIX[unit]) : ""}</span>
      </span>
      {cut !== null && cut === value && (
        <span
          role="alert"
          className="absolute right-0 top-full z-10 mt-0.5 whitespace-nowrap border border-ember-400/50 bg-[#1b1326] px-1.5 py-0.5 text-[0.64rem] text-ember-300"
        >
          {t("Possible here: {range}", { range })}
        </span>
      )}
    </div>
  );
}

export function ToggleControl({
  value,
  label,
  onChange,
  disabled,
  describedBy,
}: {
  value: boolean;
  label: string;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!value)}
      className="focus-ring inline-flex items-center gap-2 disabled:opacity-45"
    >
      <span
        className={`relative h-5 w-9 flex-none border-2 border-black/60 transition ${value ? "bg-sage-500" : "bg-black/40"}`}
      >
        <span
          className={`absolute top-0.5 h-3 w-3 bg-cream-100 shadow-[0_1px_0_rgba(0,0,0,0.4)] transition-all ${
            value ? "left-[1.1rem]" : "left-0.5"
          }`}
        />
      </span>
      <span className="text-[0.72rem] text-cream-200/80">{value ? t("On") : t("Off")}</span>
    </button>
  );
}

export interface ChoiceOption {
  value: string;
  label: string;
}

export function ChoiceControl({
  value,
  options,
  label,
  onChange,
  disabled,
  describedBy,
  className = "w-full",
}: {
  value: string;
  options: readonly ChoiceOption[];
  label: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  describedBy?: string;
  className?: string;
}) {
  return (
    <select
      className={`pixel-select ${className}`}
      value={value}
      disabled={disabled}
      aria-label={label}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value)}
    >
      {!options.some((option) => option.value === value) && (
        <option value={value}>{value === "" ? t("Choose…") : t("{name} (missing)", { name: value })}</option>
      )}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function TextControl({
  value,
  max,
  label,
  onChange,
  multiline,
  disabled,
  describedBy,
  placeholder,
}: {
  value: string;
  max: number;
  label: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  disabled?: boolean;
  describedBy?: string;
  placeholder?: string;
}) {
  const shared = {
    value,
    maxLength: max,
    disabled,
    placeholder,
    "aria-label": label,
    "aria-describedby": describedBy,
  };
  return multiline ? (
    <textarea
      {...shared}
      rows={2}
      className="pixel-input resize-y font-body text-[0.76rem] leading-snug"
      onChange={(event) => onChange(event.target.value)}
    />
  ) : (
    <input {...shared} type="text" className="pixel-input" onChange={(event) => onChange(event.target.value)} />
  );
}

export function ColorControl({
  value,
  label,
  onChange,
  allowEmpty,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1.5">
      <input
        type="color"
        value={HEX_COLOR.test(value) ? value : "#8a8a8a"}
        aria-label={label}
        className="h-7 w-9 flex-none cursor-pointer border-2 border-black/60 bg-transparent p-0"
        onChange={(event) => onChange(event.target.value.toLowerCase())}
      />
      <input
        type="text"
        className="pixel-input min-h-[1.7rem] w-[5.2rem] px-1.5 py-0.5 text-[0.74rem]"
        value={typed ?? value}
        placeholder={allowEmpty ? t("Original") : "#rrggbb"}
        aria-label={t("{name}, color code", { name: label })}
        onChange={(event) => {
          const text = event.target.value.trim().toLowerCase();
          setTyped(text);
          if (HEX_COLOR.test(text) || (allowEmpty && text === "")) onChange(text);
        }}
        onBlur={() => setTyped(null)}
      />
    </span>
  );
}

/** Chosen entries as removable chips, and a list to add more. */
export function PickList({
  value,
  options,
  max,
  label,
  onChange,
  empty,
}: {
  value: readonly string[];
  options: readonly ChoiceOption[];
  max: number;
  label: string;
  onChange: (value: string[]) => void;
  /** Shown when nothing is chosen. */
  empty?: string;
}) {
  const names = new Map(options.map((option) => [option.value, option.label]));
  const free = options.filter((option) => !value.includes(option.value));
  return (
    <div className="flex w-full flex-wrap items-center gap-1">
      {value.length === 0 && empty && <span className="mr-1 text-[0.66rem] text-cream-300/60">{empty}</span>}
      {value.map((id) => (
        <span key={id} className={`pixel-chip ${names.has(id) ? "" : "border-tomato-500/60 text-tomato-400"}`}>
          {names.get(id) ?? t("{name} (missing)", { name: id })}
          <button
            type="button"
            className="focus-ring -mr-1 p-0.5 text-cream-300/60 hover:text-cream-100"
            aria-label={t("Remove {name}", { name: names.get(id) ?? id })}
            onClick={() => onChange(value.filter((entry) => entry !== id))}
          >
            <PixelIcon name="close" size={7} />
          </button>
        </span>
      ))}
      {value.length < max && free.length > 0 && (
        <AddSelect
          className="min-h-[1.5rem] max-w-[12rem] py-0 text-[0.7rem]"
          label={t("Add to {name}", { name: label })}
          placeholder={t("Add…")}
          options={free}
          onAdd={(id) => onChange([...value, id])}
        />
      )}
    </div>
  );
}

/** A list for adding things: every choice counts at once, and the list goes back to its label. */
export function AddSelect({
  label,
  placeholder,
  options,
  onAdd,
  className = "",
}: {
  label: string;
  placeholder: string;
  options: readonly ChoiceOption[];
  onAdd: (value: string) => void;
  className?: string;
}) {
  return (
    <select
      className={`pixel-select ${className}`}
      value=""
      aria-label={label}
      onChange={(event) => {
        if (event.target.value) onAdd(event.target.value);
      }}
      onKeyDown={(event) => {
        // On some systems an arrow key changes a closed list at once, which
        // would add the first entry. Open the list instead.
        if ((event.key !== "ArrowDown" && event.key !== "ArrowUp") || event.altKey) return;
        const list = event.currentTarget as HTMLSelectElement & { showPicker?: () => void };
        if (!list.showPicker) return;
        event.preventDefault();
        try {
          list.showPicker();
        } catch {
          // Not allowed here, for example inside a frame. The keys still work with the space bar.
        }
      }}
    >
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Free words or numbers typed as a list, separated by commas of any script. */
export function WordList({
  value,
  label,
  placeholder,
  onChange,
}: {
  value: readonly (string | number)[];
  label: string;
  placeholder: string;
  onChange: (words: string[]) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      type="text"
      className="pixel-input text-[0.76rem]"
      value={typed ?? value.join(", ")}
      placeholder={placeholder}
      aria-label={label}
      onChange={(event) => {
        // The words count while they are typed. The text stays as it is until the field is left.
        setTyped(event.target.value);
        onChange(event.target.value.split(/[,，、]/).map((word) => word.trim()).filter(Boolean));
      }}
      onBlur={() => setTyped(null)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

/** One labelled line of a form: name, help, messages, control, and reset. */
export function FormRow({
  label,
  help,
  detail,
  changed,
  onReset,
  issues = [],
  leading,
  path,
  highlighted,
  stacked,
  onFocus,
  children,
}: {
  label: string;
  help?: string;
  /** Allowed range and default, in one short line. */
  detail?: ReactNode;
  changed?: boolean;
  onReset?: () => void;
  issues?: ReadonlyArray<{ severity: "error" | "warning"; message: string }>;
  leading?: ReactNode;
  path?: string;
  highlighted?: boolean;
  /** Puts the control below the text, for wide controls. */
  stacked?: boolean;
  onFocus?: () => void;
  children: (describedBy: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div
      data-path={path}
      onFocusCapture={onFocus}
      onPointerDownCapture={onFocus}
      className={`scroll-mt-24 border-b border-white/5 px-2.5 py-2 transition-colors last:border-0 ${
        highlighted ? "bg-ember-400/10" : ""
      } ${changed ? "shadow-[inset_3px_0_0_#ffc857]" : ""}`}
    >
      <div className={`flex gap-x-4 gap-y-1.5 ${stacked ? "flex-col" : "flex-col sm:flex-row sm:items-center"}`}>
        <div className={stacked ? "" : "min-w-0 sm:w-[46%] sm:flex-none"}>
          <div className="flex items-center gap-1.5">
            {leading}
            <span className="text-[0.78rem] font-bold leading-tight text-cream-100/90">{label}</span>
            {changed && onReset && (
              <button
                type="button"
                className="focus-ring ml-auto text-[0.64rem] text-ember-300 underline decoration-dotted underline-offset-2 hover:text-ember-300/80 sm:ml-1"
                onClick={onReset}
                aria-label={t("Reset {name}", { name: label })}
              >
                {t("Reset")}
              </button>
            )}
          </div>
          <p id={id} className="mt-0.5 text-[0.66rem] leading-snug text-cream-300/65">
            {help}
            {detail && <span className="block text-cream-300/50">{detail}</span>}
          </p>
        </div>
        <div className="flex min-w-0 flex-1 items-center">{children(id)}</div>
      </div>
      {issues.map((issue) => (
        <p
          key={issue.message}
          role={issue.severity === "error" ? "alert" : undefined}
          className={`mt-1 flex items-start gap-1 text-[0.68rem] leading-snug ${
            issue.severity === "error" ? "text-tomato-400" : "text-ember-300"
          }`}
        >
          <PixelIcon name={issue.severity === "error" ? "close" : "bell"} size={8} className="mt-0.5 flex-none" />
          {issue.message}
        </p>
      ))}
    </div>
  );
}
