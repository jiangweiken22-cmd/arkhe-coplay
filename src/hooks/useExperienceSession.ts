import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { buildRefCode } from "@contracts/coplay";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import type { CatalogGame } from "@/lib/types";
import { copyText } from "@/lib/format";
import { getActiveRefCode, playSessionId, sourceFromLocation } from "@/lib/session";
import { buildFallbackAccess, useCoplayAccess, useCoplayHub } from "@/lib/coplay-client";
import { buildPromoShareUrl } from "@/lib/promo-recorder";

export type VirtualInputAction = "up" | "down" | "left" | "right" | "action" | "secondary" | "pause";

export function useExperienceSession(game: CatalogGame, active = true) {
  const [launched, setLaunched] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [runtimeError, setRuntimeError] = useState(false);
  const [paywallDismissed, setPaywallDismissed] = useState(false);
  const [previousActive, setPreviousActive] = useState(active);

  if (previousActive !== active) {
    setPreviousActive(active);
    setLaunched(false);
    setLoaded(false);
    setElapsed(0);
    setCompleted(false);
    setRuntimeError(false);
    setPaywallDismissed(false);
  }

  const { user } = useAuth();
  const userId = user?.id;
  const gameId = game.id;
  const sessionId = playSessionId(gameId);
  const isApplication = game.contentKind === "application";
  const inboundRefCode = getActiveRefCode();

  const accessQuery = useCoplayAccess(gameId, game.creatorName, active || launched, sessionId, inboundRefCode);
  const hubQuery = useCoplayHub(undefined, Boolean(user) && active);
  const hubRefCode = hubQuery.hub.mySummary.refCode;
  const access = accessQuery.access ?? buildFallbackAccess(gameId, game.creatorName);
  const freeTrialSeconds = access.freeTrialSeconds ?? 30;
  const trialBlocked = launched && !access.unlocked && elapsed >= freeTrialSeconds;
  const trialRemainingSeconds = access.unlocked ? 0 : Math.max(0, freeTrialSeconds - elapsed);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const elapsedRef = useRef(0);
  const source = useRef(sourceFromLocation());
  const activeRef = useRef(active);
  const launchRequestRef = useRef(0);
  const startSession = trpc.tracking.start.useMutation();
  const startPending = startSession.isPending;
  const sendStart = startSession.mutateAsync;
  const event = trpc.tracking.event.useMutation();
  const trackEvent = event.mutate;
  const sendEvent = event.mutateAsync;
  const heartbeat = trpc.tracking.heartbeat.useMutation();
  const sendHeartbeat = heartbeat.mutate;

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    activeRef.current = active;
    return () => {
      activeRef.current = false;
      launchRequestRef.current += 1;
    };
  }, [active]);

  useEffect(() => {
    if (!launched || !active || loaded || runtimeError) return;
    const watchdog = window.setTimeout(() => setRuntimeError(true), 20000);
    return () => window.clearTimeout(watchdog);
  }, [launched, active, loaded, runtimeError, frameKey]);

  useEffect(() => {
    if (!launched || !active || runtimeError || trialBlocked) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setElapsed((value) => value + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [launched, active, runtimeError, trialBlocked]);

  useEffect(() => {
    if (!launched || !active || runtimeError || elapsed < 1) return;
    if (elapsed === 30) {
      trackEvent({ gameId, sessionId, source: source.current, type: "effective", durationSeconds: elapsed });
    }
    if (elapsed % 15 === 0) {
      sendHeartbeat(
        { gameId, sessionId, source: source.current, durationSeconds: elapsed },
        { onError: () => undefined },
      );
    }
  }, [elapsed, launched, active, runtimeError, gameId, sessionId, trackEvent, sendHeartbeat]);

  useEffect(() => {
    if (!launched || !active || runtimeError) return;
    const receive = (message: MessageEvent) => {
      if (message.source !== iframeRef.current?.contentWindow) return;
      const type = message.data?.type;
      if (type === "arkhe:ready") {
        setLoaded(true);
        return;
      }
      const isComplete = type === "arkhe:complete" || type === "playseed:complete";
      const isReplay = type === "arkhe:replay" || type === "playseed:replay";
      if (!isComplete && !isReplay) return;
      if (isComplete) {
        setCompleted(true);
        toast.success(isApplication ? "应用任务已完成，记录已保存" : "本局完赛，成绩已记入试玩数据");
      }
      trackEvent({
        gameId,
        sessionId,
        source: source.current,
        type: isComplete ? "complete" : "replay",
        durationSeconds: elapsedRef.current,
      });
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [gameId, launched, active, runtimeError, sessionId, trackEvent, isApplication]);

  useEffect(() => {
    if (!launched || runtimeError) return;
    const finish = () => {
      void fetch("/api/trpc/tracking.event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        keepalive: true,
        body: JSON.stringify({
          json: { gameId, sessionId, source: source.current, type: "end", durationSeconds: elapsedRef.current },
        }),
      }).catch(() => undefined);
    };
    window.addEventListener("pagehide", finish);
    return () => {
      window.removeEventListener("pagehide", finish);
      finish();
    };
  }, [gameId, launched, runtimeError, sessionId]);

  const launch = useCallback(async () => {
    if (!active || startPending) return;
    const requestId = ++launchRequestRef.current;
    try {
      await sendStart({ gameId, sessionId, source: source.current });
      if (!activeRef.current || requestId !== launchRequestRef.current) {
        trackEvent({ gameId, sessionId, source: source.current, type: "end", durationSeconds: 0 });
        return;
      }
      setLoaded(false);
      setRuntimeError(false);
      setPaywallDismissed(false);
      setLaunched(true);
    } catch (error) {
      if (activeRef.current && requestId === launchRequestRef.current) {
        toast.error(error instanceof Error ? error.message : "体验启动失败，请重试");
      }
    }
  }, [active, gameId, sessionId, startPending, sendStart, trackEvent]);

  const share = useCallback(async () => {
    const myRefCode = hubRefCode ?? (userId ? buildRefCode(userId, "share") : null);
    const url = buildPromoShareUrl({
      slug: game.slug,
      from: "share",
      refCode: myRefCode,
    });
    try {
      if (navigator.share) {
        await navigator.share({ title: game.title, text: `${game.tagline}｜源创 · ArkheCoplay`, url });
      } else {
        await copyText(url);
        toast.success(
          myRefCode
            ? `体验链接已复制（已绑定 5% 带量归因码 ${myRefCode}）`
            : "体验链接已复制",
        );
      }
      await sendEvent({ gameId, sessionId, source: source.current, type: "share", durationSeconds: elapsedRef.current });
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("分享未完成，请复制浏览器地址");
    }
  }, [game, gameId, hubRefCode, sendEvent, sessionId, userId]);

  const replay = useCallback(() => {
    setCompleted(false);
    setLoaded(false);
    setRuntimeError(false);
    setFrameKey((key) => key + 1);
    trackEvent({ gameId, sessionId, source: source.current, type: "replay", durationSeconds: elapsedRef.current });
  }, [gameId, sessionId, trackEvent]);

  const stop = useCallback(() => {
    launchRequestRef.current += 1;
    setLaunched(false);
    setLoaded(false);
    setCompleted(false);
    setPaywallDismissed(false);
  }, []);

  const sendVirtualInput = useCallback((action: VirtualInputAction, pressed: boolean) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ type: "arkhe-input", action, pressed }, "*");
  }, []);

  const sendMute = useCallback((muted: boolean) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: "arkhe-mute", muted }, "*");
    } catch {
      // ignore sandbox postMessage error
    }
  }, []);

  return {
    launched,
    loaded,
    elapsed,
    completed,
    frameKey,
    runtimeError,
    iframeRef,
    startPending,
    launch,
    share,
    replay,
    stop,
    setLoaded,
    setRuntimeError,
    isApplication,
    sessionId,
    access,
    accessLoading: accessQuery.isLoading,
    refetchAccess: accessQuery.refetch,
    trialBlocked,
    trialRemainingSeconds,
    paywallDismissed,
    setPaywallDismissed,
    sendVirtualInput,
    sendMute,
  };
}

export type ExperienceSession = ReturnType<typeof useExperienceSession>;
