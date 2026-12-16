import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import AdmZip from "adm-zip";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { storage } from "../api/lib/storage";
import { ensureDevAccounts } from "../api/services/local-auth";
import { publishPackage } from "../api/services/package-service";
import { bootstrapDatabase } from "./bootstrap";
import {
  contentItems,
  creatorProfiles,
  devlogs,
  fileAssets,
  gameVersions,
  games,
  ipProjects,
  series,
  users,
} from "./schema";

const here = path.dirname(fileURLToPath(import.meta.url));
const contentRoot = path.join(here, "seed-content");

const REMOVED_GPL_SLUGS = ["open-hextris", "open-clumsy-bird"] as const;

const creatorSeeds = [
  { unionId: "seed:creator:yaya", name: "芽芽实验室", handle: "yaya-lab", focus: "职场脑洞 / 系列互动", bio: "把每个想逃离工位的瞬间，做成三分钟的芽芽宇宙。" },
  { unionId: "seed:creator:xiaoman", name: "小满不慌", handle: "xiaoman", focus: "治愈经营 / 日常观察", bio: "记录天台、植物和不用赶时间的生活。" },
  { unionId: "seed:creator:aye", name: "阿夜在城市", handle: "aye-city", focus: "叙事互动 / 城市情绪", bio: "用文字和选择收集城市夜晚的小故事。" },
  { unionId: "seed:curator:opensource", name: "Arkhe Coplay 开源精选", handle: "opensource-curated", focus: "开源游戏发行 / 适配维护", bio: "只收录许可清晰、来源可查的 MIT 开源游戏。保留原作作者、固定 commit、许可证与对应源码，不将策展发行冒充原创开发。" },
  { unionId: "seed:creator:arkhe-tools", name: "Arkhe 日常工具间", handle: "arkhe-daily-tools", focus: "轻量应用 / 日常任务", bio: "把呼吸、整理和配色做成打开就能完成的小任务。所有计算在本地进行，不伪装云端智能。" },
];

async function purgeRemovedGplSeeds() {
  const db = getDb();
  const staleGames = await db
    .select({ id: games.id, slug: games.slug })
    .from(games)
    .where(inArray(games.slug, [...REMOVED_GPL_SLUGS]));
  if (!staleGames.length) return;
  const staleIds = staleGames.map((g) => g.id);
  await db.delete(devlogs).where(inArray(devlogs.gameId, staleIds));
  await db.delete(gameVersions).where(inArray(gameVersions.gameId, staleIds));
  await db.delete(games).where(inArray(games.id, staleIds));
  console.log(`Purged removed GPL seed records: ${staleGames.map((g) => g.slug).join(", ")}`);
}

async function ensureCreators() {
  const db = getDb();
  const result: number[] = [];
  for (const item of creatorSeeds) {
    const now = new Date();
    await db
      .insert(users)
      .values({ unionId: item.unionId, name: item.name, updatedAt: now })
      .onConflictDoUpdate({
        target: users.unionId,
        set: { name: item.name, updatedAt: now },
      });
    const [user] = await db.select().from(users).where(eq(users.unionId, item.unionId)).limit(1);
    await db
      .insert(creatorProfiles)
      .values({
        userId: user.id,
        handle: item.handle,
        displayName: item.name,
        bio: item.bio,
        focus: item.focus,
        verified: true,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: creatorProfiles.userId,
        set: {
          displayName: item.name,
          bio: item.bio,
          focus: item.focus,
          verified: true,
          updatedAt: now,
        },
      });
    result.push(user.id);
  }
  return result;
}

async function uploadCover(file: string, ownerId: number) {
  const db = getDb();
  const bytes = await readFile(path.join(contentRoot, "covers", file));
  const saved = await storage.uploadFile({
    fileContent: bytes,
    fileName: `platform/covers/${file}`,
    contentType: "image/png",
  });
  await db
    .insert(fileAssets)
    .values({
      ownerId,
      key: saved.key,
      name: saved.fileName,
      size: saved.size,
      contentType: saved.contentType,
      purpose: "cover",
    })
    .onConflictDoNothing({ target: fileAssets.key });
  return saved.key;
}

