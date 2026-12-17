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
  auditLogs,
  brandBriefs,
  brandContestEntries,
  brandContests,
  complaints,
  contentItems,
  coplayLedgerEntries,
  creatorOrders,
  creatorProfiles,
  crowdfundCampaigns,
  crowdfundMilestones,
  devlogs,
  fileAssets,
  gameEvents,
  gamePricing,
  gameVersions,
  games,
  interactionMessages,
  interactionThreads,
  inviteRelations,
  ipProjects,
  iterationTickets,
  partnerApplications,
  partnerRoles,
  playSessions,
  playtestReports,
  pointAccounts,
  pointLedger,
  projectMilestones,
  promoterAttributions,
  revenueShareRules,
  series,
  settlementEntries,
  users,
} from "./schema";
import {
  buildGameSplitRecipients,
  buildRefCode,
  calculateMultiPartySplit,
  FREE_TRIAL_SECONDS,
  PLATFORM_FEE_BPS,
  PLATFORM_RECIPIENT_NAME,
  PLAYTEST_BOUNTY_POINTS,
  REF_ATTRIBUTION_WINDOW_DAYS,
} from "../contracts/coplay";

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
    if (input.ipIncubation !== false) {
      await db
        .update(ipProjects)
        .set({ ownerId: input.creatorId, updatedAt: new Date() })
        .where(eq(ipProjects.seriesId, existing.id));
    }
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
  ownedByDevCreator?: boolean;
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
    ownedByDevCreator: true,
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
    ownedByDevCreator: true,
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

  const devCreatorAccount = devAccounts.find((u) => u.email === "creator@arkhe.local");
  const devAdminAccount = devAccounts.find((u) => u.email === "admin@arkhe.local");
  const creatorIds = await ensureCreators();
  const devCreatorId = devCreatorAccount?.id ?? creatorIds[0];
  const devAdminId = devAdminAccount?.id ?? creatorIds[0];

  const seriesInputs = [
    { slug: "yaya-office", title: "芽芽的职场生存宇宙", characterName: "芽芽", logline: "把每个想逃离工位的瞬间，做成三分钟的连续互动。", description: "固定主角芽芽在职场里的连续生存记录。每一集都围绕一个高度共鸣的小场景，用短互动而不是长说教建立角色人格。", creatorId: devCreatorId, cover: "weekly-escape.png" },
    { slug: "xiaoman-rooftop", title: "小满的天台", characterName: "小满", logline: "在天台种点东西，也给生活留一点不赶时间的地方。", description: "小满和天台植物的日常系列。强调低压力操作、缓慢反馈和可连续更新的季节主题。", creatorId: creatorIds[1], cover: "rooftop-garden.png" },
    { slug: "city-night", title: "城市夜行记录", characterName: "阿夜", logline: "用文字和选择，收集城市夜晚没被说完的话。", description: "阿夜在不同城市空间值夜班，遇到不同的人和故事。每一集都是一个关于倾听、选择和理解的小场景。", creatorId: creatorIds[2], cover: "night-store.png" },
    { slug: "github-open-games", title: "GitHub 开源游戏馆", characterName: "开源精选", logline: "两款 MIT 许可开源原作，经典玩法；来源可查，打开就玩。", description: "由 Arkhe Coplay 开源精选负责发行策展与沙箱适配，原作作者和 MIT 许可证在各作品页单独展示。运行包保留固定上游 commit、对应源码和修改说明；本系列不进入平台原创 IP 签约或权属孵化流程。", creatorId: creatorIds[3], cover: "open-source-series.png", ipIncubation: false },
    { slug: "daily-tools", title: "日常小事工具间", characterName: "日常工具", logline: "呼吸、整理、配色，每次打开都完成一件小事。", description: "Arkhe 日常工具间制作的轻量应用系列。强调无需注册即可理解的真实任务、本地计算、可验证结果和明确的数据边界，不用静态宣传页冒充应用。", creatorId: creatorIds[4], cover: "small-steps.png", ipIncubation: false },
  ];
  const seriesIds = new Map<string, number>();
  for (const input of seriesInputs) seriesIds.set(input.slug, await ensureSeries(input));

  for (const item of gameSeeds) {
    const [existing] = await db.select().from(games).where(eq(games.slug, item.slug)).limit(1);
    const creatorId = item.ownedByDevCreator ? devCreatorId : creatorIds[item.creatorIndex];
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
  const [palette] = await db.select().from(games).where(eq(games.slug, "palette-lab")).limit(1);

  const contentSeeds = [
    {
      creatorId: devCreatorId,
      gameId: weekly?.id,
      seriesId: seriesIds.get("yaya-office"),
      title: "周五 17:59 的芽芽，像不像今天的你",
      format: "video" as const,
      channel: "douyin" as const,
      status: "published" as const,
      script:
        "前 2 秒：手机时间跳到 17:59。中段：连续三份工作砸下，芽芽极限躲过。结尾：真实玩家成绩截图 + 评论区邀请晒出自己的下班时间。",
      views: 18420,
      likes: 1640,
      shares: 312,
    },
    {
      creatorId: devCreatorId,
      gameId: palette?.id,
      seriesId: seriesIds.get("daily-tools"),
      title: "30 秒测出你的 UI 对比度有没有及格",
      format: "video" as const,
      channel: "xiaohongshu" as const,
      status: "editing" as const,
      script:
        "打开配色显微镜，实测深灰背景与琥珀强调色的 WCAG AA 对比度，演示一键导出 SVG 配色卡并贴入设计规范。",
      views: 6420,
      likes: 590,
      shares: 148,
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
      views: 9120,
      likes: 820,
      shares: 175,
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

  await seedPhase1To3CoplayData({
    creatorIds,
    devCreatorId,
    devAdminId,
    seriesIds,
  });

  const openSourceCount = gameSeeds.filter(
    (item) => "sourceType" in item && item.sourceType === "open_source",
  ).length;
  const applicationCount = gameSeeds.filter((item) => item.contentKind === "application").length;
  console.log(
    `Seed complete: ${creatorSeeds.length} creators / curators, ${seriesInputs.length} series, ${gameSeeds.length} playable projects (${gameSeeds.length - applicationCount} games: ${gameSeeds.length - applicationCount - openSourceCount} original + ${openSourceCount} MIT open-source; ${applicationCount} applications).`,
  );
}

async function seedPhase1To3CoplayData(ctx: {
  creatorIds: number[];
  devCreatorId: number;
  devAdminId: number;
  seriesIds: Map<string, number>;
}) {
  const { creatorIds, devCreatorId, devAdminId, seriesIds } = ctx;
  const db = getDb();
  const now = new Date();
  const thirtyDaysLater = new Date(now.getTime() + REF_ATTRIBUTION_WINDOW_DAYS * 86_400_000);

  // Dedicated collaborator account so preset player@arkhe.local stays clean for 30s trial & 60s playtest tests
  await db
    .insert(users)
    .values({
      unionId: "seed:partner:aze",
      name: "独立音效师阿泽",
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: users.unionId,
      set: { name: "独立音效师阿泽", updatedAt: now },
    });
  const [azeUser] = await db
    .select()
    .from(users)
    .where(eq(users.unionId, "seed:partner:aze"))
    .limit(1);
  const azeUserId = azeUser.id;

  const allGames = await db.select().from(games);
  const gameBySlug = new Map(allGames.map((g) => [g.slug, g]));

  // 1. Per-game micro-pay pricing (2 free benchmark titles + 7 micro-priced titles 200~600 cents)
  const pricingMap: Record<string, number> = {
    "open-2048": 0,
    "breathing-space": 0,
    "weekly-escape": 300,
    "client-sorter": 300,
    "rooftop-garden": 400,
    "night-store": 500,
    "open-tower-game": 200,
    "small-steps": 300,
    "palette-lab": 600,
  };

  for (const [slug, priceCents] of Object.entries(pricingMap)) {
    const game = gameBySlug.get(slug);
    if (!game) continue;
    await db
      .insert(gamePricing)
      .values({
        gameId: game.id,
        freeTrialSeconds: FREE_TRIAL_SECONDS,
        singleUnlockPriceCents: priceCents,
        passIncluded: true,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: gamePricing.gameId,
        set: {
          freeTrialSeconds: FREE_TRIAL_SECONDS,
          singleUnlockPriceCents: priceCents,
          passIncluded: true,
          updatedAt: now,
        },
      });
  }

  // 2. Active milestone crowdfunding pools (at least 3)
  const campaignSeeds = [
    {
      slug: "weekly-escape-season2",
      gameSlug: "weekly-escape",
      title: "《周报逃离计划》第二季：全员摸鱼关卡编辑器",
      summary:
        "众筹解锁 12 张新职场地图、自定义甲方 Boss 弹幕编辑器与移动端震动连击手感包，所有支持者自动解锁完整版。",
      goalCents: 100000,
      raisedCents: 52000,
      backerCount: 24,
      status: "active" as const,
      tiers: [
        { key: "supporter", title: "摸鱼应援档", amountCents: 1900, perk: "立即解锁完整版 + 鸣谢墙署名" },
        { key: "co_designer", title: "联合关卡官", amountCents: 4900, perk: "提交 1 条专属职场梗进入关卡池 + 完整版" },
        { key: "producer", title: "荣誉出品人", amountCents: 12900, perk: "定制隐藏彩蛋角色 + 联名致谢证书" },
      ],
      milestones: [
        { title: "30% 解锁：新增「周五 17:55 紧急评审」双倍速地图", unlockPercent: 30, status: "unlocked" as const, deliveryNote: null },
        { title: "60% 解锁：开源轻量关卡 JSON 编辑器与社区导入", unlockPercent: 60, status: "locked" as const, deliveryNote: null },
        { title: "100% 解锁：全平台 8-bit 合成器原声带与排行榜赛季", unlockPercent: 100, status: "locked" as const, deliveryNote: null },
      ],
    },
    {
      slug: "night-store-audio-edition",
      gameSlug: "night-store",
      title: "《情绪便利店》深夜雨声多结局有声扩充包",
      summary:
        "为阿夜的深夜便利店新增 8 位夜间访客、动态环境雨声混音台与可收藏情绪票根系统。",
      goalCents: 150000,
      raisedCents: 96000,
      backerCount: 38,
      status: "active" as const,
      tiers: [
        { key: "supporter", title: "夜班常客档", amountCents: 1900, perk: "完整版畅玩 + 电子深夜小票纪念卡" },
        { key: "co_designer", title: "故事共写官", amountCents: 5900, perk: "共创一位夜间客人的匿名台词 + 完整版" },
        { key: "producer", title: "便利店联合店长", amountCents: 14900, perk: "原声带无损包 + IP 联名周边优先购" },
      ],
      milestones: [
        {
          title: "30% 解锁：3 条全新午夜对话分支",
          unlockPercent: 30,
          status: "delivered" as const,
          deliveryNote: "已上线 3 位全新午夜访客完整脚本与分支理解值结算，所有支持者可直接体验。",
        },
        { title: "60% 解锁：WebAudio 实时雨声与冰箱嗡鸣混音器", unlockPercent: 60, status: "unlocked" as const, deliveryNote: null },
        { title: "100% 解锁：完整 12 章城市夜行联动剧情", unlockPercent: 100, status: "locked" as const, deliveryNote: null },
      ],
    },
    {
      slug: "rooftop-garden-seasons",
      gameSlug: "rooftop-garden",
      title: "《天台种菜日记》四季温室与跨季植物图鉴",
      summary:
        "从一盆番茄扩展到春夏秋冬四季天台，加入天气湿度系统、手绘植物图鉴与邻里互赠种子玩法。",
      goalCents: 80000,
      raisedCents: 31000,
      backerCount: 15,
      status: "active" as const,
      tiers: [
        { key: "supporter", title: "天台浇水官", amountCents: 1500, perk: "完整版解锁 + 四季番茄贴纸包" },
        { key: "co_designer", title: "植物命名官", amountCents: 3900, perk: "为一种稀有天台植物命名 + 完整版" },
        { key: "producer", title: "温室合伙人", amountCents: 9900, perk: "实体种子盲盒联名资格 + 致谢名单" },
      ],
      milestones: [
        { title: "30% 解锁：秋季薄荷与迷迭香新植株", unlockPercent: 30, status: "unlocked" as const, deliveryNote: null },
        { title: "65% 解锁：离线晴雨天台日历与图鉴卡片导出", unlockPercent: 65, status: "locked" as const, deliveryNote: null },
        { title: "100% 解锁：冬季玻璃暖房与年度收成明信片", unlockPercent: 100, status: "locked" as const, deliveryNote: null },
      ],
    },
  ];

  for (const item of campaignSeeds) {
    const game = gameBySlug.get(item.gameSlug);
    if (!game) continue;
    const [existing] = await db
      .select()
      .from(crowdfundCampaigns)
      .where(eq(crowdfundCampaigns.slug, item.slug))
      .limit(1);
    if (existing) {
      if (existing.creatorId !== game.creatorId) {
        await db
          .update(crowdfundCampaigns)
          .set({ creatorId: game.creatorId, updatedAt: now })
          .where(eq(crowdfundCampaigns.id, existing.id));
      }
      continue;
    }

    const [{ id: campaignId }] = await db
      .insert(crowdfundCampaigns)
      .values({
        slug: item.slug,
        gameId: game.id,
        creatorId: game.creatorId,
        title: item.title,
        summary: item.summary,
        goalCents: item.goalCents,
        raisedCents: item.raisedCents,
        backerCount: item.backerCount,
        status: item.status,
        tiersJson: item.tiers,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: crowdfundCampaigns.id });

    for (let idx = 0; idx < item.milestones.length; idx++) {
      const ms = item.milestones[idx];
      await db.insert(crowdfundMilestones).values({
        campaignId,
        title: ms.title,
        unlockPercent: ms.unlockPercent,
        status: ms.status,
        sortOrder: idx,
        deliveryNote: ms.deliveryNote,
        deliveredAt: ms.status === "delivered" ? now : null,
        createdAt: now,
      });
    }
  }

  // 3. Partner recruitment roles (contracted + open samples, total >= 5)
  const partnerRoleSeeds = [
    {
      seedKey: "seed-role-weekly-audio",
      gameSlug: "weekly-escape",
      roleTitle: "WebAudio 动效与打击感音效搭子",
      skills: "WebAudio API / 8-bit 合成器 / 触控震动反馈",
      shareBps: 1500,
      commitment: "每周 4 小时协作迭代音效与连击节奏",
      status: "contracted" as const,
      partnerUserId: azeUserId,
      application: {
        applicantId: azeUserId,
        pitch: "已为 6 款轻量 HTML5 游戏设计零外链 WebAudio 合成音效包，擅长 30 秒高密度解压反馈。",
        portfolioUrl: "https://arkhe.example.com/aze-audio",
        status: "accepted" as const,
      },
    },
    {
      seedKey: "seed-role-weekly-pixel",
      gameSlug: "weekly-escape",
      roleTitle: "像素美术与弹幕粒子动效搭子",
      skills: "Aseprite / Canvas2D 粒子 / 职场角色表情包",
      shareBps: 1000,
      commitment: "每周 6 小时共创芽芽角色皮肤与关卡视觉",
      status: "open" as const,
      partnerUserId: null,
      application: {
        applicantId: creatorIds[1],
        pitch: "擅长高对比温暖纸感像素插画，能帮芽芽补齐 12 套摸鱼表情与周报爆炸特效。",
        portfolioUrl: "https://arkhe.example.com/xiaoman-art",
        status: "pending" as const,
      },
    },
    {
      seedKey: "seed-role-night-narrative",
      gameSlug: "night-store",
      roleTitle: "分镜脚本与城市夜声配乐搭子",
      skills: "互动叙事分支 / 环境白噪音 / 节奏编排",
      shareBps: 1500,
      commitment: "每两周交付 1 位新深夜访客完整对话分支",
      status: "open" as const,
      partnerUserId: null,
      application: null,
    },
    {
      seedKey: "seed-role-rooftop-level",
      gameSlug: "rooftop-garden",
      roleTitle: "四季温室数值平衡与图鉴动效搭子",
      skills: "数值曲线 / CSS SVG 植物生长动画 / 轻量状态机",
      shareBps: 1200,
      commitment: "每周 5 小时优化水分光照曲线与图鉴卡片",
      status: "open" as const,
      partnerUserId: null,
      application: null,
    },
    {
      seedKey: "seed-role-client-ui",
      gameSlug: "client-sorter",
      roleTitle: "交互动效与幽默文案共创搭子",
      skills: "DOM 拖拽手感 / 职场段子脚本 / 移动端适配",
      shareBps: 1200,
      commitment: "每月新增 20 张真实职场意见分拣卡",
      status: "contracted" as const,
      partnerUserId: creatorIds[2],
      application: {
        applicantId: creatorIds[2],
        pitch: "长期收集产品/设计/运营一线对话样本，擅长把高共鸣情绪压缩成 10 字以内卡牌文案。",
        portfolioUrl: "https://arkhe.example.com/aye-copy",
        status: "accepted" as const,
      },
    },
  ];

  for (const item of partnerRoleSeeds) {
    const game = gameBySlug.get(item.gameSlug);
    if (!game) continue;

    let [role] = await db
      .select()
      .from(partnerRoles)
      .where(eq(partnerRoles.seedKey, item.seedKey))
      .limit(1);

    if (!role) {
      const [inserted] = await db
        .insert(partnerRoles)
        .values({
          seedKey: item.seedKey,
          gameId: game.id,
          creatorId: game.creatorId,
          roleTitle: item.roleTitle,
          skills: item.skills,
          shareBps: item.shareBps,
          commitment: item.commitment,
          status: item.status,
          partnerUserId: item.partnerUserId,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      role = inserted;
    } else if (role.creatorId !== game.creatorId) {
      await db
        .update(partnerRoles)
        .set({ creatorId: game.creatorId, updatedAt: now })
        .where(eq(partnerRoles.id, role.id));
    }

    if (item.application && role) {
      await db
        .insert(partnerApplications)
        .values({
          roleId: role.id,
          applicantId: item.application.applicantId,
          pitch: item.application.pitch,
          portfolioUrl: item.application.portfolioUrl,
          status: item.application.status,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [partnerApplications.roleId, partnerApplications.applicantId],
        });
    }
  }

  // 4. Deterministic play_sessions & game_events (for realistic IP heat leaderboard, analytics & seeded reports)
  const sessionSeeds = [
    { id: "seed_ps_weekly_1", slug: "weekly-escape", userId: azeUserId, source: "coplay_clip_ref", durationSeconds: 95, effective: true, completed: true },
    { id: "seed_ps_weekly_2", slug: "weekly-escape", userId: creatorIds[1], source: "ref_share", durationSeconds: 74, effective: true, completed: true },
    { id: "seed_ps_weekly_3", slug: "weekly-escape", userId: creatorIds[2], source: "direct", durationSeconds: 48, effective: true, completed: false },
    { id: "seed_ps_night_1", slug: "night-store", userId: azeUserId, source: "ref_share", durationSeconds: 142, effective: true, completed: true },
    { id: "seed_ps_night_2", slug: "night-store", userId: creatorIds[0], source: "direct", durationSeconds: 88, effective: true, completed: true },
    { id: "seed_ps_client_1", slug: "client-sorter", userId: azeUserId, source: "direct", durationSeconds: 68, effective: true, completed: true },
    { id: "seed_ps_client_2", slug: "client-sorter", userId: creatorIds[2], source: "direct", durationSeconds: 52, effective: true, completed: false },
    { id: "seed_ps_rooftop_1", slug: "rooftop-garden", userId: azeUserId, source: "direct", durationSeconds: 112, effective: true, completed: true },
    { id: "seed_ps_2048_1", slug: "open-2048", userId: creatorIds[0], source: "direct", durationSeconds: 130, effective: true, completed: false },
    { id: "seed_ps_2048_2", slug: "open-2048", userId: creatorIds[1], source: "direct", durationSeconds: 65, effective: true, completed: false },
    { id: "seed_ps_tower_1", slug: "open-tower-game", userId: creatorIds[2], source: "direct", durationSeconds: 45, effective: true, completed: false },
    { id: "seed_ps_breath_1", slug: "breathing-space", userId: creatorIds[1], source: "direct", durationSeconds: 42, effective: true, completed: true },
    { id: "seed_ps_steps_1", slug: "small-steps", userId: creatorIds[0], source: "direct", durationSeconds: 70, effective: true, completed: true },
    { id: "seed_ps_palette_1", slug: "palette-lab", userId: creatorIds[2], source: "ref_share", durationSeconds: 84, effective: true, completed: true },
    { id: "seed_ps_palette_2", slug: "palette-lab", userId: azeUserId, source: "coplay_clip_ref", durationSeconds: 64, effective: true, completed: true },
  ];

  for (const s of sessionSeeds) {
    const game = gameBySlug.get(s.slug);
    if (!game) continue;
    await db
      .insert(playSessions)
      .values({
        id: s.id,
        gameId: game.id,
        userId: s.userId,
        source: s.source,
        durationSeconds: s.durationSeconds,
        effective: s.effective,
        completed: s.completed,
        startedAt: now,
        lastActiveAt: now,
      })
      .onConflictDoNothing({ target: playSessions.id });

    // 幂等补齐分析事件（让 /studio/analytics 漏斗、分享与渠道趋势饱满）
    const eventTypes: Array<"impression" | "start" | "effective" | "complete" | "share"> = [
      "impression",
      "start",
    ];
    if (s.effective) eventTypes.push("effective");
    if (s.completed) eventTypes.push("complete");
    if (s.source.includes("ref")) eventTypes.push("share");

    for (const evType of eventTypes) {
      const [existingEv] = await db
        .select({ id: gameEvents.id })
        .from(gameEvents)
        .where(and(eq(gameEvents.sessionId, s.id), eq(gameEvents.type, evType)))
        .limit(1);
      if (existingEv) continue;
      await db.insert(gameEvents).values({
        gameId: game.id,
        sessionId: s.id,
        userId: s.userId,
        type: evType,
        source: s.source,
        durationSeconds: evType === "impression" ? 0 : s.durationSeconds,
        createdAt: now,
      });
    }
  }

  // 5. Pre-seeded verified playtest reports
  const reportSeeds = [
    {
      gameSlug: "weekly-escape",
      testerId: azeUserId,
      sessionId: "seed_ps_weekly_1",
      playedSeconds: 95,
      funScore: 5,
      clarityScore: 5,
      difficultyScore: 4,
      stabilityScore: 5,
      verdict:
        "前 30 秒进入状态极快，躲避周报弹幕的幽默感很强；建议在 20 秒冲刺阶段加一组升调合成器提示音，进一步放大准点下班的爽感。",
      annotations: [
        { x: 0.18, y: 0.72, w: 0.34, h: 0.18, label: "移动端底部触控区建议适当抬高 12px" },
      ],
    },
    {
      gameSlug: "palette-lab",
      testerId: creatorIds[2],
      sessionId: "seed_ps_palette_1",
      playedSeconds: 84,
      funScore: 5,
      clarityScore: 5,
      difficultyScore: 5,
      stabilityScore: 5,
      verdict:
        "实时 WCAG AA 对比度反馈非常精准，导出的 SVG 色卡可以直接放进团队规范；建议默认突出显示 4.5:1 合规徽章与一键复制 CSS 按钮。",
      annotations: [
        { x: 0.55, y: 0.2, w: 0.36, h: 0.22, label: "对比度合规徽章清晰易读" },
      ],
    },
    {
      gameSlug: "night-store",
      testerId: azeUserId,
      sessionId: "seed_ps_night_1",
      playedSeconds: 142,
      funScore: 5,
      clarityScore: 4,
      difficultyScore: 4,
      stabilityScore: 5,
      verdict:
        "五位夜班客人的对话克制而有温度，没有任何说教感；若在对话停顿期叠加微弱雨声与便利店门铃音效，沉浸感会直接翻倍。",
      annotations: [
        { x: 0.12, y: 0.25, w: 0.76, h: 0.22, label: "夜间对话气泡留白舒适，首屏可读性高" },
      ],
    },
    {
      gameSlug: "rooftop-garden",
      testerId: azeUserId,
      sessionId: "seed_ps_rooftop_1",
      playedSeconds: 112,
      funScore: 4,
      clarityScore: 5,
      difficultyScore: 5,
      stabilityScore: 5,
      verdict:
        "六天番茄周期节奏松弛，数值反馈直白易懂；建议在每次浇水后给叶片增加轻晃动效，强化治愈反馈。",
      annotations: [],
    },
  ];

  const reportIdBySession = new Map<string, { id: number; gameId: number; testerId: number }>();
  for (const rep of reportSeeds) {
    const game = gameBySlug.get(rep.gameSlug);
    if (!game) continue;
    const [existing] = await db
      .select({ id: playtestReports.id })
      .from(playtestReports)
      .where(
        and(
          eq(playtestReports.gameId, game.id),
          eq(playtestReports.testerId, rep.testerId),
          eq(playtestReports.sessionId, rep.sessionId),
        ),
      )
      .limit(1);

    if (existing) {
      reportIdBySession.set(rep.sessionId, { id: existing.id, gameId: game.id, testerId: rep.testerId });
      continue;
    }

    const [{ id: createdId }] = await db
      .insert(playtestReports)
      .values({
        gameId: game.id,
        testerId: rep.testerId,
        sessionId: rep.sessionId,
        playedSeconds: rep.playedSeconds,
        funScore: rep.funScore,
        clarityScore: rep.clarityScore,
        difficultyScore: rep.difficultyScore,
        stabilityScore: rep.stabilityScore,
        verdict: rep.verdict,
        annotationsJson: rep.annotations,
        screenshotDataUrl: null,
        rewardPoints: PLAYTEST_BOUNTY_POINTS,
        createdAt: now,
      })
      .returning({ id: playtestReports.id });
    reportIdBySession.set(rep.sessionId, { id: createdId, gameId: game.id, testerId: rep.testerId });
  }

  // 5b. Iteration Tickets (1 open + 1 resolved bound to existing currentVersionId, idempotent by reportId)
  const weeklyReport = reportIdBySession.get("seed_ps_weekly_1");
  const paletteReport = reportIdBySession.get("seed_ps_palette_1");
  const paletteGame = gameBySlug.get("palette-lab");

  if (weeklyReport) {
    await db
      .insert(iterationTickets)
      .values({
        gameId: weeklyReport.gameId,
        reportId: weeklyReport.id,
        reporterId: weeklyReport.testerId,
        title: "20 秒冲刺阶段新增升调合成器提示音与触控区上移 12px",
        detail:
          "根据认证试玩官实测评单，将移动端底部触控区上移 12px 避免手势冲突，并在最后 10 秒加入 WebAudio 升调冲刺提示音。",
        status: "open",
        targetVersion: "1.1.0",
        resolvedVersionId: null,
        resolutionNote: null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: iterationTickets.reportId });
  }

  if (paletteReport && paletteGame?.currentVersionId) {
    await db
      .insert(iterationTickets)
      .values({
        gameId: paletteReport.gameId,
        reportId: paletteReport.id,
        reporterId: paletteReport.testerId,
        title: "强化 WCAG AA 4.5:1 实时对比度徽章与 SVG 色卡一键导出",
        detail: "在对比度面板高亮展示 AA 4.5:1 达标标识，并提供零外链 SVG 色卡与 CSS 变量一键复制。",
        status: "resolved",
        targetVersion: "1.0.0",
        resolvedVersionId: paletteGame.currentVersionId,
        resolutionNote:
          "已在 1.0.0 正式版完成 sRGB 相对亮度实时对比度提示与真实 SVG/CSS 导出，试玩官回归验证通过。",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: iterationTickets.reportId });
  }

  // 6. Two cross-brand IP co-creation contests
  const contestSeeds = [
    {
      slug: "arkhe-coffee-rush-2026",
      title: "「晨间 3 分钟」精品咖啡跨界互动挑战赛",
      sponsorBrand: "山雾精品咖啡",
      theme: "以“上班前 3 分钟清醒时刻”为主题，用轻量互动或短玩法融入品牌色彩与咖啡风味叙事。",
      prizePoolCents: 5000000,
      revenueShareBps: 1500,
      deadlineAt: new Date(now.getTime() + 30 * 86_400_000),
      status: "open" as const,
      initialEntries: [
        { gameSlug: "client-sorter", pitch: "将甲方需求分拣改编为早高峰点单分拣，联动冰美式清醒 Buff。" },
        { gameSlug: "open-tower-game", pitch: "手冲滤杯叠叠乐联动皮肤，每完美堆叠 5 层触发烘焙香气特效。" },
      ],
    },
    {
      slug: "arkhe-night-lamp-ip-2026",
      title: "「城市夜光」治愈系独立 IP 联名共创赛",
      sponsorBrand: "拾光智能家居",
      theme: "面向治愈叙事与日常微应用创作者，联合打造可落地实体夜灯与联名礼盒的原创角色 IP。",
      prizePoolCents: 8000000,
      revenueShareBps: 2000,
      deadlineAt: new Date(now.getTime() + 45 * 86_400_000),
      status: "open" as const,
      initialEntries: [
        { gameSlug: "night-store", pitch: "阿夜的深夜便利店灯箱联动实体暖光夜灯，扫码即进入深夜剧情彩蛋。" },
        { gameSlug: "rooftop-garden", pitch: "小满天台植物生长灯联动体验，游戏内补光与实体灯色温同频。" },
      ],
    },
  ];

  for (const item of contestSeeds) {
    let [contest] = await db
      .select()
      .from(brandContests)
      .where(eq(brandContests.slug, item.slug))
      .limit(1);

    if (!contest) {
      const [inserted] = await db
        .insert(brandContests)
        .values({
          slug: item.slug,
          title: item.title,
          sponsorBrand: item.sponsorBrand,
          theme: item.theme,
          prizePoolCents: item.prizePoolCents,
          revenueShareBps: item.revenueShareBps,
          deadlineAt: item.deadlineAt,
          status: item.status,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      contest = inserted;
    }

    for (const entry of item.initialEntries) {
      const game = gameBySlug.get(entry.gameSlug);
      if (!game || !contest) continue;
      await db
        .insert(brandContestEntries)
        .values({
          contestId: contest.id,
          gameId: game.id,
          entrantId: game.creatorId,
          pitch: entry.pitch,
          createdAt: now,
        })
        .onConflictDoNothing({
          target: [brandContestEntries.contestId, brandContestEntries.gameId],
        });
    }
  }

  // 7. Promoter attributions & invite relations (keep player@arkhe.local completely clean)
  const weeklyGame = gameBySlug.get("weekly-escape");
  const nightGame = gameBySlug.get("night-store");
  const devCreatorRefCode = buildRefCode(devCreatorId, "arkhe");
  const xiaomanRefCode = buildRefCode(creatorIds[1], "arkhe");

  const attributionSeeds = [
    ...(nightGame
      ? [
          {
            refCode: devCreatorRefCode,
            promoterId: devCreatorId,
            gameId: nightGame.id,
            userId: azeUserId,
            channel: "coplay_clip",
          },
        ]
      : []),
    ...(weeklyGame
      ? [
          {
            refCode: xiaomanRefCode,
            promoterId: creatorIds[1],
            gameId: weeklyGame.id,
            userId: creatorIds[2],
            channel: "douyin_share",
          },
        ]
      : []),
    ...(paletteGame
      ? [
          {
            refCode: xiaomanRefCode,
            promoterId: creatorIds[1],
            gameId: paletteGame.id,
            userId: azeUserId,
            channel: "xiaohongshu",
          },
        ]
      : []),
  ];

  for (const attr of attributionSeeds) {
    await db
      .insert(promoterAttributions)
      .values({
        refCode: attr.refCode,
        promoterId: attr.promoterId,
        gameId: attr.gameId,
        visitorSessionId: null,
        userId: attr.userId,
        channel: attr.channel,
        expiresAt: thirtyDaysLater,
        createdAt: now,
      })
      .onConflictDoNothing({
        target: [promoterAttributions.userId, promoterAttributions.gameId],
      });
  }

  const inviteSeeds = [
    {
      inviterId: devCreatorId,
      inviteeId: creatorIds[1],
      refCode: devCreatorRefCode,
      firstGameId: weeklyGame?.id ?? null,
    },
    {
      inviterId: devCreatorId,
      inviteeId: creatorIds[2],
      refCode: devCreatorRefCode,
      firstGameId: paletteGame?.id ?? null,
    },
  ];
  for (const inv of inviteSeeds) {
    await db
      .insert(inviteRelations)
      .values({
        inviterId: inv.inviterId,
        inviteeId: inv.inviteeId,
        refCode: inv.refCode,
        firstGameId: inv.firstGameId,
        debutGameId: null,
        debutRewardPoints: 0,
        createdAt: now,
      })
      .onConflictDoNothing({ target: inviteRelations.inviteeId });
  }

  // 8. Initial transparent multi-party ledger entries including 4-role promoter split (idempotent by orderNo)
  const ledgerSeeds: Array<{
    orderNo: string;
    sourceType: "single_game" | "monthly_pass" | "crowdfund_pledge" | "contest_sponsor";
    gameId: number | null;
    amountCents: number;
    provider: string;
    settlementStatus: "pending" | "reconciled" | "paid";
    recipients: ReturnType<typeof buildGameSplitRecipients>;
  }> = [];

  if (weeklyGame) {
    const weeklyRecipients = buildGameSplitRecipients({
      creatorId: weeklyGame.creatorId,
      creatorName: "本地独立创作者",
      contractedPartners: [
        { userId: azeUserId, displayName: "独立音效师阿泽", shareBps: 1500 },
      ],
    });
    const weeklyFourWayRecipients = buildGameSplitRecipients({
      creatorId: weeklyGame.creatorId,
      creatorName: "本地独立创作者",
      contractedPartners: [
        { userId: azeUserId, displayName: "独立音效师阿泽", shareBps: 1500 },
      ],
      promoter: { userId: creatorIds[1], displayName: "小满不慌" },
    });
    ledgerSeeds.push(
      {
        orderNo: "SEED_CP_WEEKLY_001",
        sourceType: "single_game",
        gameId: weeklyGame.id,
        amountCents: 300,
        provider: "wechat_split",
        settlementStatus: "paid",
        recipients: weeklyRecipients,
      },
      {
        orderNo: "SEED_CF_WEEKLY_001",
        sourceType: "crowdfund_pledge",
        gameId: weeklyGame.id,
        amountCents: 4900,
        provider: "alipay_royalty",
        settlementStatus: "reconciled",
        recipients: weeklyRecipients,
      },
      {
        orderNo: "SEED_CP_PROMO_002",
        sourceType: "single_game",
        gameId: weeklyGame.id,
        amountCents: 300,
        provider: "wechat_split",
        settlementStatus: "pending",
        recipients: weeklyFourWayRecipients,
      },
    );
  }

  if (nightGame) {
    const nightRecipients = buildGameSplitRecipients({
      creatorId: nightGame.creatorId,
      creatorName: "阿夜在城市",
      contractedPartners: [],
    });
    const nightPromotedRecipients = buildGameSplitRecipients({
      creatorId: nightGame.creatorId,
      creatorName: "阿夜在城市",
      contractedPartners: [],
      promoter: { userId: devCreatorId, displayName: "本地独立创作者" },
    });
    ledgerSeeds.push(
      {
        orderNo: "SEED_CP_NIGHT_001",
        sourceType: "single_game",
        gameId: nightGame.id,
        amountCents: 500,
        provider: "stripe_connect",
        settlementStatus: "pending",
        recipients: nightRecipients,
      },
      {
        orderNo: "SEED_CP_PROMO_001",
        sourceType: "single_game",
        gameId: nightGame.id,
        amountCents: 500,
        provider: "alipay_royalty",
        settlementStatus: "reconciled",
        recipients: nightPromotedRecipients,
      },
    );
  }

  ledgerSeeds.push({
    orderNo: "SEED_CS_BRAND_001",
    sourceType: "contest_sponsor",
    gameId: nightGame?.id ?? null,
    amountCents: 50000,
    provider: "alipay_royalty",
    settlementStatus: "reconciled",
    recipients: [
      {
        recipientRole: "creator",
        recipientId: nightGame?.creatorId ?? creatorIds[2],
        recipientName: "阿夜在城市",
        bps: 10000 - PLATFORM_FEE_BPS,
      },
      {
        recipientRole: "platform",
        recipientId: null,
        recipientName: PLATFORM_RECIPIENT_NAME,
        bps: PLATFORM_FEE_BPS,
      },
    ],
  });

  for (const seedTx of ledgerSeeds) {
    const [existing] = await db
      .select({ id: coplayLedgerEntries.id })
      .from(coplayLedgerEntries)
      .where(eq(coplayLedgerEntries.orderNo, seedTx.orderNo))
      .limit(1);
    if (existing) continue;

    const postings = calculateMultiPartySplit(seedTx.amountCents, seedTx.recipients);
    for (const posting of postings) {
      await db.insert(coplayLedgerEntries).values({
        orderNo: seedTx.orderNo,
        sourceType: seedTx.sourceType,
        gameId: seedTx.gameId,
        recipientRole: posting.recipientRole,
        recipientId: posting.recipientId,
        recipientName: posting.recipientName,
        bps: posting.bps,
        amountCents: posting.amountCents,
        provider: seedTx.provider,
        settlementStatus: seedTx.settlementStatus,
        settledAt: seedTx.settlementStatus === "pending" ? null : now,
        createdAt: now,
      });
    }
  }

  // 9. Studio & Ops richness: IP projects, brand briefs + milestones, creator economy orders/settlements,
  //    player interaction threads, complaints, audit logs & initial creator points (all 100% idempotent)
  const yayaSeriesId = seriesIds.get("yaya-office");
  const nightSeriesId = seriesIds.get("city-night");

  if (yayaSeriesId) {
    await db
      .update(ipProjects)
      .set({
        ownerId: devCreatorId,
        stage: "review",
        potentialScore: 86,
        rightsNotes: "原创角色「芽芽」首集完赛率与转发表现稳定，已完成权属声明核验，推进周边联名评估。",
        updatedAt: now,
      })
      .where(eq(ipProjects.seriesId, yayaSeriesId));
  }
  if (nightSeriesId) {
    await db
      .update(ipProjects)
      .set({
        stage: "signing",
        potentialScore: 92,
        rightsNotes: "「阿夜」系列互动叙事口碑突出，已进入实体夜灯联名授权条款审阅。",
        updatedAt: now,
      })
      .where(eq(ipProjects.seriesId, nightSeriesId));
  }

  const brandBriefSeeds = [
    {
      brandName: "山雾精品咖啡",
      contactName: "林致远",
      contactInfo: "brand-coop@shanwu-coffee.example",
      title: "「周五 17:59 清醒补给」芽芽职场联名关卡定制",
      brief:
        "希望在《周报逃离计划》中打造限期品牌联名补给道具与晨间 3 分钟挑战赛彩蛋，结合线下门店联名杯套扫码直达试玩。",
      targetAudience: "一二线城市 22–35 岁互联网与创意职场人群",
      budgetRange: "¥50,000 – ¥80,000",
      status: "in_production" as const,
      matchedSeriesId: yayaSeriesId ?? null,
      ownerId: devAdminId,
      deliveryNotes: "已完成品牌视觉规范对齐与首版互动道具原型，正在进行移动端帧率联调。",
      milestones: [
        { title: "品牌道具视觉与文案脚本确认", detail: "确认冰美式加速 Buff 动效与 5 条联名台词", status: "done" as const },
        { title: "沙箱联名关卡可玩包联调", detail: "完成桌面与移动端触控测试，输出 9:16 切片素材", status: "in_progress" as const },
        { title: "线上挑战赛发布与数据复盘", detail: "汇总 7 日有效体验率与门店扫码转化报告", status: "pending" as const },
      ],
    },
    {
      brandName: "拾光智能家居",
      contactName: "周晴",
      contactInfo: "ip@shiguang-home.example",
      title: "「深夜便利店」暖光联名夜灯角色授权合作",
      brief: "围绕阿夜的便利店灯箱意象开发限量联名夜灯，包装附带专属二维码解锁限定深夜剧情。",
      targetAudience: "偏好治愈系桌面好物与独立游戏的年轻用户",
      budgetRange: "¥80,000 – ¥120,000",
      status: "matched" as const,
      matchedSeriesId: nightSeriesId ?? null,
      ownerId: devAdminId,
      deliveryNotes: "已匹配「城市夜行记录」系列，进入角色立绘与包装打样排期。",
      milestones: [
        { title: "角色 IP 授权范围与包装草图确认", detail: "确认夜灯外壳浮雕与限定小票印制规范", status: "in_progress" as const },
        { title: "限定深夜彩蛋对话包上线", detail: "在《情绪便利店》补充联名扫码专属对话支线", status: "pending" as const },
      ],
    },
  ];

  for (const briefSeed of brandBriefSeeds) {
    let [briefRow] = await db
      .select()
      .from(brandBriefs)
      .where(and(eq(brandBriefs.brandName, briefSeed.brandName), eq(brandBriefs.title, briefSeed.title)))
      .limit(1);

    if (!briefRow) {
      const [inserted] = await db
        .insert(brandBriefs)
        .values({
          brandName: briefSeed.brandName,
          contactName: briefSeed.contactName,
          contactInfo: briefSeed.contactInfo,
          title: briefSeed.title,
          brief: briefSeed.brief,
          targetAudience: briefSeed.targetAudience,
          budgetRange: briefSeed.budgetRange,
          desiredLaunchAt: thirtyDaysLater,
          status: briefSeed.status,
          matchedSeriesId: briefSeed.matchedSeriesId,
          ownerId: briefSeed.ownerId,
          deliveryNotes: briefSeed.deliveryNotes,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      briefRow = inserted;
    }

    for (let idx = 0; idx < briefSeed.milestones.length; idx++) {
      const ms = briefSeed.milestones[idx];
      const [existingMs] = await db
        .select({ id: projectMilestones.id })
        .from(projectMilestones)
        .where(and(eq(projectMilestones.briefId, briefRow.id), eq(projectMilestones.title, ms.title)))
        .limit(1);
      if (existingMs) continue;
      await db.insert(projectMilestones).values({
        briefId: briefRow.id,
        title: ms.title,
        detail: ms.detail,
        dueDate: new Date(now.getTime() + (idx + 1) * 7 * 86_400_000),
        status: ms.status,
        sortOrder: idx,
        completedAt: ms.status === "done" ? now : null,
        createdAt: now,
      });
    }
  }

  // Revenue share rule + creator orders + settlement for creator@arkhe.local
  const [existingRule] = await db
    .select()
    .from(revenueShareRules)
    .where(and(eq(revenueShareRules.creatorId, devCreatorId), eq(revenueShareRules.active, true)))
    .limit(1);
  let activeRuleId = existingRule?.id ?? null;
  if (!existingRule) {
    const [{ id: ruleId }] = await db
      .insert(revenueShareRules)
      .values({
        creatorId: devCreatorId,
        developerBps: 8000,
        platformBps: 2000,
        active: true,
        note: "创作者标准 80/20 共创分成协议（本地演示基线）",
        createdBy: devAdminId,
        createdAt: now,
      })
      .returning({ id: revenueShareRules.id });
    activeRuleId = ruleId;
  }

  if (weeklyGame) {
    await db
      .insert(creatorOrders)
      .values({
        orderNo: "SEED_ORD_CREATOR_001",
        creatorId: devCreatorId,
        buyerId: azeUserId,
        gameId: weeklyGame.id,
        title: "《周报逃离计划》企业年会限定皮肤与关卡定制",
        requirement: "需要为团队年会定制 3 张专属部门彩蛋障碍与定制结尾成绩海报，保留原版 30 秒节奏。",
        budgetAmount: 2400,
        agreedAmount: 2400,
        status: "completed",
        source: "detail",
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: creatorOrders.orderNo });

    const [order1] = await db
      .select()
      .from(creatorOrders)
      .where(eq(creatorOrders.orderNo, "SEED_ORD_CREATOR_001"))
      .limit(1);
    if (order1) {
      await db
        .insert(settlementEntries)
        .values({
          settlementNo: "SEED_ST_CREATOR_001",
          orderId: order1.id,
          creatorId: devCreatorId,
          ruleId: activeRuleId,
          period: now.toISOString().slice(0, 7),
          grossReceipt: 2400,
          refundAmount: 0,
          netReceipt: 2400,
          developerBps: 8000,
          developerAmount: 1920,
          platformAmount: 480,
          status: "confirmed",
          externalReceiptRef: "EXT-RCPT-2026-001",
          note: "外部对公回款已核验，按 80/20 协议登记创作者待结算账单。",
          confirmedBy: devAdminId,
          confirmedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: settlementEntries.settlementNo });
    }
  }

  if (paletteGame) {
    await db
      .insert(creatorOrders)
      .values({
        orderNo: "SEED_ORD_CREATOR_002",
        creatorId: devCreatorId,
        buyerId: creatorIds[1],
        gameId: paletteGame.id,
        title: "《配色显微镜》品牌规范导出模板定制",
        requirement: "希望新增暗色与浅色双主题对照导出，并支持自动标注主按钮 hover 对比度。",
        budgetAmount: 1600,
        agreedAmount: 1600,
        status: "in_delivery",
        source: "studio_showcase",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: creatorOrders.orderNo });
  }

  // Player interaction threads for creator@arkhe.local (/studio/interactions)
  const interactionSeeds = [
    ...(weeklyGame
      ? [
          {
            gameId: weeklyGame.id,
            playerId: azeUserId,
            title: "移动端第 25 秒弹幕提速后手势区建议微调",
            status: "open" as const,
            messages: [
              {
                senderId: azeUserId,
                body: "在手机竖屏玩到 25 秒以后节奏特别上头，但拇指偶尔会滑到最底边触发系统手势，建议把可拖拽热区往上抬一点。",
              },
            ],
          },
        ]
      : []),
    ...(paletteGame
      ? [
          {
            gameId: paletteGame.id,
            playerId: creatorIds[1],
            title: "能否支持直接粘贴带透明度的 HEX 色值？",
            status: "answered" as const,
            messages: [
              {
                senderId: creatorIds[1],
                body: "平时从 Figma 拷贝出来的颜色经常带 6 位或 8 位 HEX，很喜欢现在的 WCAG 实时计算，希望后续支持自动忽略 alpha 位。",
              },
              {
                senderId: devCreatorId,
                body: "收到建议！下一版会自动剥离 8 位 HEX 的透明度尾缀并保留纯色计算对比度，感谢实测反馈。",
              },
            ],
          },
        ]
      : []),
  ];

  for (const threadSeed of interactionSeeds) {
    const [existingThread] = await db
      .select({ id: interactionThreads.id })
      .from(interactionThreads)
      .where(
        and(
          eq(interactionThreads.creatorId, devCreatorId),
          eq(interactionThreads.title, threadSeed.title),
        ),
      )
      .limit(1);
    if (existingThread) continue;

    const lastMsg = threadSeed.messages[threadSeed.messages.length - 1];
    const [{ id: threadId }] = await db
      .insert(interactionThreads)
      .values({
        creatorId: devCreatorId,
        playerId: threadSeed.playerId,
        gameId: threadSeed.gameId,
        title: threadSeed.title,
        status: threadSeed.status,
        lastMessageAt: now,
        lastMessageBy: lastMsg.senderId,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: interactionThreads.id });

    for (const msg of threadSeed.messages) {
      await db.insert(interactionMessages).values({
        threadId,
        senderId: msg.senderId,
        body: msg.body,
        createdAt: now,
      });
    }
  }

  // Complaint sample for /ops「投诉处理」Tab (idempotent)
  const towerGame = gameBySlug.get("open-tower-game");
  if (towerGame) {
    const reason = "移动端窄屏计分板字号偏小建议适配";
    const [existingComplaint] = await db
      .select({ id: complaints.id })
      .from(complaints)
      .where(
        and(
          eq(complaints.gameId, towerGame.id),
          eq(complaints.reporterId, azeUserId),
          eq(complaints.reason, reason),
        ),
      )
      .limit(1);
    if (!existingComplaint) {
      await db.insert(complaints).values({
        gameId: towerGame.id,
        reporterId: azeUserId,
        reason,
        detail: "在 375px 宽度移动端试玩时，右上角连击数字与顶部导航轻微贴边，建议策展适配层微调安全边距。",
        status: "open",
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  // Audit logs for /ops「审计日志」Tab (idempotent)
  const auditSeeds = [
    {
      actorId: devAdminId,
      action: "game.published",
      entityType: "game",
      entityId: String(weeklyGame?.id ?? 1),
      detail: "核验《周报逃离计划》HTML5 沙箱包无外链泄露与权属声明齐全，批准公开发行。",
    },
    {
      actorId: devAdminId,
      action: "brand.in_production",
      entityType: "brand_brief",
      entityId: "shanwu-coffee-yaya",
      detail: "完成山雾精品咖啡联名项目与「芽芽的职场生存宇宙」匹配，进入制作排期。",
    },
    {
      actorId: devAdminId,
      action: "coplay.ledger.reconciled",
      entityType: "coplay_ledger",
      entityId: "SEED_CF_WEEKLY_001",
      detail: "完成《周报逃离计划》众筹分账流水 10000-bps 对账校验（主创 65% / 搭子 15% / 平台 20%）。",
    },
  ];
  for (const logSeed of auditSeeds) {
    const [existingLog] = await db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.actorId, logSeed.actorId),
          eq(auditLogs.action, logSeed.action),
          eq(auditLogs.entityType, logSeed.entityType),
          eq(auditLogs.entityId, logSeed.entityId),
        ),
      )
      .limit(1);
    if (!existingLog) {
      await db.insert(auditLogs).values({ ...logSeed, createdAt: now });
    }
  }

  // Initial point balance for dev creator (240 pts, idempotent, so point redemption demo works out of the box)
  const seedPointAmount = 240;
  await db
    .insert(pointAccounts)
    .values({ userId: devCreatorId, balance: 0, lifetimeEarned: 0, updatedAt: now })
    .onConflictDoNothing({ target: pointAccounts.userId });
  const [existingSeedPoint] = await db
    .select({ id: pointLedger.id })
    .from(pointLedger)
    .where(
      and(
        eq(pointLedger.userId, devCreatorId),
        eq(pointLedger.sourceKey, "seed_creator_bonus"),
        eq(pointLedger.sourceId, "v1"),
      ),
    )
    .limit(1);
  if (!existingSeedPoint) {
    const [acct] = await db
      .select()
      .from(pointAccounts)
      .where(eq(pointAccounts.userId, devCreatorId))
      .limit(1);
    if (acct) {
      const balanceAfter = acct.balance + seedPointAmount;
      await db.insert(pointLedger).values({
        userId: devCreatorId,
        sourceKey: "seed_creator_bonus",
        sourceId: "v1",
        delta: seedPointAmount,
        balanceAfter,
        note: "创作者冷启动非现金成长积分（可体验试玩加时与 Coplay Pass 日卡兑换）",
        createdAt: now,
      });
      await db
        .update(pointAccounts)
        .set({
          balance: balanceAfter,
          lifetimeEarned: acct.lifetimeEarned + seedPointAmount,
          updatedAt: now,
        })
        .where(eq(pointAccounts.userId, devCreatorId));
    }
  }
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
