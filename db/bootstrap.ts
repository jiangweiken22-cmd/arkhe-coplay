import "dotenv/config";
import { pathToFileURL } from "node:url";
import type Database from "better-sqlite3";
import { getSqlite, resolveSqlitePath } from "../api/queries/connection";

const DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS \`users\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`unionId\` text NOT NULL,
    \`name\` text,
    \`email\` text,
    \`password_hash\` text,
    \`avatar\` text,
    \`role\` text DEFAULT 'user' NOT NULL,
    \`createdAt\` integer NOT NULL,
    \`updatedAt\` integer NOT NULL,
    \`lastSignInAt\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`users_unionId_unique\` ON \`users\` (\`unionId\`)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`users_email_idx\` ON \`users\` (\`email\`)`,

  `CREATE TABLE IF NOT EXISTS \`creator_profiles\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`handle\` text NOT NULL,
    \`display_name\` text NOT NULL,
    \`bio\` text,
    \`focus\` text,
    \`verified\` integer DEFAULT false NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`creator_profiles_user_id_unique\` ON \`creator_profiles\` (\`user_id\`)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`creator_profiles_handle_unique\` ON \`creator_profiles\` (\`handle\`)`,

  `CREATE TABLE IF NOT EXISTS \`series\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`slug\` text NOT NULL,
    \`title\` text NOT NULL,
    \`character_name\` text,
    \`logline\` text NOT NULL,
    \`description\` text,
    \`cover_key\` text,
    \`status\` text DEFAULT 'active' NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`series_slug_unique\` ON \`series\` (\`slug\`)`,

  `CREATE TABLE IF NOT EXISTS \`games\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`series_id\` integer,
    \`current_version_id\` integer,
    \`content_kind\` text DEFAULT 'game' NOT NULL,
    \`slug\` text NOT NULL,
    \`title\` text NOT NULL,
    \`tagline\` text NOT NULL,
    \`description\` text NOT NULL,
    \`genre\` text NOT NULL,
    \`tags\` text DEFAULT '' NOT NULL,
    \`engine\` text DEFAULT 'HTML5' NOT NULL,
    \`episode_no\` integer DEFAULT 1 NOT NULL,
    \`duration_minutes\` integer DEFAULT 5 NOT NULL,
    \`orientation\` text DEFAULT 'any' NOT NULL,
    \`controls\` text DEFAULT '触屏 / 鼠标' NOT NULL,
    \`cover_key\` text,
    \`zone\` text DEFAULT 'open' NOT NULL,
    \`status\` text DEFAULT 'draft' NOT NULL,
    \`featured\` integer DEFAULT false NOT NULL,
    \`moderation_note\` text,
    \`rights_declared\` integer DEFAULT false NOT NULL,
    \`source_type\` text DEFAULT 'original' NOT NULL,
    \`source_url\` text,
    \`source_license\` text,
    \`source_author\` text,
    \`source_commit\` text,
    \`published_at\` integer,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`games_slug_unique\` ON \`games\` (\`slug\`)`,
  `CREATE INDEX IF NOT EXISTS \`games_status_idx\` ON \`games\` (\`status\`)`,
  `CREATE INDEX IF NOT EXISTS \`games_creator_idx\` ON \`games\` (\`creator_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`games_series_idx\` ON \`games\` (\`series_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`game_versions\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`version\` text NOT NULL,
    \`package_key\` text NOT NULL,
    \`entry_file\` text NOT NULL,
    \`manifest\` text NOT NULL,
    \`size_bytes\` integer NOT NULL,
    \`changelog\` text,
    \`created_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`devlogs\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`title\` text NOT NULL,
    \`content\` text NOT NULL,
    \`status\` text DEFAULT 'draft' NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`play_sessions\` (
    \`id\` text PRIMARY KEY NOT NULL,
    \`game_id\` integer NOT NULL,
    \`user_id\` integer,
    \`source\` text DEFAULT 'direct' NOT NULL,
    \`duration_seconds\` integer DEFAULT 0 NOT NULL,
    \`effective\` integer DEFAULT false NOT NULL,
    \`completed\` integer DEFAULT false NOT NULL,
    \`started_at\` integer NOT NULL,
    \`last_active_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`sessions_game_idx\` ON \`play_sessions\` (\`game_id\`, \`started_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`game_events\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`session_id\` text NOT NULL,
    \`user_id\` integer,
    \`type\` text NOT NULL,
    \`source\` text DEFAULT 'direct' NOT NULL,
    \`duration_seconds\` integer DEFAULT 0 NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`events_game_created_idx\` ON \`game_events\` (\`game_id\`, \`created_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`events_session_type_idx\` ON \`game_events\` (\`session_id\`, \`type\`)`,

  `CREATE TABLE IF NOT EXISTS \`favorites\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`game_id\` integer NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`favorite_user_game_idx\` ON \`favorites\` (\`user_id\`, \`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`reviews\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`game_id\` integer NOT NULL,
    \`rating\` integer NOT NULL,
    \`comment\` text NOT NULL,
    \`status\` text DEFAULT 'visible' NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`review_user_game_idx\` ON \`reviews\` (\`user_id\`, \`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`complaints\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`reporter_id\` integer NOT NULL,
    \`reason\` text NOT NULL,
    \`detail\` text NOT NULL,
    \`status\` text DEFAULT 'open' NOT NULL,
    \`resolution\` text,
    \`handled_by\` integer,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`ip_projects\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`series_id\` integer NOT NULL,
    \`owner_id\` integer NOT NULL,
    \`stage\` text DEFAULT 'observed' NOT NULL,
    \`potential_score\` integer DEFAULT 0 NOT NULL,
    \`rights_notes\` text,
    \`copyright_no\` text,
    \`trademark_no\` text,
    \`agreement_key\` text,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`ip_projects_series_id_unique\` ON \`ip_projects\` (\`series_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`brand_briefs\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`brand_name\` text NOT NULL,
    \`contact_name\` text NOT NULL,
    \`contact_info\` text NOT NULL,
    \`title\` text NOT NULL,
    \`brief\` text NOT NULL,
    \`target_audience\` text,
    \`budget_range\` text,
    \`desired_launch_at\` integer,
    \`status\` text DEFAULT 'submitted' NOT NULL,
    \`matched_series_id\` integer,
    \`owner_id\` integer,
    \`delivery_notes\` text,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`project_milestones\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`brief_id\` integer NOT NULL,
    \`title\` text NOT NULL,
    \`detail\` text,
    \`due_date\` integer,
    \`status\` text DEFAULT 'pending' NOT NULL,
    \`sort_order\` integer DEFAULT 0 NOT NULL,
    \`completed_at\` integer,
    \`created_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`content_items\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`game_id\` integer,
    \`series_id\` integer,
    \`title\` text NOT NULL,
    \`format\` text DEFAULT 'video' NOT NULL,
    \`channel\` text DEFAULT 'douyin' NOT NULL,
    \`status\` text DEFAULT 'idea' NOT NULL,
    \`script\` text,
    \`asset_key\` text,
    \`publish_url\` text,
    \`published_at\` integer,
    \`views\` integer DEFAULT 0 NOT NULL,
    \`likes\` integer DEFAULT 0 NOT NULL,
    \`shares\` integer DEFAULT 0 NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`revenue_share_rules\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`developer_bps\` integer NOT NULL,
    \`platform_bps\` integer NOT NULL,
    \`active\` integer DEFAULT true NOT NULL,
    \`note\` text,
    \`created_by\` integer NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`share_rule_creator_active_idx\` ON \`revenue_share_rules\` (\`creator_id\`, \`active\`)`,

  `CREATE TABLE IF NOT EXISTS \`creator_orders\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`order_no\` text NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`buyer_id\` integer NOT NULL,
    \`game_id\` integer,
    \`title\` text NOT NULL,
    \`requirement\` text NOT NULL,
    \`budget_amount\` integer DEFAULT 0 NOT NULL,
    \`agreed_amount\` integer,
    \`status\` text DEFAULT 'inquiry' NOT NULL,
    \`source\` text DEFAULT 'detail' NOT NULL,
    \`completed_at\` integer,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`creator_orders_order_no_unique\` ON \`creator_orders\` (\`order_no\`)`,
  `CREATE INDEX IF NOT EXISTS \`orders_creator_status_idx\` ON \`creator_orders\` (\`creator_id\`, \`status\`, \`updated_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`orders_buyer_idx\` ON \`creator_orders\` (\`buyer_id\`, \`updated_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`orders_game_idx\` ON \`creator_orders\` (\`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`settlement_entries\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`settlement_no\` text NOT NULL,
    \`order_id\` integer NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`rule_id\` integer,
    \`period\` text NOT NULL,
    \`gross_receipt\` integer NOT NULL,
    \`refund_amount\` integer DEFAULT 0 NOT NULL,
    \`net_receipt\` integer NOT NULL,
    \`developer_bps\` integer NOT NULL,
    \`developer_amount\` integer NOT NULL,
    \`platform_amount\` integer NOT NULL,
    \`status\` text DEFAULT 'pending' NOT NULL,
    \`external_receipt_ref\` text NOT NULL,
    \`external_payout_ref\` text,
    \`note\` text,
    \`confirmed_by\` integer NOT NULL,
    \`confirmed_at\` integer NOT NULL,
    \`paid_at\` integer,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`settlement_entries_settlement_no_unique\` ON \`settlement_entries\` (\`settlement_no\`)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`settlement_entries_order_id_unique\` ON \`settlement_entries\` (\`order_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`settlement_creator_status_idx\` ON \`settlement_entries\` (\`creator_id\`, \`status\`)`,
  `CREATE INDEX IF NOT EXISTS \`settlement_period_idx\` ON \`settlement_entries\` (\`period\`)`,

  `CREATE TABLE IF NOT EXISTS \`point_accounts\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`balance\` integer DEFAULT 0 NOT NULL,
    \`lifetime_earned\` integer DEFAULT 0 NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`point_accounts_user_id_unique\` ON \`point_accounts\` (\`user_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`point_ledger\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`source_key\` text NOT NULL,
    \`source_id\` text NOT NULL,
    \`delta\` integer NOT NULL,
    \`balance_after\` integer NOT NULL,
    \`note\` text NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`point_user_source_idx\` ON \`point_ledger\` (\`user_id\`, \`source_key\`, \`source_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`point_user_created_idx\` ON \`point_ledger\` (\`user_id\`, \`created_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`interaction_threads\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`player_id\` integer NOT NULL,
    \`game_id\` integer,
    \`title\` text NOT NULL,
    \`status\` text DEFAULT 'open' NOT NULL,
    \`last_message_at\` integer NOT NULL,
    \`last_message_by\` integer NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`thread_creator_status_idx\` ON \`interaction_threads\` (\`creator_id\`, \`status\`, \`last_message_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`thread_player_idx\` ON \`interaction_threads\` (\`player_id\`, \`last_message_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`thread_game_idx\` ON \`interaction_threads\` (\`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`interaction_messages\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`thread_id\` integer NOT NULL,
    \`sender_id\` integer NOT NULL,
    \`body\` text NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`message_thread_created_idx\` ON \`interaction_messages\` (\`thread_id\`, \`created_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`file_assets\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`owner_id\` integer NOT NULL,
    \`key\` text NOT NULL,
    \`name\` text NOT NULL,
    \`size\` integer NOT NULL,
    \`content_type\` text NOT NULL,
    \`purpose\` text NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`file_assets_key_unique\` ON \`file_assets\` (\`key\`)`,

  `CREATE TABLE IF NOT EXISTS \`notifications\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`title\` text NOT NULL,
    \`content\` text NOT NULL,
    \`link\` text,
    \`read\` integer DEFAULT false NOT NULL,
    \`created_at\` integer NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS \`audit_logs\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`actor_id\` integer NOT NULL,
    \`action\` text NOT NULL,
    \`entity_type\` text NOT NULL,
    \`entity_id\` text NOT NULL,
    \`detail\` text,
    \`created_at\` integer NOT NULL
  )`,
];

function ensureUserColumns(sqlite: Database.Database): void {
  const columns = sqlite.prepare("PRAGMA table_info(`users`)").all() as Array<{ name: string }>;
  const names = new Set(columns.map((col) => col.name));
  if (!names.has("password_hash")) {
    sqlite.exec("ALTER TABLE `users` ADD COLUMN `password_hash` text");
  }
  sqlite.exec("CREATE UNIQUE INDEX IF NOT EXISTS `users_email_idx` ON `users` (`email`)");
}

export function bootstrapDatabase(sqlite: Database.Database = getSqlite()): { tableCount: number } {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");

  const run = sqlite.transaction(() => {
    for (const statement of DDL_STATEMENTS) {
      sqlite.exec(statement);
    }
    ensureUserColumns(sqlite);
  });
  run();

  const row = sqlite
    .prepare("SELECT COUNT(*) as count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .get() as { count: number };
  return { tableCount: row.count };
}

const isDirectRun =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  const result = bootstrapDatabase();
  console.log(
    `SQLite bootstrap complete: ${result.tableCount} tables ready at ${resolveSqlitePath()}`,
  );
}