async function ensureSeries(input: {
  slug: string;
  title: string;
  characterName: string;
  logline: string;
  description: string;
  creatorId: number;
  cover: string;
  ipIncubation?: boolean;
}) {
  const db = getDb();
  const [existing] = await db.select().from(series).where(eq(series.slug, input.slug)).limit(1);
  if (existing) {
    await db
      .update(series)
      .set({
        title: input.title,
        characterName: input.characterName,
        logline: input.logline,
        description: input.description,
        creatorId: input.creatorId,
        updatedAt: new Date(),
      })
      .where(eq(series.id, existing.id));
    return existing.id;
  }
  const { cover, ipIncubation = true, ...values } = input;
  const coverKey = await uploadCover(cover, input.creatorId);
  const [{ id }] = await db
    .insert(series)
    .values({ ...values, coverKey })
    .returning({ id: series.id });
  if (ipIncubation) {
    await db
      .insert(ipProjects)
      .values({ seriesId: id, ownerId: input.creatorId, stage: "observed", potentialScore: 0 })
      .onConflictDoNothing({ target: ipProjects.seriesId });
  }
  return id;
}

function zipGameDirectory(directory: string) {
  const zip = new AdmZip();
  zip.addLocalFolder(path.join(contentRoot, "open-games", directory));
  return zip.toBuffer();
}

type GameSeedBase = {
  slug: string;
  title: string;
  tagline: string;
  seriesSlug: string;
  creatorIndex: number;
  episodeNo: number;
  description: string;
  genre: string;
  tags: string;
  engine: string;
  durationMinutes: number;
  cover: string;
  featured: boolean;
  orientation?: "any" | "portrait" | "landscape";
  controls?: string;
  contentKind?: "game" | "application";
  devlog?: string;
};
type OriginalGameSeed = GameSeedBase & {
  file: string;
  packageDir?: never;
  sourceType?: never;
  sourceUrl?: never;
  sourceLicense?: never;
  sourceAuthor?: never;
  sourceCommit?: never;
};
type OpenSourceGameSeed = GameSeedBase & {
  packageDir: string;
  file?: never;
  sourceType: "open_source";
  sourceUrl: string;
  sourceLicense: "MIT";
  sourceAuthor: string;
  sourceCommit: string;
};
type GameSeed = OriginalGameSeed | OpenSourceGameSeed;

