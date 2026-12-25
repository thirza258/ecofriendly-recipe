import { expect, it } from "vitest";
import "../support/browserEnv";
import { idleSettings } from "../support/knobs";

it("settings for money and progress each change what happens in the game", () => {
  expect(idleSettings("business")).toEqual([]);
}, 60_000);
