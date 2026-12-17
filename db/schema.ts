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
    /** 一键 Fork/Remix 血缘：指向被二创的原作品 id，原创作品为 null。 */
    parentGameId: integer("parent_game_id"),
    remixNote: text("remix_note"),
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
    index("games_parent_idx").on(table.parentGameId),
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

// ---------------------------------------------------------------------------
// Phase 1–3 ArkheCoplay 共创飞轮、微付费收银台、多方基点账本与跨界 IP 赛事
// ---------------------------------------------------------------------------

export const gamePricing = sqliteTable("game_pricing", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameId: integer("game_id").notNull().unique(),
  freeTrialSeconds: integer("free_trial_seconds").default(30).notNull(),
  singleUnlockPriceCents: integer("single_unlock_price_cents").default(300).notNull(),
  passIncluded: integer("pass_included", { mode: "boolean" }).default(true).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const coplaySubscriptions = sqliteTable(
  "coplay_subscriptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    planKey: text("plan_key").default("coplay_pass_monthly").notNull(),
    status: text("status", { enum: ["active", "expired", "cancelled"] })
      .default("active")
      .notNull(),
    priceCents: integer("price_cents").notNull(),
    provider: text("provider").default("mock_instant").notNull(),
    orderNo: text("order_no").notNull().unique(),
    startsAt: integer("starts_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("coplay_sub_user_status_exp_idx").on(table.userId, table.status, table.expiresAt)],
);

export const coplayEntitlements = sqliteTable(
  "coplay_entitlements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    gameId: integer("game_id").notNull(),
    sourceType: text("source_type", {
      enum: ["single_game", "crowdfund_pledge", "grant"],
    }).notNull(),
    orderNo: text("order_no").notNull(),
    priceCents: integer("price_cents").default(0).notNull(),
    provider: text("provider").default("mock_instant").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("coplay_entitlement_user_game_idx").on(table.userId, table.gameId),
    index("coplay_entitlement_user_idx").on(table.userId),
  ],
);

export const coplayCheckoutOrders = sqliteTable(
  "coplay_checkout_orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderNo: text("order_no").notNull().unique(),
    userId: integer("user_id").notNull(),
    mode: text("mode", { enum: ["single_game", "monthly_pass"] }).notNull(),
    gameId: integer("game_id"),
    amountCents: integer("amount_cents").notNull(),
    provider: text("provider").default("mock_instant").notNull(),
    idempotencyKey: text("idempotency_key"),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    postingsJson: text("postings_json", { mode: "json" })
      .$type<
        Array<{
          recipientRole: "creator" | "partner" | "platform";
          recipientId: number | null;
          recipientName: string;
          bps: number;
          amountCents: number;
        }>
      >()
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("coplay_checkout_user_idem_idx").on(table.userId, table.idempotencyKey),
    index("coplay_checkout_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const coplayLedgerEntries = sqliteTable(
  "coplay_ledger_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderNo: text("order_no").notNull(),
    sourceType: text("source_type", {
      enum: ["single_game", "monthly_pass", "crowdfund_pledge", "contest_sponsor"],
    }).notNull(),
    gameId: integer("game_id"),
    recipientRole: text("recipient_role", {
      enum: ["creator", "partner", "promoter", "platform"],
    }).notNull(),
    recipientId: integer("recipient_id"),
    recipientName: text("recipient_name").notNull(),
    bps: integer("bps").notNull(),
    amountCents: integer("amount_cents").notNull(),
    provider: text("provider").default("mock_instant").notNull(),
    settlementStatus: text("settlement_status", {
      enum: ["pending", "reconciled", "paid"],
    })
      .default("pending")
      .notNull(),
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("coplay_ledger_order_idx").on(table.orderNo),
    index("coplay_ledger_game_created_idx").on(table.gameId, table.createdAt),
    index("coplay_ledger_created_idx").on(table.createdAt),
    index("coplay_ledger_recipient_idx").on(table.recipientId, table.recipientRole),
    index("coplay_ledger_settlement_idx").on(table.settlementStatus, table.createdAt),
  ],
);

export const playtestReports = sqliteTable(
  "playtest_reports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gameId: integer("game_id").notNull(),
    testerId: integer("tester_id").notNull(),
    sessionId: text("session_id"),
    playedSeconds: integer("played_seconds").notNull(),
    funScore: integer("fun_score").notNull(),
    clarityScore: integer("clarity_score").notNull(),
    difficultyScore: integer("difficulty_score").notNull(),
    stabilityScore: integer("stability_score").notNull(),
    verdict: text("verdict").notNull(),
    annotationsJson: text("annotations_json", { mode: "json" })
      .$type<Array<{ x: number; y: number; w: number; h: number; label: string }>>()
      .notNull(),
    screenshotDataUrl: text("screenshot_data_url"),
    rewardPoints: integer("reward_points").default(25).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("playtest_reports_game_created_idx").on(table.gameId, table.createdAt),
    index("playtest_reports_tester_game_idx").on(table.testerId, table.gameId),
  ],
);

