/**
 * Parts of the game that are not in the first download: the editors, the
 * laboratory, and the panels of custom games, together with their translations.
 *
 * A part is fetched when it is shown for the first time. fetchRemainingParts()
 * gets the others in the background, so that a connection lost later takes
 * nothing away from a running game.
 */
import { createElement, useEffect, useState, type ComponentType, type ReactElement } from "react";
import { loadExtendedTexts } from "../../i18n";
import { PartStatus, type PartPlace } from "./PartStatus";

const fetchers: Array<() => Promise<void>> = [];

/** A part that closes itself through `onClose` can also be closed when it could not be loaded. */
export function onDemand<Props extends { onClose?: () => void }>(
  place: PartPlace,
  load: () => Promise<ComponentType<Props>>,
): (props: Props) => ReactElement {
  let part: ComponentType<Props> | null = null;
  const fetchPart = async () => {
    if (part) return;
    const [loaded] = await Promise.all([load(), loadExtendedTexts()]);
    part = loaded;
  };
  fetchers.push(fetchPart);

  return function OnDemand(props: Props) {
    const [failed, setFailed] = useState(false);
    const [, setReady] = useState(part !== null);
    useEffect(() => {
      if (failed) return;
      let shown = true;
      fetchPart().then(
        () => shown && setReady(true),
        () => shown && setFailed(true),
      );
      return () => {
        shown = false;
      };
    }, [failed]);
    if (part) return createElement(part, props);
    return createElement(PartStatus, { place, onRetry: failed ? () => setFailed(false) : undefined, onClose: props.onClose });
  };
}

/** Fetch the parts nobody has opened yet, one after another. A part that fails is fetched again when it is shown. */
export async function fetchRemainingParts(): Promise<void> {
  // Parts can bring parts of their own, which join the list while it is walked.
  for (const fetchPart of fetchers) await fetchPart().catch(() => undefined);
}
