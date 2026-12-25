import { STARTER_COLLECTIONS } from "../../domain/content/collectionData";
import { OFFICIAL_SNAPSHOT } from "../../domain/configuration/configDefaults";
import { contentType } from "../../domain/configuration/contentSchema";
import { addCollection, collectionFile, exportCollection, parseCollectionFile } from "../../domain/configuration/configFiles";
import type { RulesetContent } from "../../domain/configuration/configTypes";
import { downloadText } from "../../services/download";
import { useGameStore } from "../../stores/gameStore";
import { PixelIcon } from "../../sprites/icons";
import { t } from "../../i18n";
import { FileButton } from "../ui/FileButton";
import { useEditor } from "./editor";

const OFFICIAL_INGREDIENTS = OFFICIAL_SNAPSHOT.content.ingredients;

/** Add starter collections, and move collections between profiles as files. */
export function CollectionTools() {
  const { snapshot, setContent } = useEditor();
  const notify = useGameStore((state) => state.notify);
  const { content } = snapshot;

  const add = (file: Parameters<typeof addCollection>[1]) => {
    const merged = addCollection(content, file);
    const { max } = contentType("ingredients");
    if (merged.content.ingredients.length > max) {
      notify(t("Too many ingredients"), t("A profile can hold at most {count}.", { count: max }), "error");
      return;
    }
    setContent({
      collections: merged.content.collections,
      ingredients: merged.content.ingredients,
      categories: merged.content.categories,
    } satisfies Partial<RulesetContent>);
    notify(
      t("{name} added", { name: t(file.collection.name) }),
      merged.kept.length > 0
        ? t("New ingredients: {count}. Your own versions were kept: {names}.", {
            count: merged.added,
            names: merged.kept.slice(0, 5).join(", "),
          })
        : t("New ingredients: {count}.", { count: merged.added }),
      "success",
      "leaf",
    );
  };

  const importText = (text: string) => {
    const result = parseCollectionFile(text);
    if (!result.ok) notify(t("Import failed"), result.error, "error");
    else add(result.file);
  };

  const present = new Set(content.collections.map((entry) => entry.id));
  return (
    <section className="pixel-panel-soft space-y-2 p-2.5" aria-label={t("Starter collections")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-pixel text-[0.86rem] font-bold text-ember-300">{t("Starter collections")}</h3>
        <FileButton onText={importText} onError={(message) => notify(t("Import failed"), message, "error")}>
          {t("Import a collection")}
        </FileButton>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {STARTER_COLLECTIONS.map(({ collection, added }) => (
          <button
            key={collection.id}
            type="button"
            className="pixel-btn pixel-btn-sm"
            disabled={present.has(collection.id)}
            title={t(collection.description)}
            onClick={() =>
              add({
                collection,
                // Official ingredients come along in case this profile deleted them.
                ingredients: [...OFFICIAL_INGREDIENTS.filter((entry) => collection.ingredients.includes(entry.id)), ...added],
                categories: [],
              })
            }
          >
            <PixelIcon name={present.has(collection.id) ? "check" : "plus"} size={8} />
            {t(collection.name)}
          </button>
        ))}
      </div>
      {content.collections.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[0.7rem] text-cream-300/75">
          {t("Export")}
          {content.collections.map((collection) => (
            <button
              key={collection.id}
              type="button"
              className="pixel-chip hover:text-cream-100"
              aria-label={t("Export {name}", { name: t(collection.name) })}
              onClick={() => downloadText(`collection-${collection.id}`, exportCollection(collectionFile(content, collection)))}
            >
              {t(collection.name)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
