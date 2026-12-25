import { describe, expect, it } from "vitest";
import { playAutopilotDay } from "../src/game/domain/autopilot";
import { compileRuleset } from "../src/game/domain/configuration/configResolver";
import { readProgress } from "../src/game/domain/progressReader";
import { createRun } from "../src/game/domain/runs";
import * as service from "../src/game/domain/service";
import type { GameProgress } from "../src/game/domain/types";
import { options } from "./support/customGame";
import { randomRules } from "./support/randomRules";

/** The game without the times of the real clock, which differ between two runs. */
const withoutClock = (game: GameProgress | null) =>
  JSON.parse(
    JSON.stringify(game, (key, value) => (["updatedAt", "lastSavedAt", "completedAt"].includes(key) ? undefined : value)),
  );

function badNumbers(value: unknown, path = "game"): string[] {
  if (typeof value === "number") return Number.isFinite(value) ? [] : [`${path} is ${value}`];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, entry]) => badNumbers(entry, `${path}.${key}`));
}

/** Take orders, cook, and serve without a plan, and stop at any moment of the day. */
function playCarelessly(start: GameProgress, session: service.ServiceSession, random: () => number): GameProgress {
  let game = start;
  const seconds = Math.floor(random() * 160);
  for (let second = 0; second < seconds && !game.pendingReport && service.isRunOpen(game); second++) {
    game = service.advanceService(game, session, 1).game;
    const guest = game.customers.find((entry) => entry.state === "waiting" && !game.slots.some((slot) => slot.visitId === entry.id));
    if (guest && random() < 0.4) {
      game = service.takeOrder(game, session, guest.id).game;
      const slotId = game.slots.find((slot) => slot.visitId === guest.id)?.id;
      const stocked = Object.keys(game.inventory).filter((id) => game.inventory[id].quantity > 0);
      if (slotId && stocked.length > 0) {
        for (let count = 1 + random() * 5; count > 0; count--) {
          game = service.addIngredient(game, session, slotId, stocked[Math.floor(random() * stocked.length)]).game;
        }
        if (random() < 0.8) game = service.startCooking(game, session, slotId).game;
      }
    }
    for (const slot of game.slots) {
      if (slot.phase === "ready" && random() < 0.7) game = service.serveDish(game, session, slot.id).game;
    }
  }
  return game;
}

describe("random rules", () => {
  // Raise the count to search for rare problems. The numbers name the rule sets, so a failure can be repeated.
  it("play, save, load, and go on without a difference", () => {
    for (let number = 1; number <= 30; number++) {
      const { snapshot, random } = randomRules(number);
      const { run, game: first } = createRun(options(snapshot, { seed: number }));
      const session: service.ServiceSession = { rules: compileRuleset(run.snapshot), goals: run };
      let game = first;
      for (let day = 0; day < 2 && service.isRunOpen(game); day++) {
        game = playCarelessly(game, session, random);
        const loaded = readProgress(JSON.parse(JSON.stringify(game)), session.rules);
        expect(withoutClock(loaded), `rules ${number}, loaded`).toEqual(withoutClock(game));

        const evening = playAutopilotDay(game, session, "beginner");
        expect(withoutClock(playAutopilotDay(loaded!, session, "beginner")), `rules ${number}, played on`).toEqual(withoutClock(evening));
        expect(badNumbers(evening), `rules ${number}`).toEqual([]);
        const dayIsOver = evening.pendingReport !== null || evening.day > game.day || !service.isRunOpen(evening);
        expect(dayIsOver, `rules ${number}, end of the day`).toBe(true);
        game = evening.pendingReport ? service.startNextDay(evening, session).game : evening;
      }
    }
  });
});
