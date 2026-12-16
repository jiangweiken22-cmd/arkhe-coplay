import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import type { CatalogGame } from "@/lib/types";
import { copyText } from "@/lib/format";
import { playSessionId, sourceFromLocation } from "@/lib/session";

export function useExperienceSession(game: CatalogGame, active = true) {
  const [launched, setLaunched] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [runtimeError, setRuntimeError] = useState(false);
  const [previousActive, setPreviousActive] = useState(active);
  if (previousActive !== active) {
    setPreviousActive(active);
    setLaunched(false);
    setLoaded(false);
    setElapsed(0);
    setCompleted(false);
    setRuntimeError(false);
  }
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
  const gameId = game.id;
  const sessionId = playSessionId(gameId);
  const isApplication = game.contentKind === "application";

  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);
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
    if (!launched || !active || runtimeError) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setElapsed(value => value + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [launched, active, runtimeError]);
  useEffect(() => {
    if (!launched || !active || runtimeError || elapsed < 1) return;
    if (elapsed === 30) trackEvent({ gameId, sessionId, source: source.current, type: "effective", durationSeconds: elapsed });
    if (elapsed % 15 === 0) sendHeartbeat({ gameId, sessionId, source: source.current, durationSeconds: elapsed }, { onError: () => undefined });
  }, [elapsed, launched, active, runtimeError, gameId, sessionId, trackEvent, sendHeartbeat]);
  useEffect(() => {
    if (!launched || !active || runtimeError) return;
    const receive = (message: MessageEvent) => {
      if (message.source !== iframeRef.current?.contentWindow) return;
      const type = message.data?.type;
      if (type !== "playseed:complete" && type !== "playseed:replay") return;
      if (type === "playseed:complete") {
        setCompleted(true);
        toast.success(isApplication ? "应用任务已完成，记录已保存" : "本局完赛，成绩已记入试玩数据");
      }
      trackEvent({ gameId, sessionId, source: source.current, type: type === "playseed:complete" ? "complete" : "replay", durationSeconds: elapsedRef.current });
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
        body: JSON.stringify({ json: { gameId, sessionId, source: source.current, type: "end", durationSeconds: elapsedRef.current } }),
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
      setLaunched(true);
    } catch (error) {
      if (activeRef.current && requestId === launchRequestRef.current) toast.error(error instanceof Error ? error.message : "体验启动失败，请重试");
    }
  }, [active, gameId, sessionId, startPending, sendStart, trackEvent]);

  const share = useCallback(async () => {
    const url = `${window.location.origin}/?project=${encodeURIComponent(game.slug)}&from=share`;
    try {
      if (navigator.share) await navigator.share({ title: game.title, text: `${game.tagline}｜Arkhe Coplay`, url });
      else { await copyText(url); toast.success("体验链接已复制"); }
      await sendEvent({ gameId, sessionId, source: source.current, type: "share", durationSeconds: elapsedRef.current });
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("分享未完成，请复制浏览器地址");
    }
  }, [game, gameId, sendEvent, sessionId]);

  const replay = useCallback(() => {
    setCompleted(false);
    setLoaded(false);
    setRuntimeError(false);
    setFrameKey(key => key + 1);
    trackEvent({ gameId, sessionId, source: source.current, type: "replay", durationSeconds: elapsedRef.current });
  }, [gameId, sessionId, trackEvent]);

  const stop = useCallback(() => {
    launchRequestRef.current += 1;
    setLaunched(false);
    setLoaded(false);
    setCompleted(false);
  }, []);

  return {
    launched, loaded, elapsed, completed, frameKey, runtimeError, iframeRef,
    startPending, launch, share, replay, stop,
    setLoaded, setRuntimeError, isApplication,
  };
}

export type ExperienceSession = ReturnType<typeof useExperienceSession>;
