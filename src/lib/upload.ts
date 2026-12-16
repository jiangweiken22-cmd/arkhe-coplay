export type UploadKind = "package" | "cover" | "content" | "agreement";

export async function uploadAsset(input: {
  file: File;
  kind: UploadKind;
  gameId?: number;
  seriesId?: number;
  version?: string;
  changelog?: string;
}) {
  const body = new FormData();
  body.append("file", input.file);
  body.append("kind", input.kind);
  if (input.gameId) body.append("gameId", String(input.gameId));
  if (input.seriesId) body.append("seriesId", String(input.seriesId));
  if (input.version) body.append("version", input.version);
  if (input.changelog) body.append("changelog", input.changelog);
  const response = await fetch("/api/uploads", { method: "POST", body, credentials: "include" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `上传失败（${response.status}）`);
  const asset = data.asset ?? data;
  return { key: asset.key, fileName: asset.fileName, size: asset.size, versionId: asset.id, entryPath: asset.entryFile } as { key: string; fileName: string; size: number; versionId?: number; entryPath?: string };
}
