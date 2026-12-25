/** One control per kind of content field. The forms are built from the schema. */
import { useState } from "react";
import { FLAVOR_ORDER } from "../../domain/flavors";
import type {
  CharacterOutfit,
  CustomerSpriteKey,
  EventReward,
  FlavorKey,
  Grade,
  Ingredient,
  PixelSpriteData,
  ProgressionNode,
  RuleCondition,
  RuleEffect,
  RuleTrigger,
} from "../../domain/types";
import { defaultFieldValue } from "../../domain/configuration/configReader";
import {
  ACCESSORIES,
  CONTENT_LIMITS,
  NODE_FIELDS,
  SKILL_FIELDS,
  type FieldDefinition,
} from "../../domain/configuration/contentSchema";
import { readNumber } from "../../domain/configuration/paramFormat";
import { cleanText, type PlainRecord } from "../../domain/configuration/safeData";
import { GRADE_LABELS } from "../../domain/flavorEngine";
import { useRules } from "../../hooks/useRules";
import { FlavorIcon } from "../../sprites/food";
import { PixelIcon } from "../../sprites/icons";
import { drawingOf, getCharacterSprite, getIngredientSprite } from "../../sprites/sprites";
import { t } from "../../i18n";
import {
  AddSelect,
  ChoiceControl,
  ColorControl,
  NumberControl,
  PickList,
  TextControl,
  ToggleControl,
  WordList,
  type ChoiceOption,
} from "./controls";
import { refOptions, useEditor } from "./editor";
import { ConditionsField, EffectsField } from "./RuleFields";
import { SpriteEditor } from "./SpriteEditor";

const GRADES: Grade[] = ["perfect", "great", "good", "meh", "poor", "terrible"];
const PALETTE_NAMES = ["Main color", "Light color", "Dark color", "Accent color"];

function FlavorName({ flavor }: { flavor: FlavorKey }) {
  const { flavors } = useRules();
  return (
    <span className="flex w-20 flex-none items-center gap-1.5 text-[0.72rem] text-cream-200/85">
      <FlavorIcon flavor={flavor} size={12} />
      {flavors[flavor].label}
    </span>
  );
}

function FlavorAmounts({
  field,
  value,
  onChange,
}: {
  field: FieldDefinition & ({ kind: "flavors" } | { kind: "someFlavors" });
  value: Partial<Record<FlavorKey, number>>;
  onChange: (value: Partial<Record<FlavorKey, number>>) => void;
}) {
  const { flavors } = useRules();
  const sparse = field.kind === "someFlavors";
  return (
    <div className="grid w-full gap-x-5 gap-y-1 lg:grid-cols-2">
      {FLAVOR_ORDER.map((flavor) => (
        <div key={flavor} className="flex items-center gap-2">
          <FlavorName flavor={flavor} />
          <NumberControl
            value={value[flavor] ?? (sparse ? field.neutral : 0)}
            min={field.min}
            max={field.max}
            step={sparse ? field.step : 1}
            unit={sparse && field.neutral === 1 ? "factor" : "points"}
            label={`${t(field.label)}: ${flavors[flavor].label}`}
            onChange={(amount) => {
              if (sparse && amount === field.neutral) {
                const { [flavor]: _removed, ...rest } = value;
                void _removed;
                onChange(rest);
              } else onChange({ ...value, [flavor]: amount });
            }}
          />
        </div>
      ))}
    </div>
  );
}

