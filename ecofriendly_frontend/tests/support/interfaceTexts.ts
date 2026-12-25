/**
 * Every English text that the game passes to t().
 *
 * Literal calls are read from the source with the TypeScript parser. Texts
 * that live in tables, such as setting names, come from the tables.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { STARTER_COLLECTIONS } from "../../src/game/domain/content/collectionData";
import { SCENE_TEXTS, STAR_TEXTS } from "../../src/game/domain/content/storyTexts";
import { STAR_GUESTS } from "../../src/game/domain/content/storyData";
import { authoredTexts, contentTexts } from "../../src/game/domain/configuration/authoredTexts";
import { OFFICIAL_SNAPSHOT } from "../../src/game/domain/configuration/configDefaults";
import { officialPresets } from "../../src/game/domain/configuration/configPresets";
import {
  CONTENT_LISTS,
  NODE_FIELDS,
  SKILL_FIELDS,
  contentType,
  type FieldDefinition,
} from "../../src/game/domain/configuration/contentSchema";
import { PARAM_ENTRIES, SECTIONS } from "../../src/game/domain/configuration/paramRegistry";
import {
  RULE_OPERATORS,
  RULE_SCALES,
  RULE_SUBJECTS,
  RULE_TARGETS,
  RULE_TRIGGERS,
} from "../../src/game/domain/configuration/ruleEngine";
import { FLAVOR_DATA } from "../../src/game/domain/flavors";
import { FAILURE_TYPES, OBJECTIVE_TYPES } from "../../src/game/domain/goals";
import { SCENARIO_ICONS } from "../../src/game/domain/scenarios";
import { scenarioTemplates } from "../../src/game/domain/scenarioTemplates";

const SOURCE = fileURLToPath(new URL("../../src", import.meta.url));

export function sourceFiles(folder = SOURCE): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "i18n" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** The literals an expression can evaluate to, following ?:, ??, and parentheses. */
function literals(node: ts.Expression): string[] {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isParenthesizedExpression(node)) return literals(node.expression);
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return [...literals(node.left), ...literals(node.right)];
  return [];
}

/** Texts written directly into t("..."), with the files that use them, and every other string. */
export function sourceTexts(): { translated: Map<string, string[]>; all: Set<string> } {
  const translated = new Map<string, string[]>();
  const all = new Set<string>();
  for (const file of sourceFiles()) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
    const visit = (node: ts.Node) => {
      if (ts.isStringLiteralLike(node)) all.add(node.text);
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "t" && node.arguments[0]) {
        for (const text of literals(node.arguments[0])) {
          if (/\p{L}/u.test(text)) translated.set(text, [...(translated.get(text) ?? []), file.slice(SOURCE.length + 1)]);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { translated, all };
}

function fieldTexts(fields: Record<string, FieldDefinition>): Array<string | undefined> {
  return Object.values(fields).flatMap((field) => [
    field.label,
    field.help,
    field.group,
    field.inherited,
    ...(field.kind === "choice" ? field.options.map((option) => option.label) : []),
  ]);
}

/** What star guests are called and what they say. */
function starTexts(): string[] {
  return [
    ...STAR_GUESTS.flatMap((star) => [star.name, star.title, star.description, star.quote, ...Object.values(star.reactions).flat()]),
    ...Object.values(STAR_TEXTS).flatMap(({ won, ...others }) => [...won, ...Object.values(others)].map(([, text]) => text)),
    ...Object.values(SCENE_TEXTS).flatMap(({ title, lines }) => [title, ...lines.map(([, text]) => text)]),
  ];
}

/** Texts from the tables behind settings, content, rules, goals, presets, and templates. */
export function tableTexts(): Set<string> {
  const texts: Array<string | undefined> = [
    ...SECTIONS.flatMap((section) => [section.label, section.description]),
    ...PARAM_ENTRIES.flatMap(({ groupTitle, system, definition }) => [
      groupTitle,
      system,
      definition.label,
      definition.help,
      ...(definition.kind === "choice" ? Object.values(definition.options as Record<string, string>) : []),
    ]),
    ...CONTENT_LISTS.flatMap((list) => {
      const type = contentType(list);
      return [type.singular, type.plural, ...fieldTexts(type.fields)];
    }),
    ...fieldTexts(SKILL_FIELDS),
    ...fieldTexts(NODE_FIELDS),
    ...Object.values(RULE_SUBJECTS).map((subject) => subject.label),
    ...Object.values(RULE_TARGETS).map((target) => target.label),
    ...Object.values(RULE_TRIGGERS),
    ...Object.values(RULE_OPERATORS),
    ...Object.values(RULE_SCALES),
    ...[...Object.values(OBJECTIVE_TYPES), ...Object.values(FAILURE_TYPES)].flatMap((info) => [info.label, info.help]),
    ...SCENARIO_ICONS.map(([, label]) => label),
    ...Object.values(FLAVOR_DATA).flatMap(({ short, noun, tip }) => [short, noun, tip]),
    ...contentTexts(OFFICIAL_SNAPSHOT.content),
    ...starTexts(),
    ...STARTER_COLLECTIONS.flatMap(({ collection, added }) => [
      collection.name,
      collection.description,
      ...added.flatMap((entry) => [entry.name, entry.description, entry.note, entry.origin]),
    ]),
    ...[...officialPresets(), ...scenarioTemplates()].flatMap((source) => [
      source.name,
      source.description,
      ...authoredTexts(source.ruleset),
    ]),
  ];
  return new Set(texts.filter((text): text is string => Boolean(text) && /\p{L}/u.test(text as string)));
}
