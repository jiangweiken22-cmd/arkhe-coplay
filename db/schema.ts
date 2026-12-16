import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    unionId: text("unionId").notNull().unique(),
    name: text("name"),
    email: text("email"),
    passwordHash: text("password_hash"),
    avatar: text("avatar"),
    role: text("role", { enum: ["user", "admin"] }).default("user").notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
    lastSignInAt: integer("lastSignInAt", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

export const creatorProfiles = sqliteTable("creator_profiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().unique(),
  handle: text("handle").notNull().unique(),
  displayName: text("display_name").notNull(),
  bio: text("bio"),
  focus: text("focus"),
  verified: integer("verified", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const series = sqliteTable("series", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  creatorId: integer("creator_id").notNull(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  characterName: text("character_name"),
  logline: text("logline").notNull(),
  description: text("description"),
  coverKey: text("cover_key"),
  status: text("status", { enum: ["active", "archived"] })
    .default("active")
    .notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const games = sqliteTable(
  "games",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    creatorId: integer("creator_id").notNull(),
    seriesId: integer("series_id"),
    currentVersionId: integer("current_version_id"),
    contentKind: text("content_kind", { enum: ["game", "application"] })
      .default("game")
      .notNull(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    tagline: text("tagline").notNull(),
    description: text("description").notNull(),
    genre: text("genre").notNull(),
    tags: text("tags").default("").notNull(),
    engine: text("engine").default("HTML5").notNull(),
    episodeNo: integer("episode_no").default(1).notNull(),
    durationMinutes: integer("duration_minutes").default(5).notNull(),
    orientation: text("orientation", { enum: ["any", "portrait", "landscape"] })
      .default("any")
      .notNull(),
    controls: text("controls").default("触屏 / 鼠标").notNull(),
    coverKey: text("cover_key"),
    zone: text("zone", { enum: ["open", "incubation"] })
      .default("open")
      .notNull(),
    status: text("status", {
      enum: ["draft", "pending", "published", "rejected", "archived"],
    })
      .default("draft")
      .notNull(),
    featured: integer("featured", { mode: "boolean" }).default(false).notNull(),
    moderationNote: text("moderation_note"),
    rightsDeclared: integer("rights_declared", { mode: "boolean" })
      .default(false)
      .notNull(),
    sourceType: text("source_type", { enum: ["original", "open_source"] })
      .default("original")
      .notNull(),
    sourceUrl: text("source_url"),
    sourceLicense: text("source_license"),
    sourceAuthor: text("source_author"),
    sourceCommit: text("source_commit"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("games_status_idx").on(table.status),
    index("games_creator_idx").on(table.creatorId),
    index("games_series_idx").on(table.seriesId),
  ],
);

export const gameVersions = sqliteTable("game_versions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameId: integer("game_id").notNull(),
  version: text("version").notNull(),
  packageKey: text("package_key").notNull(),
  entryFile: text("entry_file").notNull(),
  manifest: text("manifest", { mode: "json" })
    .$type<Record<string, string>>()
    .notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  changelog: text("changelog"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export const devlogs = sqliteTable("devlogs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameId: integer("game_id").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  status: text("status", { enum: ["draft", "published"] })
    .default("draft")
    .notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const playSessions = sqliteTable(
  "play_sessions",
  {
    id: text("id").primaryKey(),
    gameId: integer("game_id").notNull(),
    userId: integer("user_id"),
    source: text("source").default("direct").notNull(),
    durationSeconds: integer("duration_seconds").default(0).notNull(),
    effective: integer("effective", { mode: "boolean" })
      .default(false)
      .notNull(),
    completed: integer("completed", { mode: "boolean" })
      .default(false)
      .notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    lastActiveAt: integer("last_active_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index("sessions_game_idx").on(table.gameId, table.startedAt)],
);

export const gameEvents = sqliteTable(
  "game_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gameId: integer("game_id").notNull(),
    sessionId: text("session_id").notNull(),
    userId: integer("user_id"),
    type: text("type", {
      enum: ["impression", "start", "effective", "complete", "replay", "share", "end"],
    }).notNull(),
    source: text("source").default("direct").notNull(),
    durationSeconds: integer("duration_seconds").default(0).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("events_game_created_idx").on(table.gameId, table.createdAt),
    index("events_session_type_idx").on(table.sessionId, table.type),
  ],
);

export const favorites = sqliteTable(
  "favorites",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    gameId: integer("game_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("favorite_user_game_idx").on(table.userId, table.gameId)],
);

export const reviews = sqliteTable(
  "reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    gameId: integer("game_id").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull(),
    status: text("status", { enum: ["visible", "hidden"] })
      .default("visible")
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("review_user_game_idx").on(table.userId, table.gameId)],
);

export const complaints = sqliteTable("complaints", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameId: integer("game_id").notNull(),
  reporterId: integer("reporter_id").notNull(),
  reason: text("reason").notNull(),
  detail: text("detail").notNull(),
  status: text("status", { enum: ["open", "resolved", "dismissed"] })
    .default("open")
    .notNull(),
  resolution: text("resolution"),
  handledBy: integer("handled_by"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const ipProjects = sqliteTable("ip_projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  seriesId: integer("series_id").notNull().unique(),
  ownerId: integer("owner_id").notNull(),
  stage: text("stage", {
    enum: ["observed", "review", "signing", "artwork", "rights", "ready", "licensed"],
  })
    .default("observed")
    .notNull(),
  potentialScore: integer("potential_score").default(0).notNull(),
  rightsNotes: text("rights_notes"),
  copyrightNo: text("copyright_no"),
  trademarkNo: text("trademark_no"),
  agreementKey: text("agreement_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const brandBriefs = sqliteTable("brand_briefs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  brandName: text("brand_name").notNull(),
  contactName: text("contact_name").notNull(),
  contactInfo: text("contact_info").notNull(),
  title: text("title").notNull(),
  brief: text("brief").notNull(),
  targetAudience: text("target_audience"),
  budgetRange: text("budget_range"),
  desiredLaunchAt: integer("desired_launch_at", { mode: "timestamp_ms" }),
  status: text("status", {
    enum: ["submitted", "review", "matched", "in_production", "delivered", "accepted", "closed"],
  })
    .default("submitted")
    .notNull(),
  matchedSeriesId: integer("matched_series_id"),
  ownerId: integer("owner_id"),
  deliveryNotes: text("delivery_notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const projectMilestones = sqliteTable("project_milestones", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  briefId: integer("brief_id").notNull(),
  title: text("title").notNull(),
  detail: text("detail"),
  dueDate: integer("due_date", { mode: "timestamp_ms" }),
  status: text("status", { enum: ["pending", "in_progress", "done"] })
    .default("pending")
    .notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export const contentItems = sqliteTable("content_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  creatorId: integer("creator_id").notNull(),
  gameId: integer("game_id"),
  seriesId: integer("series_id"),
  title: text("title").notNull(),
  format: text("format", { enum: ["script", "video", "post"] })
    .default("video")
    .notNull(),
  channel: text("channel", { enum: ["douyin", "bilibili", "xiaohongshu", "other"] })
    .default("douyin")
    .notNull(),
  status: text("status", {
    enum: ["idea", "script", "editing", "review", "published", "analyzed"],
  })
    .default("idea")
    .notNull(),
  script: text("script"),
  assetKey: text("asset_key"),
  publishUrl: text("publish_url"),
  publishedAt: integer("published_at", { mode: "timestamp_ms" }),
  views: integer("views").default(0).notNull(),
  likes: integer("likes").default(0).notNull(),
  shares: integer("shares").default(0).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const revenueShareRules = sqliteTable(
  "revenue_share_rules",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    creatorId: integer("creator_id").notNull(),
    developerBps: integer("developer_bps").notNull(),
    platformBps: integer("platform_bps").notNull(),
    active: integer("active", { mode: "boolean" }).default(true).notNull(),
    note: text("note"),
    createdBy: integer("created_by").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index("share_rule_creator_active_idx").on(table.creatorId, table.active)],
);

export const creatorOrders = sqliteTable(
  "creator_orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderNo: text("order_no").notNull().unique(),
    creatorId: integer("creator_id").notNull(),
    buyerId: integer("buyer_id").notNull(),
    gameId: integer("game_id"),
    title: text("title").notNull(),
    requirement: text("requirement").notNull(),
    budgetAmount: integer("budget_amount").default(0).notNull(),
    agreedAmount: integer("agreed_amount"),
    status: text("status", {
      enum: ["inquiry", "confirmed", "in_delivery", "delivered", "completed", "cancelled"],
    })
      .default("inquiry")
      .notNull(),
    source: text("source").default("detail").notNull(),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("orders_creator_status_idx").on(table.creatorId, table.status, table.updatedAt),
    index("orders_buyer_idx").on(table.buyerId, table.updatedAt),
    index("orders_game_idx").on(table.gameId),
  ],
);

export const settlementEntries = sqliteTable(
  "settlement_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    settlementNo: text("settlement_no").notNull().unique(),
    orderId: integer("order_id").notNull().unique(),
    creatorId: integer("creator_id").notNull(),
    ruleId: integer("rule_id"),
    period: text("period").notNull(),
    grossReceipt: integer("gross_receipt").notNull(),
    refundAmount: integer("refund_amount").default(0).notNull(),
    netReceipt: integer("net_receipt").notNull(),
    developerBps: integer("developer_bps").notNull(),
    developerAmount: integer("developer_amount").notNull(),
    platformAmount: integer("platform_amount").notNull(),
    status: text("status", { enum: ["pending", "confirmed", "paid", "void"] })
      .default("pending")
      .notNull(),
    externalReceiptRef: text("external_receipt_ref").notNull(),
    externalPayoutRef: text("external_payout_ref"),
    note: text("note"),
    confirmedBy: integer("confirmed_by").notNull(),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    paidAt: integer("paid_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("settlement_creator_status_idx").on(table.creatorId, table.status),
    index("settlement_period_idx").on(table.period),
  ],
);

export const pointAccounts = sqliteTable("point_accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().unique(),
  balance: integer("balance").default(0).notNull(),
  lifetimeEarned: integer("lifetime_earned").default(0).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const pointLedger = sqliteTable(
  "point_ledger",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    sourceKey: text("source_key").notNull(),
    sourceId: text("source_id").notNull(),
    delta: integer("delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    note: text("note").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("point_user_source_idx").on(table.userId, table.sourceKey, table.sourceId),
    index("point_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const interactionThreads = sqliteTable(
  "interaction_threads",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    creatorId: integer("creator_id").notNull(),
    playerId: integer("player_id").notNull(),
    gameId: integer("game_id"),
    title: text("title").notNull(),
    status: text("status", { enum: ["open", "answered", "resolved"] })
      .default("open")
      .notNull(),
    lastMessageAt: integer("last_message_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    lastMessageBy: integer("last_message_by").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("thread_creator_status_idx").on(table.creatorId, table.status, table.lastMessageAt),
    index("thread_player_idx").on(table.playerId, table.lastMessageAt),
    index("thread_game_idx").on(table.gameId),
  ],
);

export const interactionMessages = sqliteTable(
  "interaction_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    threadId: integer("thread_id").notNull(),
    senderId: integer("sender_id").notNull(),
    body: text("body").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index("message_thread_created_idx").on(table.threadId, table.createdAt)],
);

export const fileAssets = sqliteTable("file_assets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id").notNull(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  contentType: text("content_type").notNull(),
  purpose: text("purpose", { enum: ["package", "cover", "content", "agreement"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  link: text("link"),
  read: integer("read", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actorId: integer("actor_id").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  detail: text("detail"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export type User = typeof users.$inferSelect;
export type PublicUser = Omit<User, "passwordHash">;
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