function FlavorRanges({
  value,
  onChange,
}: {
  value: Partial<Record<FlavorKey, { min: number; max: number }>>;
  onChange: (value: Partial<Record<FlavorKey, { min: number; max: number }>>) => void;
}) {
  const { flavors } = useRules();
  return (
    <div className="w-full space-y-1">
      {FLAVOR_ORDER.map((flavor) => {
        const range = value[flavor];
        const { label } = flavors[flavor];
        return (
          <div key={flavor} className="flex flex-wrap items-center gap-2">
            <FlavorName flavor={flavor} />
            <ToggleControl
              value={Boolean(range)}
              label={t("Fixed range for {name}", { name: label })}
              onChange={(on) => {
                const { [flavor]: _removed, ...rest } = value;
                void _removed;
                onChange(on ? { ...rest, [flavor]: { min: 2, max: 4 } } : rest);
              }}
            />
            {range &&
              (["min", "max"] as const).map((edge) => (
                <span key={edge} className="flex items-center gap-1 text-[0.68rem] text-cream-300/65">
                  {edge === "min" ? t("from") : t("to")}
                  <ChoiceControl
                    value={String(range[edge])}
                    options={[0, 1, 2, 3, 4, 5].map((amount) => ({ value: String(amount), label: String(amount) }))}
                    label={edge === "min" ? t("Lowest {name}", { name: label }) : t("Highest {name}", { name: label })}
                    className="w-16"
                    onChange={(next) => onChange({ ...value, [flavor]: { ...range, [edge]: Number(next) } })}
                  />
                </span>
              ))}
          </div>
        );
      })}
    </div>
  );
}

export function SkillsField({
  value,
  onChange,
}: {
  value: Record<string, number>;
  onChange: (value: Record<string, number>) => void;
}) {
  const used = Object.keys(SKILL_FIELDS).filter((key) => value[key] !== undefined);
  const free = Object.entries(SKILL_FIELDS).filter(([key]) => value[key] === undefined);
  return (
    <div className="w-full space-y-1.5">
      {used.length === 0 && <p className="text-[0.68rem] text-cream-300/65">{t("No skills yet.")}</p>}
      {used.map((key) => {
        const field = SKILL_FIELDS[key as keyof typeof SKILL_FIELDS];
        if (field.kind !== "number") return null;
        const label = t(field.label);
        return (
          <div key={key} className="flex flex-wrap items-center gap-2 border border-white/8 bg-black/15 px-2 py-1" title={t(field.help ?? "")}>
            <span className="w-36 flex-none text-[0.72rem] text-cream-200/85">{label}</span>
            {key === "morningRestock" ? (
              <ToggleControl value={value[key] >= 1} label={label} onChange={(on) => onChange({ ...value, [key]: on ? 1 : 0 })} />
            ) : (
              <span className="min-w-[10rem] flex-1">
                <NumberControl
                  value={value[key]}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  unit={field.unit}
                  label={label}
                  onChange={(amount) => onChange({ ...value, [key]: amount })}
                />
              </span>
            )}
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost pixel-btn-sm flex-none"
              aria-label={t("Remove {name}", { name: label })}
              onClick={() => {
                const { [key]: _removed, ...rest } = value;
                void _removed;
                onChange(rest);
              }}
            >
              <PixelIcon name="trash" size={9} />
            </button>
          </div>
        );
      })}
      {free.length > 0 && (
        <AddSelect
          className="max-w-[14rem]"
          label={t("Add a skill")}
          placeholder={t("Add a skill…")}
          options={free.map(([key, field]) => ({ value: key, label: t(field.label) }))}
          onAdd={(key) => {
            const field = SKILL_FIELDS[key as keyof typeof SKILL_FIELDS];
            if (field?.kind === "number") onChange({ ...value, [key]: Math.min(field.max, field.step * 5) });
          }}
        />
      )}
    </div>
  );
}

function ReactionsField({
  value,
  onChange,
}: {
  value: Record<string, string[]>;
  onChange: (value: Record<string, string[]>) => void;
}) {
  const [typed, setTyped] = useState<{ grade: string; text: string } | null>(null);
  return (
    <div className="grid w-full gap-2 lg:grid-cols-2">
      {GRADES.map((grade) => (
        <label key={grade} className="block text-[0.7rem] text-cream-200/80">
          {t(GRADE_LABELS[grade])}
          <textarea
            rows={2}
            className="pixel-input mt-0.5 resize-y font-body text-[0.74rem] leading-snug"
            value={typed?.grade === grade ? typed.text : (value[grade] ?? []).join("\n")}
            placeholder={t("One line per reaction")}
            onChange={(event) => {
              const text = event.target.value;
              setTyped({ grade, text });
              const lines = text
                .split("\n")
                .map((line) => cleanText(line, CONTENT_LIMITS.lineLength))
                .filter(Boolean)
                .slice(0, CONTENT_LIMITS.linesPerReaction);
              onChange({ ...value, [grade]: [...new Set(lines)] });
            }}
            onBlur={() => setTyped(null)}
          />
        </label>
      ))}
    </div>
  );
}

