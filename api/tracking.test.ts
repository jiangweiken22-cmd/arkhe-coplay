import { describe, expect, it } from "vitest";
import { clampReportedSeconds } from "./tracking-router";

describe("clampReportedSeconds", () => {
  const startedAt = new Date("2026-12-18T00:00:00.000Z");
  const at = (seconds: number) => new Date(startedAt.getTime() + seconds * 1000);

  it("blocks a single request from faking the 30s wall and the 60s playtester gate", () => {
    // 刷分攻击：start 之后立刻上报满额时长
    expect(clampReportedSeconds(86400, startedAt, at(1))).toBe(3);
    expect(clampReportedSeconds(86400, startedAt, at(1))).toBeLessThan(30);
    // 真玩了 29 秒也拿不到 60s 试玩官门禁
    expect(clampReportedSeconds(86400, startedAt, at(29))).toBeLessThan(60);
  });

  it("keeps honest reports intact and never exceeds real elapsed time", () => {
    expect(clampReportedSeconds(30, startedAt, at(45))).toBe(30);
    expect(clampReportedSeconds(60, startedAt, at(60))).toBe(60);
    expect(clampReportedSeconds(75, startedAt, at(600))).toBe(75);
  });

  it("tolerates 2s of clock drift so a real player at the threshold still passes", () => {
    // 客户端计时略快于服务端墙钟时不应判负
    expect(clampReportedSeconds(30, startedAt, at(28))).toBe(30);
    expect(clampReportedSeconds(60, startedAt, at(58))).toBe(60);
    // 但漂移容忍是有界的，不能成为刷分缺口
    expect(clampReportedSeconds(30, startedAt, at(20))).toBe(22);
  });

  it("never returns a negative value on clock skew or absurd input", () => {
    expect(clampReportedSeconds(50, startedAt, at(-999))).toBe(0);
    expect(clampReportedSeconds(-5, startedAt, at(100))).toBe(0);
  });
});
