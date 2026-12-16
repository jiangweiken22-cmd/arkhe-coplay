import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/providers/trpc";

type Outputs = inferRouterOutputs<AppRouter>;

export type CatalogGame = Outputs["catalog"]["list"][number];
export type GameDetail = Outputs["catalog"]["detail"];
export type SeriesItem = Outputs["catalog"]["series"][number];
export type HomeData = Outputs["catalog"]["home"];
export type StudioGame = Outputs["creator"]["dashboard"]["games"][number];
export type StudioSeries = Outputs["creator"]["mySeries"][number];
export type ContentRow = Outputs["creator"]["myContent"][number];
export type AnalyticsData = Outputs["creator"]["analytics"];
export type LibraryData = Outputs["player"]["library"];
export type AdminData = Outputs["admin"]["overview"];
export type Collaboration = Outputs["creator"]["collaborations"][number];
export type CreatorOrderView = Outputs["economy"]["orders"][number];