export const crowdfundCampaigns = sqliteTable(
  "crowdfund_campaigns",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull().unique(),
    gameId: integer("game_id").notNull(),
    creatorId: integer("creator_id").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    goalCents: integer("goal_cents").notNull(),
    raisedCents: integer("raised_cents").default(0).notNull(),
    backerCount: integer("backer_count").default(0).notNull(),
    status: text("status", { enum: ["active", "funded", "completed"] })
      .default("active")
      .notNull(),
    tiersJson: text("tiers_json", { mode: "json" })
      .$type<Array<{ key: string; title: string; amountCents: number; perk: string }>>()
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("crowdfund_campaigns_game_idx").on(table.gameId)],
);

export const crowdfundMilestones = sqliteTable(
  "crowdfund_milestones",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    campaignId: integer("campaign_id").notNull(),
    title: text("title").notNull(),
    unlockPercent: integer("unlock_percent").notNull(),
    status: text("status", { enum: ["locked", "unlocked", "delivered"] })
      .default("locked")
      .notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    deliveryNote: text("delivery_note"),
    deliveredAt: integer("delivered_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [index("crowdfund_milestones_campaign_idx").on(table.campaignId, table.sortOrder)],
);

export const crowdfundPledges = sqliteTable(
  "crowdfund_pledges",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    campaignId: integer("campaign_id").notNull(),
    gameId: integer("game_id").notNull(),
    backerId: integer("backer_id").notNull(),
    tierKey: text("tier_key").notNull(),
    amountCents: integer("amount_cents").notNull(),
    note: text("note"),
    orderNo: text("order_no").notNull().unique(),
    provider: text("provider").default("mock_instant").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("crowdfund_pledges_campaign_idx").on(table.campaignId, table.createdAt),
    index("crowdfund_pledges_backer_game_idx").on(table.backerId, table.gameId),
  ],
);

export const partnerRoles = sqliteTable(
  "partner_roles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    seedKey: text("seed_key").unique(),
    gameId: integer("game_id").notNull(),
    creatorId: integer("creator_id").notNull(),
    roleTitle: text("role_title").notNull(),
    skills: text("skills").notNull(),
    shareBps: integer("share_bps").notNull(),
    commitment: text("commitment").notNull(),
    status: text("status", { enum: ["open", "contracted", "closed"] })
      .default("open")
      .notNull(),
    partnerUserId: integer("partner_user_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("partner_roles_game_status_idx").on(table.gameId, table.status)],
);

export const partnerApplications = sqliteTable(
  "partner_applications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    roleId: integer("role_id").notNull(),
    applicantId: integer("applicant_id").notNull(),
    pitch: text("pitch").notNull(),
    portfolioUrl: text("portfolio_url"),
    status: text("status", { enum: ["pending", "accepted", "rejected"] })
      .default("pending")
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("partner_apps_role_applicant_idx").on(table.roleId, table.applicantId),
    index("partner_apps_role_status_idx").on(table.roleId, table.status),
  ],
);

export const brandContests = sqliteTable("brand_contests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  sponsorBrand: text("sponsor_brand").notNull(),
  theme: text("theme").notNull(),
  prizePoolCents: integer("prize_pool_cents").notNull(),
  revenueShareBps: integer("revenue_share_bps").notNull(),
  deadlineAt: integer("deadline_at", { mode: "timestamp_ms" }).notNull(),
  status: text("status", { enum: ["open", "judging", "settled"] })
    .default("open")
    .notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date())
    .notNull()
    .$onUpdate(() => new Date()),
});

