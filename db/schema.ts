import {
  bigint,
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export const creatorProfiles = mysqlTable("creator_profiles", {
  id: serial("id").primaryKey(),
  userId: bigint("user_id", { mode: "number", unsigned: true }).notNull().unique(),
  handle: varchar("handle", { length: 40 }).notNull().unique(),
  displayName: varchar("display_name", { length: 80 }).notNull(),
  bio: text("bio"),
  focus: varchar("focus", { length: 120 }),
  verified: boolean("verified").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const series = mysqlTable("series", {
  id: serial("id").primaryKey(),
  creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  title: varchar("title", { length: 100 }).notNull(),
  characterName: varchar("character_name", { length: 80 }),
  logline: varchar("logline", { length: 240 }).notNull(),
  description: text("description"),
  coverKey: varchar("cover_key", { length: 512 }),
  status: mysqlEnum("status", ["active", "archived"]).default("active").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const games = mysqlTable(
  "games",
  {
    id: serial("id").primaryKey(),
    creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
    seriesId: bigint("series_id", { mode: "number", unsigned: true }),
    currentVersionId: bigint("current_version_id", { mode: "number", unsigned: true }),
    contentKind: mysqlEnum("content_kind", ["game", "application"]).default("game").notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    title: varchar("title", { length: 120 }).notNull(),
    tagline: varchar("tagline", { length: 180 }).notNull(),
    description: text("description").notNull(),
    genre: varchar("genre", { length: 50 }).notNull(),
    tags: varchar("tags", { length: 240 }).default("").notNull(),
    engine: varchar("engine", { length: 60 }).default("HTML5").notNull(),
    episodeNo: int("episode_no").default(1).notNull(),
    durationMinutes: int("duration_minutes").default(5).notNull(),
    orientation: mysqlEnum("orientation", ["any", "portrait", "landscape"]).default("any").notNull(),
    controls: varchar("controls", { length: 240 }).default("触屏 / 鼠标").notNull(),
    coverKey: varchar("cover_key", { length: 512 }),
    zone: mysqlEnum("zone", ["open", "incubation"]).default("open").notNull(),
    status: mysqlEnum("status", ["draft", "pending", "published", "rejected", "archived"]).default("draft").notNull(),
    featured: boolean("featured").default(false).notNull(),
    moderationNote: text("moderation_note"),
    rightsDeclared: boolean("rights_declared").default(false).notNull(),
    sourceType: mysqlEnum("source_type", ["original", "open_source"]).default("original").notNull(),
    sourceUrl: varchar("source_url", { length: 500 }),
    sourceLicense: varchar("source_license", { length: 80 }),
    sourceAuthor: varchar("source_author", { length: 240 }),
    sourceCommit: varchar("source_commit", { length: 40 }),
    publishedAt: timestamp("published_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => [
    index("games_status_idx").on(table.status),
    index("games_creator_idx").on(table.creatorId),
    index("games_series_idx").on(table.seriesId),
  ],
);

export const gameVersions = mysqlTable("game_versions", {
  id: serial("id").primaryKey(),
  gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
  version: varchar("version", { length: 30 }).notNull(),
  packageKey: varchar("package_key", { length: 512 }).notNull(),
  entryFile: varchar("entry_file", { length: 255 }).notNull(),
  manifest: json("manifest").$type<Record<string, string>>().notNull(),
  sizeBytes: int("size_bytes").notNull(),
  changelog: text("changelog"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const devlogs = mysqlTable("devlogs", {
  id: serial("id").primaryKey(),
  gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
  title: varchar("title", { length: 140 }).notNull(),
  content: text("content").notNull(),
  status: mysqlEnum("status", ["draft", "published"]).default("draft").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const playSessions = mysqlTable(
  "play_sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true }),
    source: varchar("source", { length: 80 }).default("direct").notNull(),
    durationSeconds: int("duration_seconds").default(0).notNull(),
    effective: boolean("effective").default(false).notNull(),
    completed: boolean("completed").default(false).notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    lastActiveAt: timestamp("last_active_at").defaultNow().notNull(),
  },
  (table) => [index("sessions_game_idx").on(table.gameId, table.startedAt)],
);

export const gameEvents = mysqlTable(
  "game_events",
  {
    id: serial("id").primaryKey(),
    gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
    sessionId: varchar("session_id", { length: 64 }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true }),
    type: mysqlEnum("type", ["impression", "start", "effective", "complete", "replay", "share", "end"]).notNull(),
    source: varchar("source", { length: 80 }).default("direct").notNull(),
    durationSeconds: int("duration_seconds").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("events_game_created_idx").on(table.gameId, table.createdAt),
    index("events_session_type_idx").on(table.sessionId, table.type),
  ],
);

export const favorites = mysqlTable(
  "favorites",
  {
    id: serial("id").primaryKey(),
    userId: bigint("user_id", { mode: "number", unsigned: true }).notNull(),
    gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("favorite_user_game_idx").on(table.userId, table.gameId)],
);

export const reviews = mysqlTable(
  "reviews",
  {
    id: serial("id").primaryKey(),
    userId: bigint("user_id", { mode: "number", unsigned: true }).notNull(),
    gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
    rating: int("rating").notNull(),
    comment: text("comment").notNull(),
    status: mysqlEnum("status", ["visible", "hidden"]).default("visible").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("review_user_game_idx").on(table.userId, table.gameId)],
);

export const complaints = mysqlTable("complaints", {
  id: serial("id").primaryKey(),
  gameId: bigint("game_id", { mode: "number", unsigned: true }).notNull(),
  reporterId: bigint("reporter_id", { mode: "number", unsigned: true }).notNull(),
  reason: varchar("reason", { length: 80 }).notNull(),
  detail: text("detail").notNull(),
  status: mysqlEnum("status", ["open", "resolved", "dismissed"]).default("open").notNull(),
  resolution: text("resolution"),
  handledBy: bigint("handled_by", { mode: "number", unsigned: true }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const ipProjects = mysqlTable("ip_projects", {
  id: serial("id").primaryKey(),
  seriesId: bigint("series_id", { mode: "number", unsigned: true }).notNull().unique(),
  ownerId: bigint("owner_id", { mode: "number", unsigned: true }).notNull(),
  stage: mysqlEnum("stage", ["observed", "review", "signing", "artwork", "rights", "ready", "licensed"]).default("observed").notNull(),
  potentialScore: int("potential_score").default(0).notNull(),
  rightsNotes: text("rights_notes"),
  copyrightNo: varchar("copyright_no", { length: 100 }),
  trademarkNo: varchar("trademark_no", { length: 100 }),
  agreementKey: varchar("agreement_key", { length: 512 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const brandBriefs = mysqlTable("brand_briefs", {
  id: serial("id").primaryKey(),
  brandName: varchar("brand_name", { length: 100 }).notNull(),
  contactName: varchar("contact_name", { length: 60 }).notNull(),
  contactInfo: varchar("contact_info", { length: 160 }).notNull(),
  title: varchar("title", { length: 140 }).notNull(),
  brief: text("brief").notNull(),
  targetAudience: varchar("target_audience", { length: 180 }),
  budgetRange: varchar("budget_range", { length: 60 }),
  desiredLaunchAt: timestamp("desired_launch_at"),
  status: mysqlEnum("status", ["submitted", "review", "matched", "in_production", "delivered", "accepted", "closed"]).default("submitted").notNull(),
  matchedSeriesId: bigint("matched_series_id", { mode: "number", unsigned: true }),
  ownerId: bigint("owner_id", { mode: "number", unsigned: true }),
  deliveryNotes: text("delivery_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const projectMilestones = mysqlTable("project_milestones", {
  id: serial("id").primaryKey(),
  briefId: bigint("brief_id", { mode: "number", unsigned: true }).notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  detail: text("detail"),
  dueDate: timestamp("due_date"),
  status: mysqlEnum("status", ["pending", "in_progress", "done"]).default("pending").notNull(),
  sortOrder: int("sort_order").default(0).notNull(),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const contentItems = mysqlTable("content_items", {
  id: serial("id").primaryKey(),
  creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
  gameId: bigint("game_id", { mode: "number", unsigned: true }),
  seriesId: bigint("series_id", { mode: "number", unsigned: true }),
  title: varchar("title", { length: 140 }).notNull(),
  format: mysqlEnum("format", ["script", "video", "post"]).default("video").notNull(),
  channel: mysqlEnum("channel", ["douyin", "bilibili", "xiaohongshu", "other"]).default("douyin").notNull(),
  status: mysqlEnum("status", ["idea", "script", "editing", "review", "published", "analyzed"]).default("idea").notNull(),
  script: text("script"),
  assetKey: varchar("asset_key", { length: 512 }),
  publishUrl: text("publish_url"),
  publishedAt: timestamp("published_at"),
  views: int("views").default(0).notNull(),
  likes: int("likes").default(0).notNull(),
  shares: int("shares").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const revenueShareRules = mysqlTable(
  "revenue_share_rules",
  {
    id: serial("id").primaryKey(),
    creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
    developerBps: int("developer_bps").notNull(),
    platformBps: int("platform_bps").notNull(),
    active: boolean("active").default(true).notNull(),
    note: varchar("note", { length: 500 }),
    createdBy: bigint("created_by", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("share_rule_creator_active_idx").on(table.creatorId, table.active)],
);

export const creatorOrders = mysqlTable(
  "creator_orders",
  {
    id: serial("id").primaryKey(),
    orderNo: varchar("order_no", { length: 40 }).notNull().unique(),
    creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
    buyerId: bigint("buyer_id", { mode: "number", unsigned: true }).notNull(),
    gameId: bigint("game_id", { mode: "number", unsigned: true }),
    title: varchar("title", { length: 140 }).notNull(),
    requirement: text("requirement").notNull(),
    budgetAmount: int("budget_amount").default(0).notNull(),
    agreedAmount: int("agreed_amount"),
    status: mysqlEnum("status", ["inquiry", "confirmed", "in_delivery", "delivered", "completed", "cancelled"]).default("inquiry").notNull(),
    source: varchar("source", { length: 80 }).default("detail").notNull(),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => [
    index("orders_creator_status_idx").on(table.creatorId, table.status, table.updatedAt),
    index("orders_buyer_idx").on(table.buyerId, table.updatedAt),
    index("orders_game_idx").on(table.gameId),
  ],
);

export const settlementEntries = mysqlTable(
  "settlement_entries",
  {
    id: serial("id").primaryKey(),
    settlementNo: varchar("settlement_no", { length: 40 }).notNull().unique(),
    orderId: bigint("order_id", { mode: "number", unsigned: true }).notNull().unique(),
    creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
    ruleId: bigint("rule_id", { mode: "number", unsigned: true }),
    period: varchar("period", { length: 7 }).notNull(),
    grossReceipt: int("gross_receipt").notNull(),
    refundAmount: int("refund_amount").default(0).notNull(),
    netReceipt: int("net_receipt").notNull(),
    developerBps: int("developer_bps").notNull(),
    developerAmount: int("developer_amount").notNull(),
    platformAmount: int("platform_amount").notNull(),
    status: mysqlEnum("status", ["pending", "confirmed", "paid", "void"]).default("pending").notNull(),
    externalReceiptRef: varchar("external_receipt_ref", { length: 160 }).notNull(),
    externalPayoutRef: varchar("external_payout_ref", { length: 160 }),
    note: text("note"),
    confirmedBy: bigint("confirmed_by", { mode: "number", unsigned: true }).notNull(),
    confirmedAt: timestamp("confirmed_at").defaultNow().notNull(),
    paidAt: timestamp("paid_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => [index("settlement_creator_status_idx").on(table.creatorId, table.status), index("settlement_period_idx").on(table.period)],
);

export const pointAccounts = mysqlTable("point_accounts", {
  id: serial("id").primaryKey(),
  userId: bigint("user_id", { mode: "number", unsigned: true }).notNull().unique(),
  balance: int("balance").default(0).notNull(),
  lifetimeEarned: int("lifetime_earned").default(0).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const pointLedger = mysqlTable(
  "point_ledger",
  {
    id: serial("id").primaryKey(),
    userId: bigint("user_id", { mode: "number", unsigned: true }).notNull(),
    sourceKey: varchar("source_key", { length: 80 }).notNull(),
    sourceId: varchar("source_id", { length: 100 }).notNull(),
    delta: int("delta").notNull(),
    balanceAfter: int("balance_after").notNull(),
    note: varchar("note", { length: 240 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("point_user_source_idx").on(table.userId, table.sourceKey, table.sourceId), index("point_user_created_idx").on(table.userId, table.createdAt)],
);

export const interactionThreads = mysqlTable(
  "interaction_threads",
  {
    id: serial("id").primaryKey(),
    creatorId: bigint("creator_id", { mode: "number", unsigned: true }).notNull(),
    playerId: bigint("player_id", { mode: "number", unsigned: true }).notNull(),
    gameId: bigint("game_id", { mode: "number", unsigned: true }),
    title: varchar("title", { length: 140 }).notNull(),
    status: mysqlEnum("status", ["open", "answered", "resolved"]).default("open").notNull(),
    lastMessageAt: timestamp("last_message_at").defaultNow().notNull(),
    lastMessageBy: bigint("last_message_by", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => [
    index("thread_creator_status_idx").on(table.creatorId, table.status, table.lastMessageAt),
    index("thread_player_idx").on(table.playerId, table.lastMessageAt),
    index("thread_game_idx").on(table.gameId),
  ],
);

export const interactionMessages = mysqlTable(
  "interaction_messages",
  {
    id: serial("id").primaryKey(),
    threadId: bigint("thread_id", { mode: "number", unsigned: true }).notNull(),
    senderId: bigint("sender_id", { mode: "number", unsigned: true }).notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("message_thread_created_idx").on(table.threadId, table.createdAt)],
);

export const fileAssets = mysqlTable("file_assets", {
  id: serial("id").primaryKey(),
  ownerId: bigint("owner_id", { mode: "number", unsigned: true }).notNull(),
  key: varchar("key", { length: 512 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  size: int("size").notNull(),
  contentType: varchar("content_type", { length: 120 }).notNull(),
  purpose: mysqlEnum("purpose", ["package", "cover", "content", "agreement"]).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notifications = mysqlTable("notifications", {
  id: serial("id").primaryKey(),
  userId: bigint("user_id", { mode: "number", unsigned: true }).notNull(),
  title: varchar("title", { length: 140 }).notNull(),
  content: text("content").notNull(),
  link: varchar("link", { length: 240 }),
  read: boolean("read").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogs = mysqlTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorId: bigint("actor_id", { mode: "number", unsigned: true }).notNull(),
  action: varchar("action", { length: 80 }).notNull(),
  entityType: varchar("entity_type", { length: 50 }).notNull(),
  entityId: varchar("entity_id", { length: 80 }).notNull(),
  detail: text("detail"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type CreatorProfile = typeof creatorProfiles.$inferSelect;
export type Series = typeof series.$inferSelect;
export type Game = typeof games.$inferSelect;
export type GameVersion = typeof gameVersions.$inferSelect;
export type Devlog = typeof devlogs.$inferSelect;
export type PlaySession = typeof playSessions.$inferSelect;
export type GameEvent = typeof gameEvents.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type Complaint = typeof complaints.$inferSelect;
export type IpProject = typeof ipProjects.$inferSelect;
export type BrandBrief = typeof brandBriefs.$inferSelect;
export type ProjectMilestone = typeof projectMilestones.$inferSelect;
export type ContentItem = typeof contentItems.$inferSelect;
export type RevenueShareRule = typeof revenueShareRules.$inferSelect;
export type CreatorOrder = typeof creatorOrders.$inferSelect;
export type SettlementEntry = typeof settlementEntries.$inferSelect;
export type PointAccount = typeof pointAccounts.$inferSelect;
export type PointLedgerEntry = typeof pointLedger.$inferSelect;
export type InteractionThread = typeof interactionThreads.$inferSelect;
export type InteractionMessage = typeof interactionMessages.$inferSelect;
export type FileAsset = typeof fileAssets.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
