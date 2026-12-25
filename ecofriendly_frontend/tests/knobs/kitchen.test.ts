import { expect, it } from "vitest";
import "../support/browserEnv";
import { idleSettings } from "../support/knobs";

it("settings for cooking, flavors, and scoring each change what happens in the game", () => {
  expect(idleSettings("kitchen")).toEqual([]);
}, 60_000);