export const gameSeeds: GameSeed[] = [
  {
    slug: "weekly-escape",
    title: "周报逃离计划",
    tagline: "周五 17:59，躲开所有‘简单改改’。",
    seriesSlug: "yaya-office",
    creatorIndex: 0,
    episodeNo: 1,
    description:
      "芽芽宇宙的第一场准点下班行动。玩家用键盘、鼠标或触屏移动芽芽，在 30 秒内躲开从天而降的周报、复盘与会议。每一次躲过都会计入成绩，结束后可以立即复玩。",
    genre: "反应",
    tags: "职场,芽芽,触屏,30秒挑战",
    engine: "Canvas / HTML5",
    durationMinutes: 2,
    file: "weekly-escape.html",
    cover: "weekly-escape.png",
    featured: true,
  },
  {
    slug: "client-sorter",
    title: "甲方意见分拣所",
    tagline: "把正常推进和今天就要分开，精神内耗少一半。",
    seriesSlug: "yaya-office",
    creatorIndex: 0,
    episodeNo: 2,
    description:
      "芽芽宇宙的第二集。八张似曾相识的甲方意见单等待分拣，玩家需要判断它们是正常推进，还是应该归入‘今天就要’。没有标准职场答案，只有芽芽的生存答案。",
    genre: "脑洞",
    tags: "职场,选择,芽芽,轻喜剧",
    engine: "DOM / JavaScript",
    durationMinutes: 3,
    file: "client-sorter.html",
    cover: "client-sorter.png",
    featured: true,
  },
  {
    slug: "rooftop-garden",
    title: "天台种菜日记",
    tagline: "用六天，照顾一盆不需要赶 KPI 的番茄。",
    seriesSlug: "xiaoman-rooftop",
    creatorIndex: 1,
    episodeNo: 1,
    description:
      "小满把一盆番茄苗搬上了天台。每天只能选择浇水、补光或唱一首歌，水分与光照会随时间消耗。六天之后，番茄会给出自己的答案。",
    genre: "经营",
    tags: "治愈,种植,小满,日常",
    engine: "CSS / JavaScript",
    durationMinutes: 5,
    file: "rooftop-garden.html",
    cover: "rooftop-garden.png",
    featured: false,
  },
  {
    slug: "night-store",
    title: "情绪便利店",
    tagline: "这里没有想开点，只有认真听完一句话。",
    seriesSlug: "city-night",
    creatorIndex: 2,
    episodeNo: 1,
    description:
      "23:47，阿夜的便利店开始接待五位夜间客人。每一次回应都会改变今晚的理解值。游戏不替玩家总结人生，只提供一段可以被认真听完的对话。",
    genre: "剧情",
    tags: "叙事,选择,城市,情绪",
    engine: "DOM / JavaScript",
    durationMinutes: 6,
    file: "night-store.html",
    cover: "night-store.png",
    featured: true,
  },
  {
    slug: "open-2048",
    title: "2048",
    tagline: "移动、合并、再算一步。经典数字益智原作完整开局。",
    seriesSlug: "github-open-games",
    creatorIndex: 3,
    episodeNo: 1,
    description:
      "Gabriele Cirulli 的经典开源数字合并游戏。使用方向键或触屏滑动，让相同数字相撞合并，向 2048 前进。Arkhe Coplay保留原始规则、界面与美术，仅补充沙箱存储兼容和真实胜负事件接入。",
    genre: "解谜",
    tags: "GitHub,开源,数字,益智,MIT",
    engine: "DOM / JavaScript",
    durationMinutes: 8,
    packageDir: "2048",
    cover: "open-2048.png",
    featured: true,
    orientation: "any",
    controls: "方向键 / 触屏滑动",
    sourceType: "open_source",
    sourceUrl: "https://github.com/gabrielecirulli/2048",
    sourceLicense: "MIT",
    sourceAuthor: "Gabriele Cirulli",
    sourceCommit: "478b6ec346e3787f589e4af751378d06ded4cbbc",
  },
  {
    slug: "open-tower-game",
    title: "Tower Game",
    tagline: "看准摆动的一瞬落下方块，把塔堆得再高一层。",
    seriesSlug: "github-open-games",
    creatorIndex: 3,
    episodeNo: 2,
    description:
      "BMQB, Inc. 与 iamkun 发布的开源堆塔游戏。点击让摆动中的方块落下，对齐可获完美奖励，三次落空即结束。平台保留原始物理、计分、音效与移动端布局，并接入真实失败和重开事件。",
    genre: "反应",
    tags: "GitHub,开源,堆塔,反应,MIT",
    engine: "Canvas / CoolJS",
    durationMinutes: 4,
    packageDir: "tower-game",
    cover: "open-tower-game.png",
    featured: false,
    orientation: "portrait",
    controls: "鼠标点击 / 触屏",
    sourceType: "open_source",
    sourceUrl: "https://github.com/iamkun/tower_game",
    sourceLicense: "MIT",
    sourceAuthor: "BMQB, Inc. / iamkun 与 Tower Game 贡献者",
    sourceCommit: "c6fa84afe179b661fa71cf7cc8788d0c47ca2875",
  },
  {
    slug: "breathing-space",
    title: "呼吸留白",
    tagline: "用 36 秒，完成三轮有节奏的呼吸。",
    seriesSlug: "daily-tools",
    creatorIndex: 4,
    episodeNo: 1,
    description:
      "跟随 4 秒吸气、2 秒屏息、6 秒呼气的视觉节奏完成三轮练习。支持暂停、继续、重置和减少动态效果；切到后台会自动暂停，只有真实完成三轮才记录任务完成。",
    genre: "治愈",
    tags: "呼吸,放松,计时,无障碍",
    engine: "DOM / JavaScript",
    durationMinutes: 1,
    file: "breathing-space.html",
    cover: "breathing-space.png",
    featured: true,
    contentKind: "application",
    controls: "点击 / 触屏",
    devlog:
      "呼吸留白不播放预设完成动画来代替练习。界面使用真实单调时钟推进 4—2—6 秒节奏，页面隐藏时暂停；三轮全部结束后才向平台发送完成事件。",
  },
  {
    slug: "small-steps",
    title: "小事清单",
    tagline: "把一件模糊的事，拆成现在能做的几步。",
    seriesSlug: "daily-tools",
    creatorIndex: 4,
    episodeNo: 2,
    description:
      "输入一个真实目标，选择可支配时间，由本地规则生成可编辑的下一步行动。可以增删、修改和逐项勾选，全部确认后完成本次整理；内容仅保留在当前页面。",
    genre: "效率",
    tags: "清单,目标,本地规则,任务",
    engine: "DOM / JavaScript",
    durationMinutes: 3,
    file: "small-steps.html",
    cover: "small-steps.png",
    featured: true,
    contentKind: "application",
    controls: "键盘输入 / 点击 / 触屏",
    devlog:
      "小事清单明确使用本地关键词与时间规则，不宣称调用人工智能。每一步都能编辑、删除和勾选，空步骤不能计入完成；刷新后清空，不用浏览器存储伪装云端保存。",
  },
  {
    slug: "palette-lab",
    title: "配色显微镜",
    tagline: "看清三组对比度，做出一张能直接使用的配色卡。",
    seriesSlug: "daily-tools",
    creatorIndex: 4,
    episodeNo: 3,
    description:
      "调整文字、背景和强调色，实时计算三组 WCAG 对比度。支持 HEX 输入、交换、随机配色，并生成可复制 CSS 与真实 SVG 配色卡；只有生成作品后才记录任务完成。",
    genre: "设计",
    tags: "配色,WCAG,SVG,CSS,无障碍",
    engine: "DOM / SVG / JavaScript",
    durationMinutes: 5,
    file: "palette-lab.html",
    cover: "palette-lab.png",
    featured: true,
    contentKind: "application",
    controls: "颜色选择器 / 键盘输入 / 触屏",
    devlog:
      "配色显微镜按 sRGB 相对亮度公式计算 WCAG 对比度，普通文字 AA 阈值采用 4.5:1。生成结果是当前颜色的真实 SVG 与 CSS，不依赖截图占位或外部生成服务。",
  },
];

