import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "arkhe-coplay-test-"));
const testDbPath = path.join(tmpRoot, "coplay-test.sqlite");
const testStorageDir = path.join(tmpRoot, "storage");
const testLogDir = path.join(tmpRoot, "logs");

process.env.DATABASE_URL = testDbPath;
process.env.STORAGE_DRIVER = "LOCAL_FS";
process.env.STORAGE_LOCAL_DIR = testStorageDir;
process.env.LOG_DIR = testLogDir;
process.env.ALLOW_DEV_QUICK_LOGIN = "true";
process.env.APP_SECRET = "test-secret-for-local-boot-verification";

let app: (typeof import("./boot"))["default"];
let seed: (typeof import("../db/seed"))["seed"];
let closeDb: (typeof import("./queries/connection"))["closeDb"];
let getDb: (typeof import("./queries/connection"))["getDb"];
let schema: typeof import("../db/schema");

function extractCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
}

describe("Arkhe Coplay 本地零依赖 SQLite + LOCAL_FS + 本地鉴权全链路", () => {
  beforeAll(async () => {
    const connMod = await import("./queries/connection");
    closeDb = connMod.closeDb;
    getDb = connMod.getDb;
    schema = await import("../db/schema");
    const seedMod = await import("../db/seed");
    seed = seedMod.seed;
    const bootMod = await import("./boot");
    app = bootMod.default;
  });

  afterAll(() => {
    closeDb?.();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("连续两次执行 seed 完全幂等，仅包含 9 款无 GPL 传染作品与 3 个预置账号", async () => {
    await seed();
    const firstGames = await getDb().select().from(schema.games);
    const firstVersions = await getDb().select().from(schema.gameVersions);
    expect(firstGames).toHaveLength(9);
    expect(firstVersions).toHaveLength(9);

    // Run seed a second time consecutively to verify strict idempotency
    await seed();
    const secondGames = await getDb().select().from(schema.games);
    const secondVersions = await getDb().select().from(schema.gameVersions);
    expect(secondGames).toHaveLength(9);
    expect(secondVersions).toHaveLength(9);

    const slugs = secondGames.map((g) => g.slug).sort();
    expect(slugs).not.toContain("open-hextris");
    expect(slugs).not.toContain("open-clumsy-bird");
    expect(slugs).toEqual([
      "breathing-space",
      "client-sorter",
      "night-store",
      "open-2048",
      "open-tower-game",
      "palette-lab",
      "rooftop-garden",
      "small-steps",
      "weekly-escape",
    ]);

    const openSourceGames = secondGames.filter((g) => g.sourceType === "open_source");
    expect(openSourceGames).toHaveLength(2);
    expect(openSourceGames.every((g) => g.sourceLicense === "MIT")).toBe(true);
  }, 30_000);

  it("支持预置三角色一键登录、新邮箱注册与密码登录", async () => {
    const devRes = await app.request("http://127.0.0.1:3300/api/auth/dev-accounts");
    expect(devRes.status).toBe(200);
    const devBody = (await devRes.json()) as { enabled: boolean; accounts: Array<{ roleKey: string; email: string }> };
    expect(devBody.enabled).toBe(true);
    expect(devBody.accounts.map((a) => a.roleKey)).toEqual(["player", "creator", "admin"]);

    for (const role of ["player", "creator", "admin"] as const) {
      const loginRes = await app.request("http://127.0.0.1:3300/api/auth/quick-login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
        body: JSON.stringify({ role }),
      });
      expect(loginRes.status).toBe(200);
      const cookie = extractCookie(loginRes);
      expect(cookie).toContain("kimi_sid=");

      const meRes = await app.request("http://127.0.0.1:3300/api/auth/me", {
        headers: { Cookie: cookie, Host: "127.0.0.1:3300" },
      });
      const meBody = (await meRes.json()) as { user: { email: string; role: string } | null };
      expect(meBody.user?.email).toBe(`${role}@arkhe.local`);
      expect(meBody.user?.role).toBe(role === "admin" ? "admin" : "user");
    }

    // Register a brand new local email account & re-login with password
    const regRes = await app.request("http://127.0.0.1:3300/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
      body: JSON.stringify({
        email: "newplayer@arkhe.local",
        password: "Password123!",
        name: "新注册测试玩家",
      }),
    });
    expect(regRes.status).toBe(201);
    expect(extractCookie(regRes)).toContain("kimi_sid=");

    const badLogin = await app.request("http://127.0.0.1:3300/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
      body: JSON.stringify({ email: "newplayer@arkhe.local", password: "wrong" }),
    });
    expect(badLogin.status).toBe(401);

    const okLogin = await app.request("http://127.0.0.1:3300/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
      body: JSON.stringify({ email: "newplayer@arkhe.local", password: "Password123!" }),
    });
    expect(okLogin.status).toBe(200);
  });

  it("LOCAL_FS 签名读取、签名直传、创作者上传 ZIP 并在沙箱返回安全头", async () => {
    // 1. Verify seeded open-2048 runtime index.html & static JS asset
    const allGames = await getDb().select().from(schema.games);
    const g2048 = allGames.find((g) => g.slug === "open-2048")!;
    expect(g2048.currentVersionId).toBeTruthy();

    const htmlRes = await app.request(
      `http://127.0.0.1:3300/api/runtime/${g2048.currentVersionId}/index.html`,
    );
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("x-content-type-options")).toBe("nosniff");
    const csp = htmlRes.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("sandbox allow-scripts");
    expect(csp).not.toContain("allow-same-origin");

    const jsRes = await app.request(
      `http://127.0.0.1:3300/api/runtime/${g2048.currentVersionId}/js/game_manager.js`,
    );
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get("content-type")).toContain("text/javascript");
    expect(jsRes.headers.get("x-content-type-options")).toBe("nosniff");

    // 2. Quick-login as creator, create a draft game via tRPC, upload a ZIP package, and preview in sandbox
    const creatorLogin = await app.request("http://127.0.0.1:3300/api/auth/quick-login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3300" },
      body: JSON.stringify({ role: "creator" }),
    });
    const creatorCookie = extractCookie(creatorLogin);

    // Test presigned direct PUT upload & signed GET read
    const presignRes = await app.request("http://127.0.0.1:3300/api/uploads/presign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: creatorCookie,
        Host: "127.0.0.1:3300",
      },
      body: JSON.stringify({ fileName: "note.txt", contentType: "text/plain", kind: "content" }),
    });
    expect(presignRes.status).toBe(200);
    const { presigned } = (await presignRes.json()) as {
      presigned: { key: string; url: string; headers: Record<string, string> };
    };
    const putRes = await app.request(`http://127.0.0.1:3300${presigned.url}`, {
      method: "PUT",
      headers: presigned.headers,
      body: "arkhe-local-storage-ok",
    });
    expect(putRes.status).toBe(201);

    // Tampered signature must return 403
    const tamperedGet = await app.request(
      `http://127.0.0.1:3300/api/storage/object/${presigned.key}?exp=9999999999&sig=${"0".repeat(64)}`,
    );
    expect(tamperedGet.status).toBe(403);

    // Create a game as creator via tRPC
    const createGameRes = await app.request("http://127.0.0.1:3300/api/trpc/creator.createGame", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: creatorCookie,
        Host: "127.0.0.1:3300",
      },
      body: JSON.stringify({
        json: {
          contentKind: "game",
          title: "本地上传冒烟作品",
          tagline: "验证本地 ZIP 上传与沙箱隔离运行",
          description: "这是一个用于验证本地创作者上传 ZIP 运行包并在安全沙箱中预览加载的测试作品。",
          genre: "解谜",
          tags: "测试,沙箱",
          engine: "HTML5",
          rightsDeclared: true,
        },
      }),
    });
    expect(createGameRes.status).toBe(200);
    const createdBody = (await createGameRes.json()) as { result: { data: { json: { id: number } } } };
    const createdGameId = createdBody.result.data.json.id;
    expect(createdGameId).toBeGreaterThan(0);

    // Build a valid ZIP package with index.html + app.js
    const zip = new AdmZip();
    zip.addFile(
      "index.html",
      Buffer.from("<!doctype html><html><body><script src=\"app.js\"></script><h1>Smoke OK</h1></body></html>"),
    );
    zip.addFile("app.js", Buffer.from("console.log('sandbox-zip-ok');"));
    const zipBuf = zip.toBuffer();

    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(zipBuf)], { type: "application/zip" }), "smoke.zip");
    form.append("kind", "package");
    form.append("gameId", String(createdGameId));
    form.append("version", "1.0.0");
    form.append("changelog", "初次上传验证");

    const uploadRes = await app.request("http://127.0.0.1:3300/api/uploads", {
      method: "POST",
      headers: { Cookie: creatorCookie, Host: "127.0.0.1:3300" },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as { asset: { id: number; entryFile: string } };
    const newVersionId = uploadJson.asset.id;

    // Draft game runtime must reject anonymous preview (403) and allow creator preview (200)
    const anonPreview = await app.request(
      `http://127.0.0.1:3300/api/runtime/${newVersionId}/index.html`,
    );
    expect(anonPreview.status).toBe(403);

    const creatorPreview = await app.request(
      `http://127.0.0.1:3300/api/runtime/${newVersionId}/index.html`,
      { headers: { Cookie: creatorCookie, Host: "127.0.0.1:3300" } },
    );
    expect(creatorPreview.status).toBe(200);
    expect(await creatorPreview.text()).toContain("Smoke OK");

    const creatorJsPreview = await app.request(
      `http://127.0.0.1:3300/api/runtime/${newVersionId}/app.js`,
      { headers: { Cookie: creatorCookie, Host: "127.0.0.1:3300" } },
    );
    expect(creatorJsPreview.status).toBe(200);
    expect(await creatorJsPreview.text()).toContain("sandbox-zip-ok");
  });
});
