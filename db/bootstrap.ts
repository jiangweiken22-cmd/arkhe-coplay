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

  // Phase 1–3 ArkheCoplay 共创飞轮、微付费收银台、多方基点账本与跨界 IP 赛事
  `CREATE TABLE IF NOT EXISTS \`game_pricing\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`free_trial_seconds\` integer DEFAULT 30 NOT NULL,
    \`single_unlock_price_cents\` integer DEFAULT 300 NOT NULL,
    \`pass_included\` integer DEFAULT 1 NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`game_pricing_game_id_unique\` ON \`game_pricing\` (\`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`coplay_subscriptions\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`plan_key\` text DEFAULT 'coplay_pass_monthly' NOT NULL,
    \`status\` text DEFAULT 'active' NOT NULL,
    \`price_cents\` integer NOT NULL,
    \`provider\` text DEFAULT 'mock_instant' NOT NULL,
    \`order_no\` text NOT NULL,
    \`starts_at\` integer NOT NULL,
    \`expires_at\` integer NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`coplay_subscriptions_order_no_unique\` ON \`coplay_subscriptions\` (\`order_no\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_sub_user_status_exp_idx\` ON \`coplay_subscriptions\` (\`user_id\`, \`status\`, \`expires_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`coplay_entitlements\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`user_id\` integer NOT NULL,
    \`game_id\` integer NOT NULL,
    \`source_type\` text NOT NULL,
    \`order_no\` text NOT NULL,
    \`price_cents\` integer DEFAULT 0 NOT NULL,
    \`provider\` text DEFAULT 'mock_instant' NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`coplay_entitlement_user_game_idx\` ON \`coplay_entitlements\` (\`user_id\`, \`game_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_entitlement_user_idx\` ON \`coplay_entitlements\` (\`user_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`coplay_checkout_orders\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`order_no\` text NOT NULL,
    \`user_id\` integer NOT NULL,
    \`mode\` text NOT NULL,
    \`game_id\` integer,
    \`amount_cents\` integer NOT NULL,
    \`provider\` text DEFAULT 'mock_instant' NOT NULL,
    \`idempotency_key\` text,
    \`expires_at\` integer,
    \`postings_json\` text NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`coplay_checkout_orders_order_no_unique\` ON \`coplay_checkout_orders\` (\`order_no\`)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`coplay_checkout_user_idem_idx\` ON \`coplay_checkout_orders\` (\`user_id\`, \`idempotency_key\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_checkout_user_created_idx\` ON \`coplay_checkout_orders\` (\`user_id\`, \`created_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`coplay_ledger_entries\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`order_no\` text NOT NULL,
    \`source_type\` text NOT NULL,
    \`game_id\` integer,
    \`recipient_role\` text NOT NULL,
    \`recipient_id\` integer,
    \`recipient_name\` text NOT NULL,
    \`bps\` integer NOT NULL,
    \`amount_cents\` integer NOT NULL,
    \`provider\` text DEFAULT 'mock_instant' NOT NULL,
    \`settlement_status\` text DEFAULT 'pending' NOT NULL,
    \`settled_at\` integer,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`coplay_ledger_order_idx\` ON \`coplay_ledger_entries\` (\`order_no\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_ledger_game_created_idx\` ON \`coplay_ledger_entries\` (\`game_id\`, \`created_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_ledger_created_idx\` ON \`coplay_ledger_entries\` (\`created_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_ledger_recipient_idx\` ON \`coplay_ledger_entries\` (\`recipient_id\`, \`recipient_role\`)`,
  `CREATE INDEX IF NOT EXISTS \`coplay_ledger_settlement_idx\` ON \`coplay_ledger_entries\` (\`settlement_status\`, \`created_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`playtest_reports\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`tester_id\` integer NOT NULL,
    \`session_id\` text,
    \`played_seconds\` integer NOT NULL,
    \`fun_score\` integer NOT NULL,
    \`clarity_score\` integer NOT NULL,
    \`difficulty_score\` integer NOT NULL,
    \`stability_score\` integer NOT NULL,
    \`verdict\` text NOT NULL,
    \`annotations_json\` text NOT NULL,
    \`screenshot_data_url\` text,
    \`reward_points\` integer DEFAULT 25 NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`playtest_reports_game_created_idx\` ON \`playtest_reports\` (\`game_id\`, \`created_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`playtest_reports_tester_game_idx\` ON \`playtest_reports\` (\`tester_id\`, \`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`crowdfund_campaigns\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`slug\` text NOT NULL,
    \`game_id\` integer NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`title\` text NOT NULL,
    \`summary\` text NOT NULL,
    \`goal_cents\` integer NOT NULL,
    \`raised_cents\` integer DEFAULT 0 NOT NULL,
    \`backer_count\` integer DEFAULT 0 NOT NULL,
    \`status\` text DEFAULT 'active' NOT NULL,
    \`tiers_json\` text NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`crowdfund_campaigns_slug_unique\` ON \`crowdfund_campaigns\` (\`slug\`)`,
  `CREATE INDEX IF NOT EXISTS \`crowdfund_campaigns_game_idx\` ON \`crowdfund_campaigns\` (\`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`crowdfund_milestones\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`campaign_id\` integer NOT NULL,
    \`title\` text NOT NULL,
    \`unlock_percent\` integer NOT NULL,
    \`status\` text DEFAULT 'locked' NOT NULL,
    \`sort_order\` integer DEFAULT 0 NOT NULL,
    \`delivery_note\` text,
    \`delivered_at\` integer,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`crowdfund_milestones_campaign_idx\` ON \`crowdfund_milestones\` (\`campaign_id\`, \`sort_order\`)`,

  `CREATE TABLE IF NOT EXISTS \`crowdfund_pledges\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`campaign_id\` integer NOT NULL,
    \`game_id\` integer NOT NULL,
    \`backer_id\` integer NOT NULL,
    \`tier_key\` text NOT NULL,
    \`amount_cents\` integer NOT NULL,
    \`note\` text,
    \`order_no\` text NOT NULL,
    \`provider\` text DEFAULT 'mock_instant' NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`crowdfund_pledges_order_no_unique\` ON \`crowdfund_pledges\` (\`order_no\`)`,
  `CREATE INDEX IF NOT EXISTS \`crowdfund_pledges_campaign_idx\` ON \`crowdfund_pledges\` (\`campaign_id\`, \`created_at\`)`,
  `CREATE INDEX IF NOT EXISTS \`crowdfund_pledges_backer_game_idx\` ON \`crowdfund_pledges\` (\`backer_id\`, \`game_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`partner_roles\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`seed_key\` text,
    \`game_id\` integer NOT NULL,
    \`creator_id\` integer NOT NULL,
    \`role_title\` text NOT NULL,
    \`skills\` text NOT NULL,
    \`share_bps\` integer NOT NULL,
    \`commitment\` text NOT NULL,
    \`status\` text DEFAULT 'open' NOT NULL,
    \`partner_user_id\` integer,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`partner_roles_seed_key_unique\` ON \`partner_roles\` (\`seed_key\`)`,
  `CREATE INDEX IF NOT EXISTS \`partner_roles_game_status_idx\` ON \`partner_roles\` (\`game_id\`, \`status\`)`,

  `CREATE TABLE IF NOT EXISTS \`partner_applications\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`role_id\` integer NOT NULL,
    \`applicant_id\` integer NOT NULL,
    \`pitch\` text NOT NULL,
    \`portfolio_url\` text,
    \`status\` text DEFAULT 'pending' NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`partner_apps_role_applicant_idx\` ON \`partner_applications\` (\`role_id\`, \`applicant_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`partner_apps_role_status_idx\` ON \`partner_applications\` (\`role_id\`, \`status\`)`,

  `CREATE TABLE IF NOT EXISTS \`brand_contests\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`slug\` text NOT NULL,
    \`title\` text NOT NULL,
    \`sponsor_brand\` text NOT NULL,
    \`theme\` text NOT NULL,
    \`prize_pool_cents\` integer NOT NULL,
    \`revenue_share_bps\` integer NOT NULL,
    \`deadline_at\` integer NOT NULL,
    \`status\` text DEFAULT 'open' NOT NULL,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`brand_contests_slug_unique\` ON \`brand_contests\` (\`slug\`)`,

  `CREATE TABLE IF NOT EXISTS \`brand_contest_entries\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`contest_id\` integer NOT NULL,
    \`game_id\` integer NOT NULL,
    \`entrant_id\` integer NOT NULL,
    \`pitch\` text NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`brand_contest_entries_contest_game_idx\` ON \`brand_contest_entries\` (\`contest_id\`, \`game_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`brand_contest_entries_contest_idx\` ON \`brand_contest_entries\` (\`contest_id\`)`,

  `CREATE TABLE IF NOT EXISTS \`promoter_attributions\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`ref_code\` text NOT NULL,
    \`promoter_id\` integer NOT NULL,
    \`game_id\` integer NOT NULL,
    \`visitor_session_id\` text,
    \`user_id\` integer,
    \`channel\` text DEFAULT 'link' NOT NULL,
    \`expires_at\` integer NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`promoter_attr_user_game_idx\` ON \`promoter_attributions\` (\`user_id\`, \`game_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`promoter_attr_session_idx\` ON \`promoter_attributions\` (\`visitor_session_id\`, \`game_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`promoter_attr_promoter_idx\` ON \`promoter_attributions\` (\`promoter_id\`, \`created_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`invite_relations\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`inviter_id\` integer NOT NULL,
    \`invitee_id\` integer NOT NULL,
    \`ref_code\` text NOT NULL,
    \`first_game_id\` integer,
    \`debut_game_id\` integer,
    \`debut_reward_points\` integer DEFAULT 0 NOT NULL,
    \`created_at\` integer NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`invite_relations_invitee_idx\` ON \`invite_relations\` (\`invitee_id\`)`,
  `CREATE INDEX IF NOT EXISTS \`invite_relations_inviter_idx\` ON \`invite_relations\` (\`inviter_id\`, \`created_at\`)`,

  `CREATE TABLE IF NOT EXISTS \`iteration_tickets\` (
    \`id\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
    \`game_id\` integer NOT NULL,
    \`report_id\` integer,
    \`reporter_id\` integer NOT NULL,
    \`title\` text NOT NULL,
    \`detail\` text NOT NULL,
    \`status\` text DEFAULT 'open' NOT NULL,
    \`target_version\` text,
    \`resolved_version_id\` integer,
    \`resolution_note\` text,
    \`created_at\` integer NOT NULL,
    \`updated_at\` integer NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS \`iteration_tickets_game_status_idx\` ON \`iteration_tickets\` (\`game_id\`, \`status\`)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS \`iteration_tickets_report_idx\` ON \`iteration_tickets\` (\`report_id\`)`,
];

