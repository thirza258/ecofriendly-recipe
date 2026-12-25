import { createHash } from "node:crypto";

export interface StoredSave {
  version: number;
  game: unknown;
  saved_at: string;
  checksum: string;
  device: string;
}

interface Player {
  username: string | null;
  saves: Partial<Record<string, StoredSave>>;
}

export interface CloudRequest {
  method: string;
  path: string;
  token: string;
  body: Record<string, unknown>;
}

export interface CloudAnswer {
  status: number;
  body: unknown;
}

const answer = (status: number, body: unknown): CloudAnswer => ({ status, body });
const refuse = (status: number, code: string) => answer(status, { code, detail: "" });

/**
 * The part of the server that accounts need, in memory. It follows the same rules
 * as `ecofriendly-backend/game/views.py`, where `game/tests.py` checks them.
 */
export class FakeCloud {
  /** While false, nothing gets through. */
  online = true;
  readonly players = new Map<string, Player>();
  readonly requests: CloudRequest[] = [];
  private clock = Date.UTC(2030, 0, 1);

  player(username: string): (Player & { token: string }) | null {
    for (const [token, player] of this.players) if (player.username === username) return { token, ...player };
    return null;
  }

  /** The saves uploaded for a player, oldest first. */
  uploads(token: string): CloudRequest[] {
    return this.requests.filter((request) => request.method === "POST" && request.path === "/game/save/" && request.token === token);
  }

  store(token: string, slot: string, game: unknown, device = "", version = 3): StoredSave {
    const save: StoredSave = {
      version,
      game,
      saved_at: new Date((this.clock += 1000)).toISOString(),
      checksum: createHash("sha256").update(JSON.stringify(game)).digest("hex"),
      device,
    };
    this.known(token).saves[slot] = save;
    return save;
  }

  /** `path` starts after `/api/v1`. */
  handle(method: string, path: string, token: string, body: Record<string, unknown> = {}): CloudAnswer {
    this.requests.push({ method, path, token, body });
    const [route, query = ""] = path.split("?");
    const username = String(body.username ?? "").normalize("NFKC").trim().toLowerCase();

    if (route.startsWith("/game/account/") && !/^[a-z0-9_-]{3,20}$/.test(username)) return refuse(400, "invalid_username");
    if (route === "/game/account/sign-in/") {
      const found = this.player(username);
      if (!found) return refuse(404, "unknown_username");
      return answer(200, { token: found.token, username, save: this.envelope(found.token, "auto") });
    }
    if (!token) return answer(401, { detail: "" });
    const player = this.known(token);
    if (route === "/game/account/sign-up/") {
      const created = player.username === null;
      if (created && this.player(username)) return refuse(409, "username_taken");
      if (!created && player.username !== username) return refuse(409, "already_signed_up");
      player.username = username;
      return answer(created ? 201 : 200, { token, username });
    }
    if (route === "/game/profile/") return answer(200, { player: { username: player.username }, profile: {} });
    if (route === "/game/save/" && method === "GET") {
      const save = this.envelope(token, new URLSearchParams(query).get("slot") ?? "auto");
      return save ? answer(200, save) : answer(404, { detail: "" });
    }
    if (route === "/game/save/") {
      const { slot, payload, version, device = "", base = "" } = body;
      const stored = player.saves[String(slot)];
      if (slot === "auto" && stored && stored.device !== "" && stored.device !== device && stored.checksum !== base) {
        return refuse(409, "save_conflict");
      }
      const { saved_at, checksum } = this.store(token, String(slot), payload, String(device), Number(version));
      return answer(201, { slot, version, saved_at, checksum });
    }
    return answer(route === "/game/leaderboard/" ? 200 : 201, { leaderboard: [] });
  }

  private known(token: string): Player {
    const player = this.players.get(token) ?? { username: null, saves: {} };
    this.players.set(token, player);
    return player;
  }

  private envelope(token: string, slot: string) {
    const save = this.players.get(token)?.saves[slot];
    return save ? { slot, ...save } : null;
  }
}