function WeatherWeightsField({
  value,
  onChange,
}: {
  value: Record<string, number>;
  onChange: (value: Record<string, number>) => void;
}) {
  const { snapshot } = useEditor();
  return (
    <div className="grid w-full gap-x-5 gap-y-1 lg:grid-cols-2">
      {snapshot.content.weather.map((weather) => (
        <div key={weather.id} className="flex items-center gap-2">
          <span className="w-20 flex-none truncate text-[0.72rem] text-cream-200/85">{t(weather.name)}</span>
          <NumberControl
            value={value[weather.id] ?? weather.weight}
            min={0}
            max={100}
            step={1}
            unit="count"
            label={t("Chance of {name}", { name: t(weather.name) })}
            onChange={(weight) => onChange({ ...value, [weather.id]: weight })}
          />
        </div>
      ))}
    </div>
  );
}

function RewardField({ value, onChange }: { value: EventReward; onChange: (value: EventReward) => void }) {
  const { snapshot } = useEditor();
  const amount = (key: "coins" | "reputation" | "quantity" | "minServed", label: string, max: number, unit: "coins" | "count") => (
    <div className="flex items-center gap-2">
      <span className="w-32 flex-none text-[0.72rem] text-cream-200/85">{label}</span>
      <NumberControl value={value[key]} min={0} max={max} step={1} unit={unit} label={label} onChange={(next) => onChange({ ...value, [key]: next })} />
    </div>
  );
  return (
    <div className="grid w-full gap-x-5 gap-y-1 lg:grid-cols-2">
      {amount("minServed", t("Guests to serve"), 1000, "count")}
      {amount("coins", t("Coins"), 10_000, "coins")}
      {amount("reputation", t("Reputation"), 1000, "count")}
      <div className="flex items-center gap-2">
        <span className="w-32 flex-none text-[0.72rem] text-cream-200/85">{t("Ingredient")}</span>
        <ChoiceControl
          value={value.ingredientId}
          options={[{ value: "", label: t("None") }, ...refOptions(snapshot, "ingredient")]}
          label={t("Ingredient reward")}
          onChange={(ingredientId) =>
            onChange({ ...value, ingredientId, quantity: ingredientId ? Math.max(1, value.quantity) : 0 })
          }
        />
      </div>
      {value.ingredientId && amount("quantity", t("Portions"), 100, "count")}
    </div>
  );
}

