import { expect, it } from "vitest";
import "../support/browserEnv";
import { idleSettings } from "../support/knobs";

it("settings for time, guests, and the restaurant each change what happens in the game", () => {
  expect(idleSettings("world")).toEqual([]);
}, 60_000);
