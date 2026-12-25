/** Writes docs/CONTENT_REFERENCE.md from the tables that the game itself uses. */
import {
  CONTENT_LIMITS,
  CONTENT_LISTS,
  NODE_FIELDS,
  SKILL_FIELDS,
  SPRITE_FORMATS,
  contentType,
  type FieldDefinition,
} from "../../src/game/domain/configuration/contentSchema";
import { formatParam, formatUnit } from "../../src/game/domain/configuration/paramFormat";
import { PARAM_ENTRIES, SECTIONS, type ParamDefinition } from "../../src/game/domain/configuration/paramRegistry";
import {
  RULE_LIMITS,
  RULE_OPERATORS,
  RULE_SCALES,
  RULE_SUBJECTS,
  RULE_TARGETS,
  RULE_TRIGGERS,
} from "../../src/game/domain/configuration/ruleEngine";
import { FAILURE_TYPES, OBJECTIVE_TYPES } from "../../src/game/domain/goals";
import { PACKAGE_FILES } from "../../src/game/domain/packages";

const code = (value: unknown) => `\`${String(value)}\``;
const codes = (values: readonly unknown[]) => values.map(code).join(", ");

function table(head: string[], rows: string[][]): string {
  const lines = [head, head.map(() => "---"), ...rows];
  return lines.map((cells) => `| ${cells.map((cell) => cell.replace(/\|/g, "\\|")).join(" | ")} |`).join("\n");
}

/** What a JSON author may write, with the display unit where it differs. */
function range(min: number, max: number, unit: Parameters<typeof formatUnit>[1]): string {
  if (unit === "factor") return `${formatUnit(min, unit)} to ${formatUnit(max, unit)}`;
  if (unit === "percent" || unit === "clock") return `${min} to ${max} (${formatUnit(min, unit)} to ${formatUnit(max, unit)})`;
  return `${min} to ${formatUnit(max, unit)}`;
}

function accepts(field: FieldDefinition): string {
  switch (field.kind) {
    case "id":
      return "ID";
    case "number":
      return range(field.min, field.max, field.unit);
    case "toggle":
      return "`true` or `false`";
    case "choice":
      return codes(field.options.map((option) => JSON.stringify(option.value)));
    case "text":
      return `text, up to ${field.max} characters${field.allowEmpty ? ", may be empty" : ""}`;
    case "color":
      return "`\"#rrggbb\"`";
    case "palette":
      return "list of four `\"#rrggbb\"` colors";
    case "flavors":
      return `object with all six flavors, each ${field.min} to ${field.max}`;
    case "someFlavors":
      return `object with any flavors, each ${field.min} to ${field.max}`;
    case "flavorKey":
      return "flavor";
    case "flavorList":
      return `list of up to ${field.max} flavors`;
    case "ref":
      return `${field.ref} ID${field.allowEmpty ? " or `\"\"`" : ""}`;
    case "refs": {
      const what = field.ref === "ingredientOrCategory" ? "ingredient or category" : field.ref === "node" ? "skill" : field.ref;
      return `list of ${field.min > 0 ? `${field.min} to` : "up to"} ${field.max} ${what} IDs`;
    }
    case "tags":
      return `list of up to ${field.max} words`;
    case "days":
      return `list of up to ${field.max} day numbers`;
    case "sprite":
      return `[drawing](SPRITE_SPECIFICATION.md) of ${SPRITE_FORMATS[field.format].width}×${SPRITE_FORMATS[field.format].height} pixels`;
    case "reactions":
      return `object with \`perfect\`, \`great\`, \`good\`, \`meh\`, \`poor\`, \`terrible\`; each a list of up to ${CONTENT_LIMITS.linesPerReaction} lines`;
    case "ranges":
      return "object with any flavors, each `{ \"min\": 0, \"max\": 5 }`";
    case "conditions":
      return "list of [conditions](#conditions)";
    case "effects":
      return "list of [effects](#effects)";
    case "skills":
      return "object of [skills](#skills)";
    case "weatherWeights":
      return "object with weather IDs and their relative chance";
    case "outfit":
      return "`{ \"color\": \"#rrggbb\" or \"\", \"accessory\": ... }` with " + codes(["none", "cap", "glasses", "scarf", "flower", "crown"]);
    case "eventReward":
      return "`{ \"coins\", \"reputation\", \"ingredientId\", \"quantity\", \"minServed\" }`";
    case "nodes":
      return `list of up to ${CONTENT_LIMITS.nodesPerTree} [skill nodes](#skill-nodes)`;
  }
}

function whenMissing(field: FieldDefinition): string {
  if (field.kind === "id") return "required";
  if (field.optional) return field.inherited ? field.inherited.toLowerCase() : "may be left out";
  if (field.kind === "number") return formatUnit(field.default, field.unit);
  if (field.kind === "toggle") return code(field.default);
  if (field.kind === "choice") return code(JSON.stringify(field.default));
  return "expected";
}

const fieldTable = (fields: Record<string, FieldDefinition>) =>
  table(
    ["Field", "Accepts", "If missing", "Meaning"],
    Object.entries(fields).map(([name, field]) => [
      code(name),
      accepts(field),
      whenMissing(field),
      [`**${field.label}.**`, field.help].filter(Boolean).join(" "),
    ]),
  );

function settingAccepts(definition: ParamDefinition): string {
  if (definition.kind === "number") return range(definition.min, definition.max, definition.unit);
  if (definition.kind === "toggle") return "`true` or `false`";
  if (definition.kind === "text") return `text, up to ${definition.maxLength} characters`;
  return codes(Object.keys(definition.options));
}

