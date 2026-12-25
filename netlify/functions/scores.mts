import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";

// Each player's longest run is one entry whose key sorts by distance:
//   board/<distance counted down from MAX>_<player id>  ->  { name, m }
//   player/<player id>                                  ->  { key }
// Player ids are random, made on the player's device, and never sent back out.
const MAX = 99_999_999, LIMIT = 300_000, FASTEST = 74; // metres, metres, metres per second
const BLOCKED = ["fuck","shit","cunt","bitch","nigg","fagg","rape","porn","penis","vagina","hitler","nazi","dick","pussy","whore","slut","cock"];
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const store = () => getStore({ name: "leaderboard", consistency: "strong" });
const metres = (key: string) => MAX - Number(key.slice(6, 14));

async function top(id: string | null) {
  const s = store();
  const { blobs } = await s.list({ prefix: "board/" });
  const best = new Map<string, string>(); // one row per player, even if two saves overlapped
  for (const key of blobs.map((b) => b.key).sort()) {
    const who = key.slice(15);
    if (!best.has(who)) best.set(who, key);
  }
  const keys = [...best.values()];
  const rows = await Promise.all(keys.slice(0, 10).map(async (key) => {
    const v = (await s.get(key, { type: "json" })) as { name: string } | null;
    return { name: v?.name ?? "Skier", m: metres(key), you: !!id && key.slice(15) === id };
  }));
  const at = id ? keys.findIndex((k) => k.slice(15) === id) : -1;
  return { top: rows, you: at < 0 ? null : { rank: at + 1, m: metres(keys[at]) } };
}

export default async (req: Request) => {
  const okId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9-]{36}$/.test(v);
  if (req.method === "GET") {
    const id = req.headers.get("x-player");
    return json(await top(okId(id) ? id : null));
  }
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const name = String(b?.name ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 12);
  const m = Math.floor(Number(b?.m)), secs = Number(b?.secs);
  if (!okId(b?.id) || !name) return json({ error: "Type a nickname first." }, 400);
  const plain = name.toLowerCase().replace(/[^a-z]/g, "");
  if (BLOCKED.some((w) => plain.includes(w))) return json({ error: "Please pick a different nickname." }, 400);
  if (!(m >= 1 && m <= LIMIT) || !(secs > 0) || m > secs * FASTEST + 20) return json({ error: "That distance doesn't look right." }, 400);

  const s = store();
  const old = (await s.get(`player/${b.id}`, { type: "json" })) as { key: string } | null;
  const best = Math.max(m, old ? metres(old.key) : 0);
  const key = `board/${String(MAX - best).padStart(8, "0")}_${b.id}`;
  await s.setJSON(key, { name, m: best });
  await s.setJSON(`player/${b.id}`, { key });
  if (old && old.key !== key) await s.delete(old.key);
  return json(await top(b.id));
};

export const config: Config = {
  path: "/api/scores",
  method: ["GET", "POST"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 40 },
};
