import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { Outlet, Route, Routes, useLocation } from "react-router";
import { Toaster } from "sonner";
import { AppShell, RequireAuth } from "@/components/AppShell";
import Home from "@/pages/Home";
import { postCoplayAttribution } from "@/lib/coplay-client";
import { captureRefFromUrl } from "@/lib/session";

const Login = lazy(() => import("@/pages/Login"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const Discover = lazy(() => import("@/pages/Discover"));
const CoplayHub = lazy(() => import("@/pages/CoplayHub"));
const Series = lazy(() => import("@/pages/Series"));
const GameDetail = lazy(() => import("@/pages/GameDetail"));
const Play = lazy(() => import("@/pages/Play"));
const Library = lazy(() => import("@/pages/Library"));
const Brand = lazy(() => import("@/pages/Brand"));
const StudioDashboard = lazy(() => import("@/pages/studio/Dashboard"));
const GameEditor = lazy(() => import("@/pages/studio/GameEditor"));
const SeriesManager = lazy(() => import("@/pages/studio/SeriesManager"));
const ContentManager = lazy(() => import("@/pages/studio/ContentManager"));
const Analytics = lazy(() => import("@/pages/studio/Analytics"));
const Collaborations = lazy(() => import("@/pages/studio/Collaborations"));
const BusinessDashboard = lazy(() => import("@/pages/studio/BusinessDashboard"));
const RevenueStudio = lazy(() => import("@/pages/studio/RevenueStudio"));
const InteractionsStudio = lazy(() => import("@/pages/studio/InteractionsStudio"));
const Rewards = lazy(() => import("@/pages/Rewards"));
const Interactions = lazy(() => import("@/pages/Interactions"));
const Community = lazy(() => import("@/pages/Community"));
const Ops = lazy(() => import("@/pages/Ops"));

function deferred(node: ReactNode) {
  return (
    <Suspense
      fallback={
        <div className="page-wrap py-20">
          <div className="h-1 w-36 animate-pulse rounded-full bg-[#D96B27]" />
          <p className="mono mt-4 text-xs text-[#6E6F76]">
            LOADING / 正在载入 源创 · ArkheCoplay 工作区
          </p>
        </div>
      }
    >
      {node}
    </Suspense>
  );
}

function RefAttributionBridge() {
  const location = useLocation();
  const reportedRef = useRef<string | null>(null);

  useEffect(() => {
    const captured = captureRefFromUrl(location.search);
    if (!captured) return;
    const dedupeKey = `${captured.ref}:${captured.source}`;
    if (reportedRef.current === dedupeKey) return;
    reportedRef.current = dedupeKey;
    void postCoplayAttribution({
      ref: captured.ref,
      source: captured.source,
    }).catch(() => undefined);
  }, [location.search]);

  return null;
}

export default function App() {
  return (
    <>
      <RefAttributionBridge />
      <Routes>
        <Route path="/login" element={deferred(<Login />)} />
        <Route path="/" element={<Home />} />
        <Route
          element={
            <AppShell>
              <Outlet />
            </AppShell>
          }
        >
          <Route path="/coplay" element={deferred(<CoplayHub />)} />
          <Route path="/discover" element={deferred(<Discover />)} />
          <Route path="/series" element={deferred(<Series />)} />
          <Route path="/game/:slug" element={deferred(<GameDetail />)} />
          <Route path="/play/:slug" element={deferred(<Play />)} />
          <Route path="/brand" element={deferred(<Brand />)} />
          <Route path="/library" element={<RequireAuth>{deferred(<Library />)}</RequireAuth>} />
          <Route path="/rewards" element={<RequireAuth>{deferred(<Rewards />)}</RequireAuth>} />
          <Route path="/interactions" element={<RequireAuth>{deferred(<Interactions />)}</RequireAuth>} />
          <Route path="/community/:targetType/:targetId" element={deferred(<Community />)} />
          <Route path="/studio" element={<RequireAuth>{deferred(<StudioDashboard />)}</RequireAuth>} />
          <Route path="/studio/games/:id" element={<RequireAuth>{deferred(<GameEditor />)}</RequireAuth>} />
          <Route path="/studio/series" element={<RequireAuth>{deferred(<SeriesManager />)}</RequireAuth>} />
          <Route path="/studio/content" element={<RequireAuth>{deferred(<ContentManager />)}</RequireAuth>} />
          <Route path="/studio/analytics" element={<RequireAuth>{deferred(<Analytics />)}</RequireAuth>} />
          <Route path="/studio/business" element={<RequireAuth>{deferred(<BusinessDashboard />)}</RequireAuth>} />
          <Route path="/studio/revenue" element={<RequireAuth>{deferred(<RevenueStudio />)}</RequireAuth>} />
          <Route path="/studio/interactions" element={<RequireAuth>{deferred(<InteractionsStudio />)}</RequireAuth>} />
          <Route path="/studio/collaborations" element={<RequireAuth>{deferred(<Collaborations />)}</RequireAuth>} />
          <Route path="/ops" element={<RequireAuth admin>{deferred(<Ops />)}</RequireAuth>} />
          <Route path="*" element={deferred(<NotFound />)} />
        </Route>
      </Routes>
      <Toaster
        theme="light"
        position="top-right"
        richColors
        closeButton
        toastOptions={{
          style: {
            borderRadius: "10px",
            background: "#FFFFFF",
            border: "1px solid #E3DDD3",
            color: "#16161A",
            boxShadow: "0 10px 28px rgba(22, 22, 26, 0.08)",
          },
        }}
      />
    </>
  );
}