export function contentReference(): string {
  const fileOf = new Map(Object.entries(PACKAGE_FILES).map(([path, list]) => [list, path]));
  const parts: string[] = [
    "# DinnerBits: Content and Settings Reference",
    "This file is generated from the tables the game uses. Do not edit it by hand: run `npm run docs:reference` in `ecofriendly_frontend` after changing `paramRegistry.ts`, `contentSchema.ts`, `ruleEngine.ts`, or `goals.ts`. A test fails while it is out of date.",
    "How the pieces fit together is explained in [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md) and [CONTENT_PACKAGES.md](CONTENT_PACKAGES.md).",
    "Conventions:",
    [
      "- **ID**: letters, digits, `_`, `:`, `.`, and `-`, starting with a letter or digit, up to 80 characters. IDs are permanent.",
      "- **Flavors**: `salty`, `sweet`, `sour`, `spicy`, `bitter`, `umami`.",
      "- **Percentages** are written as fractions: `0.25` means 25%.",
      "- **Times** are minutes after midnight: `480` means 08:00.",
      "- **×1** is neutral for every multiplier.",
      "- **expected** in the column “If missing”: the entry still loads, with a neutral value and a warning.",
      "- Unknown fields are ignored. A value of the wrong type uses its default and is reported. A value outside its range is reported as an error, and the rules cannot be used until it is fixed.",
    ].join("\n"),
    "## Content",
  ];
  for (const list of CONTENT_LISTS) {
    const type = contentType(list);
    const place = fileOf.get(list);
    parts.push(
      `### ${type.plural}`,
      [
        place ? `Package file: \`${place}\`.` : "Not part of content packages.",
        type.fixed ? `Exactly these ${type.max} entries exist; they can be changed but not added or removed.` : `Up to ${type.max} entries.`,
      ].join(" "),
      fieldTable(type.fields),
    );
  }
  parts.push(
    "### Skills",
    "Used by employees (`skills`, per level) and by skill nodes.",
    fieldTable(SKILL_FIELDS),
    "### Skill nodes",
    fieldTable(NODE_FIELDS),
    "## Rules",
    `Conflicts, custom rules, event requirements, and pairing requirements share one vocabulary. A rule has at most ${RULE_LIMITS.conditionsPerRule} conditions and ${RULE_LIMITS.effectsPerRule} effects.`,
    table(["Trigger", "Runs"], Object.entries(RULE_TRIGGERS).map(([key, label]) => [code(key), label])),
    "### Conditions",
    "`{ \"subject\": \"flavor.sweet\", \"op\": \">=\", \"value\": 4.5 }`",
    table(["`op`", "Meaning"], Object.entries(RULE_OPERATORS).map(([key, label]) => [code(key), label])),
    table(
      ["Subject", "Compares", "Available in", "Meaning"],
      Object.entries(RULE_SUBJECTS).map(([key, info]) => [
        code(key),
        info.kind === "ref"
          ? `${info.ref} ID, with \`==\` or \`!=\``
          : info.kind === "tag"
            ? "text, with `==` or `!=`"
            : info.kind === "tier"
              ? codes(["beginner", "intermediate", "advanced"])
              : info.kind === "flag"
                ? "`1` for yes, `0` for no"
                : `number, ${info.min} to ${info.max}`,
        info.triggers.length === Object.keys(RULE_TRIGGERS).length ? "every trigger" : codes(info.triggers),
        info.label,
      ]),
    ),
    "### Effects",
    "`{ \"target\": \"cost.rent\", \"op\": \"add\", \"value\": 5, \"per\": \"level\" }`",
    "All multipliers of a target are applied first, then all additions. Totals stay within the limits below.",
    table(
      ["Target", "`add` total", "`multiply` total", "Other", "Available in"],
      Object.entries(RULE_TARGETS).map(([key, info]) => [
        `${code(key)} ${info.label}`,
        info.add ? `${info.add.min} to ${info.add.max}` : "",
        info.multiply ? `×${info.multiply.min} to ×${info.multiply.max}` : "",
        info.unlock ? `\`unlock\` with a ${info.unlock} ID` : info.notify ? "`notify` with a text" : "",
        codes(info.triggers),
      ]),
    ),
    "`per` repeats an effect:",
    table(["`per`", "Meaning"], Object.entries(RULE_SCALES).map(([key, label]) => [code(key), label])),
    "## Scenario goals",
    table(
      ["Objective `type`", "`target`", "`subject`", "Meaning"],
      Object.entries(OBJECTIVE_TYPES).map(([key, info]) => [
        code(key),
        info.max > 0 ? `${info.min} to ${info.max}` : "not used",
        info.subject ? `${info.subject} ID` : "",
        `**${info.label}.** ${info.help}${info.standing ? " Has to hold at the end, not only once." : ""}`,
      ]),
    ),
    table(
      ["Failure `type`", "`value`", "Meaning"],
      Object.entries(FAILURE_TYPES).map(([key, info]) => [
        code(key),
        info.max > 0 ? `${info.min} to ${info.max}` : "not used",
        `**${info.label}.** ${info.help}`,
      ]),
    ),
    "## Settings",
    "Profiles and scenarios store settings as `params.<group>.<name>`. Content packages can change the progression settings only, written as `\"group.name\": value`.",
  );
  for (const { id, label } of SECTIONS) {
    const entries = PARAM_ENTRIES.filter((entry) => entry.section === id);
    if (entries.length === 0) continue;
    parts.push(
      `### ${label}`,
      table(
        ["Setting", "Accepts", "Default", "Level", "Meaning"],
        entries.map(({ path, definition }) => [
          code(path),
          settingAccepts(definition),
          formatParam(definition, definition.default),
          definition.level,
          `**${definition.label}.** ${definition.help}`,
        ]),
      ),
    );
  }
  return `${parts.join("\n\n")}\n`;
}