/**
 * 已存在的库不会被 CREATE TABLE IF NOT EXISTS 补列，Wave 3 新增列必须单独迁移。
 * ponytail: PRAGMA 读列名 + 缺啥补啥即可；真要版本化回滚再上 drizzle migrations。
 */
const ADDED_COLUMNS: Array<{ table: string; column: string; ddl: string }> = [
  { table: "games", column: "parent_game_id", ddl: "ALTER TABLE `games` ADD COLUMN `parent_game_id` integer" },
  { table: "games", column: "remix_note", ddl: "ALTER TABLE `games` ADD COLUMN `remix_note` text" },
  {
    table: "coplay_ledger_entries",
    column: "settlement_status",
    ddl: "ALTER TABLE `coplay_ledger_entries` ADD COLUMN `settlement_status` text DEFAULT 'pending' NOT NULL",
  },
  {
    table: "coplay_ledger_entries",
    column: "settled_at",
    ddl: "ALTER TABLE `coplay_ledger_entries` ADD COLUMN `settled_at` integer",
  },
  {
    table: "crowdfund_milestones",
    column: "delivery_note",
    ddl: "ALTER TABLE `crowdfund_milestones` ADD COLUMN `delivery_note` text",
  },
  {
    table: "crowdfund_milestones",
    column: "delivered_at",
    ddl: "ALTER TABLE `crowdfund_milestones` ADD COLUMN `delivered_at` integer",
  },
];

function ensureAddedColumns(sqlite: Database.Database): void {
  for (const entry of ADDED_COLUMNS) {
    const columns = sqlite
      .prepare(`PRAGMA table_info(\`${entry.table}\`)`)
      .all() as Array<{ name: string }>;
    if (!columns.length) continue; // 表还不存在时由 DDL 建表语句负责
    if (columns.some((col) => col.name === entry.column)) continue;
    sqlite.exec(entry.ddl);
  }
}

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
    // 必须先补列：DDL 里有建在新列上的索引，旧库若还没补列会直接 no such column。
    ensureAddedColumns(sqlite);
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