function NodesField({ value, treeId, onChange }: { value: ProgressionNode[]; treeId: string; onChange: (value: ProgressionNode[]) => void }) {
  const cost = NODE_FIELDS.cost;
  const replace = (index: number, change: Partial<ProgressionNode>) =>
    onChange(value.map((node, place) => (place === index ? { ...node, ...change } : node)));
  const freeId = () => {
    const taken = new Set(value.map((node) => node.id));
    for (let number = value.length + 1; ; number++) {
      const id = `${treeId}_skill_${number}`.slice(-80);
      if (!taken.has(id)) return id;
    }
  };
  return (
    <div className="w-full space-y-2">
      {value.map((node, index) => {
        const name = node.name || t("Skill {number}", { number: index + 1 });
        const others: ChoiceOption[] = value
          .filter((other) => other.id !== node.id)
          .map((other) => ({ value: other.id, label: t(other.name) || other.id }));
        return (
          <fieldset key={node.id} className="space-y-1.5 border border-white/10 bg-black/15 p-2">
            <legend className="px-1 text-[0.72rem] font-bold text-ember-300">{t(name)}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-[10rem] flex-1">
                <TextControl value={node.name} max={40} label={t("Skill name")} onChange={(next) => replace(index, { name: next })} />
              </span>
              {cost.kind === "number" && (
                <span className="flex items-center gap-1.5 text-[0.7rem] text-cream-300/70">
                  {t("Skill points")}
                  <ChoiceControl
                    value={String(node.cost)}
                    options={Array.from({ length: cost.max }, (_, place) => ({ value: String(place + 1), label: String(place + 1) }))}
                    label={t("Skill points for {name}", { name })}
                    className="w-16"
                    onChange={(next) => replace(index, { cost: Number(next) })}
                  />
                </span>
              )}
              <button
                type="button"
                className="pixel-btn pixel-btn-ghost pixel-btn-sm"
                aria-label={t("Remove {name}", { name })}
                onClick={() =>
                  onChange(
                    value
                      .filter((_, place) => place !== index)
                      .map((other) => ({ ...other, requires: other.requires.filter((id) => id !== node.id) })),
                  )
                }
              >
                <PixelIcon name="trash" size={9} />
              </button>
            </div>
            <TextControl value={node.description} max={160} label={t("Skill description")} placeholder={t("Description")} onChange={(next) => replace(index, { description: next })} />
            <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-cream-300/70">
              {t("Requires")}
              <PickList value={node.requires} options={others} max={4} label={t("Requires")} empty={t("Nothing")} onChange={(requires) => replace(index, { requires })} />
            </div>
            <SkillsField value={node.skills as Record<string, number>} onChange={(skills) => replace(index, { skills })} />
          </fieldset>
        );
      })}
      {value.length < CONTENT_LIMITS.nodesPerTree && (
        <button
          type="button"
          className="pixel-btn pixel-btn-sm"
          onClick={() =>
            onChange([...value, { id: freeId(), name: t("New skill"), description: "", cost: 1, requires: [], skills: { dishScore: 1 } }])
          }
        >
          <PixelIcon name="plus" size={8} />
          {t("Add a skill")}
        </button>
      )}
    </div>
  );
}