export const brandContestEntries = sqliteTable(
  "brand_contest_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    contestId: integer("contest_id").notNull(),
    gameId: integer("game_id").notNull(),
    entrantId: integer("entrant_id").notNull(),
    pitch: text("pitch").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("brand_contest_entries_contest_game_idx").on(table.contestId, table.gameId),
    index("brand_contest_entries_contest_idx").on(table.contestId),
  ],
);

// ---------------------------------------------------------------------------
// Wave 3 方案 A：推广人归因、邀请裂变、试玩官评测转迭代工单
// ---------------------------------------------------------------------------

/**
 * 推广人归因持久化：一个 (玩家, 作品) 只认第一个带来他的 ref，窗口内复用。
 * 匿名访客先按 sessionId 落账，登录后再回填 userId，避免归因在登录那一刻丢失。
 */
export const promoterAttributions = sqliteTable(
  "promoter_attributions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    refCode: text("ref_code").notNull(),
    promoterId: integer("promoter_id").notNull(),
    gameId: integer("game_id").notNull(),
    visitorSessionId: text("visitor_session_id"),
    userId: integer("user_id"),
    channel: text("channel").default("link").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("promoter_attr_user_game_idx").on(table.userId, table.gameId),
    index("promoter_attr_session_idx").on(table.visitorSessionId, table.gameId),
    index("promoter_attr_promoter_idx").on(table.promoterId, table.createdAt),
  ],
);

/** 邀请裂变关系：谁把谁带进站，以及被邀请者是否已转创作者发首作。 */
export const inviteRelations = sqliteTable(
  "invite_relations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    inviterId: integer("inviter_id").notNull(),
    inviteeId: integer("invitee_id").notNull(),
    refCode: text("ref_code").notNull(),
    firstGameId: integer("first_game_id"),
    debutGameId: integer("debut_game_id"),
    debutRewardPoints: integer("debut_reward_points").default(0).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("invite_relations_invitee_idx").on(table.inviteeId),
    index("invite_relations_inviter_idx").on(table.inviterId, table.createdAt),
  ],
);

/** 试玩官评测转出的迭代工单，关联修复它的新版本。 */
export const iterationTickets = sqliteTable(
  "iteration_tickets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gameId: integer("game_id").notNull(),
    reportId: integer("report_id"),
    reporterId: integer("reporter_id").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull(),
    status: text("status", { enum: ["open", "in_progress", "resolved"] })
      .default("open")
      .notNull(),
    targetVersion: text("target_version"),
    resolvedVersionId: integer("resolved_version_id"),
    resolutionNote: text("resolution_note"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$defaultFn(() => new Date())
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("iteration_tickets_game_status_idx").on(table.gameId, table.status),
    uniqueIndex("iteration_tickets_report_idx").on(table.reportId),
  ],
);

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
export type GamePricing = typeof gamePricing.$inferSelect;
export type CoplaySubscription = typeof coplaySubscriptions.$inferSelect;
export type CoplayEntitlement = typeof coplayEntitlements.$inferSelect;
export type CoplayCheckoutOrder = typeof coplayCheckoutOrders.$inferSelect;
export type CoplayLedgerEntry = typeof coplayLedgerEntries.$inferSelect;
export type PlaytestReport = typeof playtestReports.$inferSelect;
export type CrowdfundCampaign = typeof crowdfundCampaigns.$inferSelect;
export type CrowdfundMilestone = typeof crowdfundMilestones.$inferSelect;
export type CrowdfundPledge = typeof crowdfundPledges.$inferSelect;
export type PartnerRole = typeof partnerRoles.$inferSelect;
export type PartnerApplication = typeof partnerApplications.$inferSelect;
export type BrandContest = typeof brandContests.$inferSelect;
export type BrandContestEntry = typeof brandContestEntries.$inferSelect;
export type PromoterAttribution = typeof promoterAttributions.$inferSelect;
export type InviteRelation = typeof inviteRelations.$inferSelect;
export type IterationTicket = typeof iterationTickets.$inferSelect;