export async function seed() {
  bootstrapDatabase();
  const db = getDb();
  console.log("Seeding ARKHE COPLAY clean local baseline...");
  await purgeRemovedGplSeeds();
  const devAccounts = await ensureDevAccounts();
  console.log(
    `Ensured ${devAccounts.length} preset dev accounts: ${devAccounts.map((u) => u.email).join(", ")}`,
  );

  const creatorIds = await ensureCreators();
  const seriesInputs = [
    { slug: "yaya-office", title: "芽芽的职场生存宇宙", characterName: "芽芽", logline: "把每个想逃离工位的瞬间，做成三分钟的连续互动。", description: "固定主角芽芽在职场里的连续生存记录。每一集都围绕一个高度共鸣的小场景，用短互动而不是长说教建立角色人格。", creatorId: creatorIds[0], cover: "weekly-escape.png" },
    { slug: "xiaoman-rooftop", title: "小满的天台", characterName: "小满", logline: "在天台种点东西，也给生活留一点不赶时间的地方。", description: "小满和天台植物的日常系列。强调低压力操作、缓慢反馈和可连续更新的季节主题。", creatorId: creatorIds[1], cover: "rooftop-garden.png" },
    { slug: "city-night", title: "城市夜行记录", characterName: "阿夜", logline: "用文字和选择，收集城市夜晚没被说完的话。", description: "阿夜在不同城市空间值夜班，遇到不同的人和故事。每一集都是一个关于倾听、选择和理解的小场景。", creatorId: creatorIds[2], cover: "night-store.png" },
    { slug: "github-open-games", title: "GitHub 开源游戏馆", characterName: "开源精选", logline: "两款 MIT 许可开源原作，经典玩法；来源可查，打开就玩。", description: "由 Arkhe Coplay 开源精选负责发行策展与沙箱适配，原作作者和 MIT 许可证在各作品页单独展示。运行包保留固定上游 commit、对应源码和修改说明；本系列不进入平台原创 IP 签约或权属孵化流程。", creatorId: creatorIds[3], cover: "open-source-series.png", ipIncubation: false },
    { slug: "daily-tools", title: "日常小事工具间", characterName: "日常工具", logline: "呼吸、整理、配色，每次打开都完成一件小事。", description: "Arkhe 日常工具间制作的轻量应用系列。强调无需注册即可理解的真实任务、本地计算、可验证结果和明确的数据边界，不用静态宣传页冒充应用。", creatorId: creatorIds[4], cover: "small-steps.png", ipIncubation: false },
  ];
  const seriesIds = new Map<string, number>();
  for (const input of seriesInputs) seriesIds.set(input.slug, await ensureSeries(input));

  for (const item of gameSeeds) {
    const [existing] = await db.select().from(games).where(eq(games.slug, item.slug)).limit(1);
    const creatorId = creatorIds[item.creatorIndex];
    const contentKind = item.contentKind ?? "game";
    const metadata = {
      creatorId,
      seriesId: seriesIds.get(item.seriesSlug),
      title: item.title,
      tagline: item.tagline,
      description: item.description,
      genre: item.genre,
      tags: item.tags,
      engine: item.engine,
      episodeNo: item.episodeNo,
      durationMinutes: item.durationMinutes,
      orientation: item.orientation ?? "any",
      controls: item.controls ?? "触屏 / 鼠标 / 键盘",
      featured: item.featured,
      contentKind,
      sourceType: item.sourceType ?? "original",
      sourceUrl: item.sourceUrl ?? null,
      sourceLicense: item.sourceLicense ?? null,
      sourceAuthor: item.sourceAuthor ?? null,
      sourceCommit: item.sourceCommit ?? null,
      updatedAt: new Date(),
    } as const;
    let id = existing?.id;
    if (existing?.currentVersionId) {
      await db.update(games).set(metadata).where(eq(games.id, existing.id));
      console.log(`updated metadata only; kept playable version: ${item.title}`);
    } else {
      if (!id) {
        const coverKey = await uploadCover(item.cover, creatorId);
        const [{ id: createdId }] = await db
          .insert(games)
          .values({
            ...metadata,
            slug: item.slug,
            coverKey,
            status: "published",
            rightsDeclared: true,
            publishedAt: new Date(),
          })
          .returning({ id: games.id });
        id = createdId;
      } else {
        await db.update(games).set(metadata).where(eq(games.id, id));
        console.log(`resume package publication: ${item.title}`);
      }
      const bytes =
        item.sourceType === "open_source"
          ? zipGameDirectory(item.packageDir)
          : await readFile(
              path.join(contentRoot, contentKind === "application" ? "apps" : "games", item.file),
            );
      const fileName = item.sourceType === "open_source" ? `${item.slug}.zip` : item.file;
      const changelog = item.sourceCommit
        ? `开源发行适配；上游 commit ${item.sourceCommit}`
        : "首个公开发行版本";
      await publishPackage({
        bytes,
        fileName,
        ownerId: creatorId,
        gameId: id,
        version: item.sourceCommit ? "1.0.0-arkhe.1" : "1.0.0",
        changelog,
      });
      console.log(`published: ${item.title}`);
    }
    const logContent =
      item.devlog ??
      (item.sourceUrl
        ? `本作品为开源发行适配，不是 Arkhe Coplay 原创。原作者：${item.sourceAuthor}；许可证：${item.sourceLicense}；上游：${item.sourceUrl}；固定 commit：${item.sourceCommit}。运行包保留 LICENSE.txt、ATTRIBUTION.txt、对应源码和 ADAPTATION.txt。平台仅进行沙箱兼容、无关第三方请求清理及真实状态事件接入，原作规则、美术与音频保持完整。`
        : `这一集围绕“${item.tagline}”展开。我们先确定主角在这一场景里的情绪，再把情绪压缩成一个无需教程就能理解的动作。移动端与桌面端共享同一套操作逻辑，完赛后可以直接复玩。`);
    const logTitle = item.sourceUrl
      ? `《${item.title}》开源来源与适配记录`
      : contentKind === "application"
        ? `《${item.title}》任务与实现记录`
        : `《${item.title}》创作手记`;
    const [existingLog] = await db
      .select({
        id: devlogs.id,
        title: devlogs.title,
        content: devlogs.content,
        status: devlogs.status,
      })
      .from(devlogs)
      .where(eq(devlogs.gameId, id))
      .limit(1);
    if (
      existingLog &&
      (existingLog.title !== logTitle ||
        existingLog.content !== logContent ||
        existingLog.status !== "published")
    ) {
      await db
        .update(devlogs)
        .set({ title: logTitle, content: logContent, status: "published", updatedAt: new Date() })
        .where(eq(devlogs.id, existingLog.id));
    } else if (!existingLog) {
      await db
        .insert(devlogs)
        .values({ gameId: id, title: logTitle, content: logContent, status: "published" });
    }
  }

  const [weekly] = await db.select().from(games).where(eq(games.slug, "weekly-escape")).limit(1);
  const [night] = await db.select().from(games).where(eq(games.slug, "night-store")).limit(1);
  const contentSeeds = [
    {
      creatorId: creatorIds[0],
      gameId: weekly?.id,
      seriesId: seriesIds.get("yaya-office"),
      title: "周五 17:59 的芽芽，像不像今天的你",
      format: "video" as const,
      channel: "douyin" as const,
      status: "script" as const,
      script:
        "前 2 秒：手机时间跳到 17:59。中段：连续三份工作砸下，芽芽极限躲过。结尾：真实玩家成绩截图 + 评论区邀请晒出自己的下班时间。",
    },
    {
      creatorId: creatorIds[2],
      gameId: night?.id,
      seriesId: seriesIds.get("city-night"),
      title: "凌晨便利店，最不该说的三句话",
      format: "video" as const,
      channel: "bilibili" as const,
      status: "editing" as const,
      script:
        "用三位客人的对话做三幕结构，保留选择前的停顿，不提前透露理解值。结尾引导观众写下自己的第四种回答。",
    },
  ];
  for (const item of contentSeeds) {
    const [existing] = await db
      .select()
      .from(contentItems)
      .where(and(eq(contentItems.creatorId, item.creatorId), eq(contentItems.title, item.title)))
      .limit(1);
    if (!existing) await db.insert(contentItems).values(item);
  }
  const openSourceCount = gameSeeds.filter(
    (item) => "sourceType" in item && item.sourceType === "open_source",
  ).length;
  const applicationCount = gameSeeds.filter((item) => item.contentKind === "application").length;
  console.log(
    `Seed complete: ${creatorSeeds.length} creators / curators, ${seriesInputs.length} series, ${gameSeeds.length} playable projects (${gameSeeds.length - applicationCount} games: ${gameSeeds.length - applicationCount - openSourceCount} original + ${openSourceCount} MIT open-source; ${applicationCount} applications).`,
  );
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  seed()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