/** Control for one field of an authored entry. */
export function ContentField({
  name,
  field,
  entry,
  onChange,
  describedBy,
}: {
  name: string;
  field: FieldDefinition;
  entry: PlainRecord;
  onChange: (value: unknown) => void;
  describedBy: string;
}) {
  const { snapshot } = useEditor();
  const { flavors } = useRules();
  const label = t(field.label);
  const stored = entry[name];
  const value = stored === undefined ? defaultFieldValue(field) : stored;
  const flavorOptions: ChoiceOption[] = FLAVOR_ORDER.map((key) => ({ value: key, label: flavors[key].label }));
  const triggerFor = (trigger: RuleTrigger | "rule") => (trigger === "rule" ? (entry.trigger as RuleTrigger) : trigger);

  switch (field.kind) {
    case "id":
      return <code className="font-pixel text-[0.78rem] text-cream-200/85">{String(value)}</code>;
    case "number":
      return (
        <NumberControl
          value={value as number}
          min={field.min}
          max={field.max}
          step={field.step}
          unit={field.unit}
          label={label}
          describedBy={describedBy}
          onChange={onChange}
        />
      );
    case "toggle":
      return <ToggleControl value={value as boolean} label={label} describedBy={describedBy} onChange={onChange} />;
    case "choice":
      return (
        <ChoiceControl
          value={String(value)}
          options={field.options.map((option) => ({ value: String(option.value), label: t(option.label) }))}
          label={label}
          describedBy={describedBy}
          onChange={(next) => onChange(field.options.find((option) => String(option.value) === next)?.value)}
        />
      );
    case "text":
      return (
        <TextControl
          value={value as string}
          max={field.max}
          multiline={field.multiline}
          label={label}
          describedBy={describedBy}
          onChange={onChange}
        />
      );
    case "color":
      return <ColorControl value={value as string} label={label} allowEmpty={field.allowEmpty} onChange={onChange} />;
    case "palette":
      return (
        <div className="flex flex-wrap gap-2">
          {(value as string[]).map((color, index) => (
            <ColorControl
              key={index}
              value={color}
              label={t(PALETTE_NAMES[index])}
              onChange={(next) => onChange((value as string[]).map((old, place) => (place === index ? next : old)))}
            />
          ))}
        </div>
      );
    case "flavors":
    case "someFlavors":
      return <FlavorAmounts field={field} value={value as Partial<Record<FlavorKey, number>>} onChange={onChange} />;
    case "flavorKey":
      return <ChoiceControl value={value as string} options={flavorOptions} label={label} describedBy={describedBy} onChange={onChange} />;
    case "flavorList":
      return <PickList value={value as string[]} options={flavorOptions} max={field.max} label={label} empty={t("None")} onChange={onChange} />;
    case "ref":
      return (
        <ChoiceControl
          value={value as string}
          options={[...(field.allowEmpty ? [{ value: "", label: t("None") }] : []), ...refOptions(snapshot, field.ref)]}
          label={label}
          describedBy={describedBy}
          onChange={onChange}
        />
      );
    case "refs":
      return (
        <PickList
          value={value as string[]}
          options={field.ref === "node" ? [] : refOptions(snapshot, field.ref)}
          max={field.max}
          label={label}
          empty={t("None")}
          onChange={onChange}
        />
      );
    case "tags":
      return (
        <WordList
          value={value as string[]}
          label={label}
          placeholder={t("For example fresh, summer")}
          onChange={(words) =>
            onChange([...new Set(words.map((word) => cleanText(word, 24).toLowerCase()).filter(Boolean))].slice(0, field.max))
          }
        />
      );
    case "days":
      return (
        <WordList
          value={value as number[]}
          label={label}
          placeholder={t("For example 7, 14, 21")}
          onChange={(words) =>
            onChange(
              [...new Set(words.map((word) => readNumber(word, 10_000) ?? 0).filter((day) => Number.isInteger(day) && day >= 1 && day <= 10_000))]
                .sort((a, b) => a - b)
                .slice(0, field.max),
            )
          }
        />
      );
    case "sprite":
      return (
        <SpriteEditor
          value={stored as PixelSpriteData | undefined}
          format={field.format}
          start={() => {
            const { shape, colors } = entry as unknown as Ingredient;
            const character = (entry.sprite || "chef") as CustomerSpriteKey;
            return drawingOf(field.format === "icon" ? getIngredientSprite(shape, colors) : getCharacterSprite(character));
          }}
          onChange={onChange}
        />
      );
    case "reactions":
      return <ReactionsField value={value as Record<string, string[]>} onChange={onChange} />;
    case "ranges":
      return <FlavorRanges value={value as Partial<Record<FlavorKey, { min: number; max: number }>>} onChange={onChange} />;
    case "conditions":
      return <ConditionsField value={value as RuleCondition[]} trigger={triggerFor(field.trigger)} onChange={onChange} />;
    case "effects":
      return <EffectsField value={value as RuleEffect[]} trigger={triggerFor(field.trigger)} onChange={onChange} />;
    case "skills":
      return <SkillsField value={value as Record<string, number>} onChange={onChange} />;
    case "weatherWeights":
      return <WeatherWeightsField value={value as Record<string, number>} onChange={onChange} />;
    case "outfit": {
      const outfit = value as CharacterOutfit;
      return (
        <div className="flex flex-wrap items-center gap-2">
          <ColorControl value={outfit.color ?? ""} label={t("Clothing color")} allowEmpty onChange={(color) => onChange({ ...outfit, color })} />
          <ChoiceControl
            value={outfit.accessory ?? "none"}
            options={ACCESSORIES.map(([key, title]) => ({ value: key, label: t(title) }))}
            label={t("Accessory")}
            className="w-32"
            onChange={(accessory) => onChange({ ...outfit, accessory })}
          />
        </div>
      );
    }
    case "eventReward":
      return <RewardField value={value as EventReward} onChange={onChange} />;
    case "nodes":
      return <NodesField value={value as ProgressionNode[]} treeId={String(entry.id)} onChange={onChange} />;
  }
}
