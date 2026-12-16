import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DEFAULT_APP_SECRET } from "./env";

export type ReviewStatus = "active";
export type StorageDriverKind = "local_fs" | "s3" | "gateway";

export interface UploadFileInput {
  fileContent: Uint8Array | string;
  fileName: string;
  contentType?: string;
  /** When true, store under exact `fileName` key without random 8-hex suffix. */
  exactKey?: boolean;
}

export interface UploadResult {
  key: string;
  fileName: string;
  size: number;
  contentType: string;
  etag?: string;
  reviewStatus: ReviewStatus;
}

export interface FileMeta {
  key: string;
  fileName?: string;
  size: number;
  contentType: string;
  etag?: string;
  lastModified?: string;
  reviewStatus: ReviewStatus;
}

export interface ListFilesInput {
  prefix?: string;
  delimiter?: "/" | "";
  maxKeys?: number;
  pageToken?: string;
}

export interface ListFilesResult {
  folders: string[];
  objects: FileMeta[];
  nextPageToken?: string;
}

export interface PresignedUrlResult {
  key: string;
  url: string;
  expireTime?: string;
}

export interface PresignedUploadUrlResult {
  key: string;
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  expireTime: string;
}

export interface DeleteFilesResult {
  deleted: string[];
  failed: { key: string; message: string }[];
}

export type StorageErrorCode =
  | "STORAGE_NOT_PROVISIONED"
  | "STORAGE_QUOTA_EXCEEDED"
  | "STORAGE_REVIEW_REJECTED"
  | "STORAGE_OBJECT_NOT_FOUND"
  | "STORAGE_FILE_TOO_LARGE"
  | "STORAGE_INVALID_INPUT"
  | "STORAGE_FORBIDDEN"
  | "STORAGE_RESOURCE_FROZEN"
  | "STORAGE_RATE_LIMITED"
  | "STORAGE_UPSTREAM_ERROR";

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly retryable: boolean;

  constructor(code: StorageErrorCode, message: string, retryable: boolean) {
    super(message);
    this.name = "StorageError";
    this.code = code;
    this.retryable = retryable;
  }
}

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100MB
const MAX_LIST_PAGE_SIZE = 100;
const MAX_PRESIGNED_KEYS = 100;
const MAX_DELETE_KEYS = 100;
const KEY_MAX_BYTES = 512;
const PREFIX_MAX_BYTES = 512;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".pdf": "application/pdf",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".eot": "application/vnd.ms-fontobject",
  ".xml": "application/xml",
  ".zip": "application/zip",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

export function assertValidStorageKey(key: string, label = "fileName"): void {
  const bytes = new TextEncoder().encode(key).length;
  if (!key || bytes > KEY_MAX_BYTES) {
    throw new StorageError(
      "STORAGE_INVALID_INPUT",
      `${label} 为空或超过 ${KEY_MAX_BYTES} 字节`,
      false,
    );
  }
  if (key.startsWith("/") || key.includes("//") || key.includes("\\")) {
    throw new StorageError(
      "STORAGE_INVALID_INPUT",
      `${label} 不能以 / 开头，且不能包含 // 或 \\`,
      false,
    );
  }
  const segments = key.split("/");
  if (segments.includes("..") || segments.includes(".")) {
    throw new StorageError(
      "STORAGE_INVALID_INPUT",
      `${label} 不能包含 . 或 .. 路径段`,
      false,
    );
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(key)) {
    throw new StorageError("STORAGE_INVALID_INPUT", `${label} 不能包含控制字符`, false);
  }
}

function assertValidPrefix(prefix: string): void {
  if (!prefix) return;
  if (new TextEncoder().encode(prefix).length > PREFIX_MAX_BYTES) {
    throw new StorageError(
      "STORAGE_INVALID_INPUT",
      `prefix 超过 ${PREFIX_MAX_BYTES} 字节`,
      false,
    );
  }
  const trimmed = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  if (trimmed) assertValidStorageKey(trimmed, "prefix");
}

export function guessContentType(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  if (dot < 0) return "application/octet-stream";
  return MIME_BY_EXT[fileName.slice(dot).toLowerCase()] ?? "application/octet-stream";
}

function toBody(content: Uint8Array | string): { body: Uint8Array; size: number } {
  const body = typeof content === "string" ? new TextEncoder().encode(content) : content;
  if (body.byteLength === 0) {
    throw new StorageError("STORAGE_INVALID_INPUT", "文件内容为空", false);
  }
  if (body.byteLength > MAX_UPLOAD_BYTES) {
    throw new StorageError(
      "STORAGE_FILE_TOO_LARGE",
      `文件 ${(body.byteLength / 1024 / 1024).toFixed(1)}MB 超过 100MB 上限`,
      false,
    );
  }
  return { body, size: body.byteLength };
}

function lastSegment(key: string): string {
  const idx = key.lastIndexOf("/");
  return idx < 0 ? key : key.slice(idx + 1);
}

export function encodeObjectKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

function randomSuffix8(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function uniqueStorageKey(fileName: string): string {
  const slash = fileName.lastIndexOf("/");
  const dir = slash < 0 ? "" : fileName.slice(0, slash + 1);
  const base = slash < 0 ? fileName : fileName.slice(slash + 1);
  const dot = base.lastIndexOf(".");
  const suffix = randomSuffix8();
  if (dot <= 0) return `${dir}${base}-${suffix}`;
  return `${dir}${base.slice(0, dot)}-${suffix}${base.slice(dot)}`;
}

function computeEtag(bytes: Uint8Array): string {
  return `"${createHash("sha256").update(bytes).digest("hex").slice(0, 32)}"`;
}

function signingSecret(): string {
  return process.env.APP_SECRET || DEFAULT_APP_SECRET;
}

export function signLocalStoragePayload(payload: string): string {
  return createHmac("sha256", signingSecret()).update(payload).digest("hex");
}

export function verifyLocalStorageSignature(
  payload: string,
  providedSig: string,
  expEpochSec: number,
): boolean {
  if (!Number.isFinite(expEpochSec) || expEpochSec < Math.floor(Date.now() / 1000)) {
    return false;
  }
  if (!providedSig || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return false;
  }
  const expected = Buffer.from(signLocalStoragePayload(payload), "hex");
  const actual = Buffer.from(providedSig, "hex");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function resolveLocalStorageRoot(customDir?: string): string {
  const raw = customDir ?? process.env.STORAGE_LOCAL_DIR ?? "./data/storage";
  return path.resolve(process.cwd(), raw);
}

export function resolveLocalStorageFilePath(key: string, customRoot?: string): string {
  assertValidStorageKey(key, "key");
  const root = customRoot ? path.resolve(customRoot) : resolveLocalStorageRoot();
  const fullPath = path.resolve(root, ...key.split("/"));
  if (fullPath !== root && !fullPath.startsWith(root + path.sep)) {
    throw new StorageError("STORAGE_FORBIDDEN", "非法存储路径（检测到路径穿越）", false);
  }
  return fullPath;
}

async function assertNoSymlinkChain(root: string, targetPath: string): Promise<void> {
  const rel = path.relative(root, targetPath);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new StorageError("STORAGE_FORBIDDEN", "非法存储路径", false);
  }
  let current = root;
  for (const part of rel.split(path.sep)) {
    current = path.join(current, part);
    try {
      const lst = await fsp.lstat(current);
      if (lst.isSymbolicLink()) {
        throw new StorageError("STORAGE_FORBIDDEN", "禁止通过符号链接访问存储文件", false);
      }
    } catch (err) {
      if (err instanceof StorageError) throw err;
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
      throw err;
    }
  }
}

interface S3DriverOptions {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
  publicBaseUrl?: string;
  presignTtlSec: number;
}

export interface StorageOptions {
  driver?: "LOCAL_FS" | "local" | "local_fs" | "s3" | "gateway";
  localDir?: string;
  publicBaseUrl?: string;
  presignTtlSec?: number;
  s3?: Partial<S3DriverOptions>;
  /** Legacy/remote gateway options (kept for unit-test compatibility). */
  baseUrl?: string;
  apiKey?: string;
  resourceId?: string;
}

type FetchBodyInit = NonNullable<RequestInit["body"]>;
function asFetchBody(body: Uint8Array): FetchBodyInit {
  return body as unknown as FetchBodyInit;
}

interface ErrorBody {
  code?: string;
  message?: string;
  error?: { code?: string; message?: string };
}

function connectErrorToCode(httpStatus: number): StorageErrorCode {
  switch (httpStatus) {
    case 400:
      return "STORAGE_INVALID_INPUT";
    case 401:
      return "STORAGE_NOT_PROVISIONED";
    case 403:
      return "STORAGE_FORBIDDEN";
    case 404:
      return "STORAGE_OBJECT_NOT_FOUND";
    case 409:
      return "STORAGE_RESOURCE_FROZEN";
    case 413:
      return "STORAGE_FILE_TOO_LARGE";
    case 429:
      return "STORAGE_RATE_LIMITED";
    default:
      return "STORAGE_UPSTREAM_ERROR";
  }
}

export class Storage {
  readonly driverKind: StorageDriverKind;
  private readonly localRoot: string;
  private readonly publicBaseUrl: string;
  private readonly presignTtlSec: number;
  private readonly s3Client?: S3Client;
  private readonly s3Bucket?: string;
  private readonly s3PublicBaseUrl?: string;
  private readonly gatewayBaseUrl?: string;
  private readonly gatewayApiKey?: string;
  private readonly gatewayResourceId?: string;

  constructor(opts?: StorageOptions) {
    this.presignTtlSec = Math.max(
      60,
      Number(opts?.presignTtlSec ?? process.env.STORAGE_PRESIGN_TTL_SEC ?? 3600),
    );
    this.publicBaseUrl = (
      opts?.publicBaseUrl ??
      process.env.STORAGE_PUBLIC_BASE_URL ??
      ""
    ).replace(/\/+$/, "");
    this.localRoot = resolveLocalStorageRoot(opts?.localDir);

    if (opts?.baseUrl || opts?.apiKey || opts?.resourceId) {
      if (!opts.baseUrl || !opts.apiKey || !opts.resourceId) {
        throw new StorageError(
          "STORAGE_NOT_PROVISIONED",
          "远端网关模式缺少 baseUrl / apiKey / resourceId",
          false,
        );
      }
      const normalized = opts.baseUrl.replace(/\/+$/, "");
      if (!/^https?:\/\//i.test(normalized)) {
        throw new StorageError(
          "STORAGE_NOT_PROVISIONED",
          "baseUrl 必须是绝对 HTTP(S) URL",
          false,
        );
      }
      this.driverKind = "gateway";
      this.gatewayBaseUrl = normalized;
      this.gatewayApiKey = opts.apiKey;
      this.gatewayResourceId = opts.resourceId;
      return;
    }

    const rawDriver = (opts?.driver ?? process.env.STORAGE_DRIVER ?? "LOCAL_FS")
      .trim()
      .toLowerCase();

    if (rawDriver === "s3" || rawDriver === "r2" || rawDriver === "cos") {
      const bucket = opts?.s3?.bucket ?? process.env.S3_BUCKET ?? "";
      const region = opts?.s3?.region ?? process.env.S3_REGION ?? "auto";
      const endpoint = opts?.s3?.endpoint ?? process.env.S3_ENDPOINT;
      const accessKeyId = opts?.s3?.accessKeyId ?? process.env.S3_ACCESS_KEY_ID;
      const secretAccessKey =
        opts?.s3?.secretAccessKey ?? process.env.S3_SECRET_ACCESS_KEY;
      const forcePathStyle =
        opts?.s3?.forcePathStyle ??
        process.env.S3_FORCE_PATH_STYLE === "true";
      if (!bucket) {
        throw new StorageError(
          "STORAGE_NOT_PROVISIONED",
          "STORAGE_DRIVER=s3 但未配置 S3_BUCKET",
          false,
        );
      }
      this.driverKind = "s3";
      this.s3Bucket = bucket;
      this.s3PublicBaseUrl = (
        opts?.s3?.publicBaseUrl ??
        process.env.S3_PUBLIC_BASE_URL ??
        ""
      ).replace(/\/+$/, "");
      this.s3Client = new S3Client({
        region,
        ...(endpoint ? { endpoint } : {}),
        forcePathStyle,
        ...(accessKeyId && secretAccessKey
          ? { credentials: { accessKeyId, secretAccessKey } }
          : {}),
      });
      return;
    }

    // Default: LOCAL_FS
    this.driverKind = "local_fs";
    fs.mkdirSync(this.localRoot, { recursive: true });
  }

  async uploadFile(input: UploadFileInput): Promise<UploadResult> {
    assertValidStorageKey(input.fileName, "fileName");
    const { body, size } = toBody(input.fileContent);
    const contentType = input.contentType ?? guessContentType(input.fileName);
    const key = input.exactKey ? input.fileName : uniqueStorageKey(input.fileName);
    if (new TextEncoder().encode(key).length > KEY_MAX_BYTES) {
      throw new StorageError(
        "STORAGE_INVALID_INPUT",
        `生成后的 key 超过 ${KEY_MAX_BYTES} 字节，请缩短 fileName`,
        false,
      );
    }

    if (this.driverKind === "gateway") {
      const res = await this.gatewayRequest(
        `/oss/${this.gatewayResourceId}/${encodeObjectKey(key)}`,
        { method: "PUT", body, contentType, contentLength: size },
      );
      const data = (await res.json()) as {
        key?: string;
        fileName?: string;
        sizeBytes?: number | string;
        contentType?: string;
        etag?: string;
      };
      return {
        key: data.key || key,
        fileName: data.fileName ?? lastSegment(key),
        size: Number(data.sizeBytes ?? size) || size,
        contentType: data.contentType || contentType,
        etag: data.etag,
        reviewStatus: "active",
      };
    }

    if (this.driverKind === "s3") {
      const etag = computeEtag(body);
      await this.s3Client!.send(
        new PutObjectCommand({
          Bucket: this.s3Bucket!,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: size,
        }),
      );
      return {
        key,
        fileName: lastSegment(key),
        size,
        contentType,
        etag,
        reviewStatus: "active",
      };
    }

    return this.writeLocalObject(key, body, contentType);
  }

  async writeLocalObject(
    key: string,
    body: Uint8Array,
    contentType?: string,
  ): Promise<UploadResult> {
    const { body: checked, size } = toBody(body);
    const fullPath = resolveLocalStorageFilePath(key, this.localRoot);
    await assertNoSymlinkChain(this.localRoot, fullPath);
    const dir = path.dirname(fullPath);
    await fsp.mkdir(dir, { recursive: true });
    const tmpPath = `${fullPath}.tmp-${randomSuffix8()}`;
    await fsp.writeFile(tmpPath, checked);
    await fsp.rename(tmpPath, fullPath);
    const resolvedType = contentType ?? guessContentType(key);
    return {
      key,
      fileName: lastSegment(key),
      size,
      contentType: resolvedType,
      etag: computeEtag(checked),
      reviewStatus: "active",
    };
  }

  async readFile(input: { fileKey: string }): Promise<Uint8Array> {
    assertValidStorageKey(input.fileKey, "key");

    if (this.driverKind === "gateway") {
      return this.readGatewayFileWithRetry(input.fileKey);
    }

    if (this.driverKind === "s3") {
      try {
        const out = await this.s3Client!.send(
          new GetObjectCommand({ Bucket: this.s3Bucket!, Key: input.fileKey }),
        );
        if (!out.Body) {
          throw new StorageError(
            "STORAGE_OBJECT_NOT_FOUND",
            `对象不存在：${input.fileKey}`,
            false,
          );
        }
        return await out.Body.transformToByteArray();
      } catch (err) {
        if (err instanceof StorageError) throw err;
        const name = (err as { name?: string })?.name;
        if (name === "NoSuchKey" || name === "NotFound") {
          throw new StorageError(
            "STORAGE_OBJECT_NOT_FOUND",
            `对象不存在：${input.fileKey}`,
            false,
          );
        }
        throw new StorageError(
          "STORAGE_UPSTREAM_ERROR",
          `S3 读取失败：${err instanceof Error ? err.message : String(err)}`,
          true,
        );
      }
    }

    const fullPath = resolveLocalStorageFilePath(input.fileKey, this.localRoot);
    await assertNoSymlinkChain(this.localRoot, fullPath);
    try {
      const lst = await fsp.lstat(fullPath);
      if (lst.isSymbolicLink() || !lst.isFile()) {
        throw new StorageError("STORAGE_FORBIDDEN", "非法存储对象类型", false);
      }
      const buf = await fsp.readFile(fullPath);
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    } catch (err) {
      if (err instanceof StorageError) throw err;
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        throw new StorageError(
          "STORAGE_OBJECT_NOT_FOUND",
          `本地存储对象不存在：${input.fileKey}`,
          false,
        );
      }
      throw new StorageError(
        "STORAGE_UPSTREAM_ERROR",
        `本地存储读取失败：${err instanceof Error ? err.message : String(err)}`,
        false,
      );
    }
  }

  async getPresignedUrl(input: {
    key: string;
    download?: boolean;
  }): Promise<PresignedUrlResult> {
    assertValidStorageKey(input.key, "key");

    if (this.driverKind === "gateway") {
      const res = await this.gatewayRequest(
        `/oss/${this.gatewayResourceId}/${encodeObjectKey(input.key)}?presign=${input.download ? "true" : "false"}`,
        { method: "GET" },
      );
      const data = (await res.json()) as {
        key?: string;
        url?: string;
        expire_time?: string;
      };
      if (!data.url) {
        throw new StorageError(
          "STORAGE_UPSTREAM_ERROR",
          `未返回 key ${input.key} 的签名 URL`,
          true,
        );
      }
      return { key: data.key ?? input.key, url: data.url, expireTime: data.expire_time };
    }

    const exp = Math.floor(Date.now() / 1000) + this.presignTtlSec;
    const expireTime = new Date(exp * 1000).toISOString();

    if (this.driverKind === "s3") {
      if (this.s3PublicBaseUrl && !input.download) {
        return {
          key: input.key,
          url: `${this.s3PublicBaseUrl}/${encodeObjectKey(input.key)}`,
          expireTime,
        };
      }
      const command = new GetObjectCommand({
        Bucket: this.s3Bucket!,
        Key: input.key,
        ...(input.download
          ? {
              ResponseContentDisposition: `attachment; filename="${encodeURIComponent(lastSegment(input.key))}"`,
            }
          : {}),
      });
      const url = await getSignedUrl(this.s3Client!, command, {
        expiresIn: this.presignTtlSec,
      });
      return { key: input.key, url, expireTime };
    }

    const dlFlag = input.download ? "1" : "0";
    const sig = signLocalStoragePayload(`GET\n${input.key}\n${exp}\n${dlFlag}`);
    const query = new URLSearchParams({ exp: String(exp), sig });
    if (input.download) query.set("download", "1");
    const url = `${this.publicBaseUrl}/api/storage/object/${encodeObjectKey(input.key)}?${query.toString()}`;
    return { key: input.key, url, expireTime };
  }

  async getPresignedUrls(input: {
    keys: string[];
    download?: boolean;
  }): Promise<{
    urls: PresignedUrlResult[];
    failures: { key: string; message: string }[];
  }> {
    if (!input.keys.length || input.keys.length > MAX_PRESIGNED_KEYS) {
      throw new StorageError(
        "STORAGE_INVALID_INPUT",
        `keys 数量须为 1-${MAX_PRESIGNED_KEYS}`,
        false,
      );
    }
    for (const key of input.keys) assertValidStorageKey(key, "key");

    if (this.driverKind === "gateway") {
      const res = await this.gatewayRequest(
        `/oss/${this.gatewayResourceId}?presign`,
        {
          method: "POST",
          json: { keys: input.keys, download: input.download ?? false },
        },
      );
      const data = (await res.json()) as {
        urls?: { key?: string; url?: string; expire_time?: string }[];
        failures?: { key?: string; reason?: string }[];
      };
      return {
        urls: (data.urls ?? [])
          .filter((u): u is { key: string; url: string; expire_time?: string } =>
            Boolean(u.key && u.url),
          )
          .map((u) => ({ key: u.key, url: u.url, expireTime: u.expire_time })),
        failures: (data.failures ?? []).map((f) => ({
          key: f.key ?? "",
          message: f.reason ?? "unknown",
        })),
      };
    }

    const urls: PresignedUrlResult[] = [];
    const failures: { key: string; message: string }[] = [];
    for (const key of input.keys) {
      try {
        urls.push(await this.getPresignedUrl({ key, download: input.download }));
      } catch (err) {
        failures.push({
          key,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return { urls, failures };
  }

  async createPresignedUploadUrl(input: {
    fileName: string;
    contentType?: string;
    exactKey?: boolean;
  }): Promise<PresignedUploadUrlResult> {
    assertValidStorageKey(input.fileName, "fileName");
    const key = input.exactKey ? input.fileName : uniqueStorageKey(input.fileName);
    if (new TextEncoder().encode(key).length > KEY_MAX_BYTES) {
      throw new StorageError(
        "STORAGE_INVALID_INPUT",
        `生成后的 key 超过 ${KEY_MAX_BYTES} 字节`,
        false,
      );
    }
    const contentType = input.contentType ?? guessContentType(input.fileName);
    const exp = Math.floor(Date.now() / 1000) + this.presignTtlSec;
    const expireTime = new Date(exp * 1000).toISOString();

    if (this.driverKind === "s3") {
      const command = new PutObjectCommand({
        Bucket: this.s3Bucket!,
        Key: key,
        ContentType: contentType,
      });
      const url = await getSignedUrl(this.s3Client!, command, {
        expiresIn: this.presignTtlSec,
      });
      return {
        key,
        url,
        method: "PUT",
        headers: { "Content-Type": contentType },
        expireTime,
      };
    }

    const sig = signLocalStoragePayload(`PUT\n${key}\n${exp}\n${contentType}`);
    const query = new URLSearchParams({
      exp: String(exp),
      ct: contentType,
      sig,
    });
    const url = `${this.publicBaseUrl}/api/storage/upload/${encodeObjectKey(key)}?${query.toString()}`;
    return {
      key,
      url,
      method: "PUT",
      headers: { "Content-Type": contentType },
      expireTime,
    };
  }

  async generatePresignedUrl(input: { key: string }): Promise<string> {
    return (await this.getPresignedUrl({ key: input.key })).url;
  }

  async fileExists(input: { fileKey: string }): Promise<boolean> {
    try {
      await this.headFile(input);
      return true;
    } catch (e) {
      if (e instanceof StorageError && e.code === "STORAGE_OBJECT_NOT_FOUND") {
        return false;
      }
      throw e;
    }
  }

  async headFile(input: { fileKey: string }): Promise<FileMeta> {
    assertValidStorageKey(input.fileKey, "key");

    if (this.driverKind === "gateway") {
      const res = await this.gatewayRequest(
        `/oss/${this.gatewayResourceId}/${encodeObjectKey(input.fileKey)}`,
        { method: "HEAD" },
      );
      return {
        key: input.fileKey,
        fileName: lastSegment(input.fileKey),
        size: Number(res.headers.get("x-oss-size-bytes") ?? 0),
        contentType: res.headers.get("content-type") || "application/octet-stream",
        etag: res.headers.get("etag") || undefined,
        lastModified: res.headers.get("last-modified") || undefined,
        reviewStatus: "active",
      };
    }

    if (this.driverKind === "s3") {
      try {
        const out = await this.s3Client!.send(
          new HeadObjectCommand({ Bucket: this.s3Bucket!, Key: input.fileKey }),
        );
        return {
          key: input.fileKey,
          fileName: lastSegment(input.fileKey),
          size: Number(out.ContentLength ?? 0),
          contentType: out.ContentType || guessContentType(input.fileKey),
          etag: out.ETag,
          lastModified: out.LastModified?.toISOString(),
          reviewStatus: "active",
        };
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name === "NotFound" || name === "NoSuchKey") {
          throw new StorageError(
            "STORAGE_OBJECT_NOT_FOUND",
            `对象不存在：${input.fileKey}`,
            false,
          );
        }
        throw new StorageError(
          "STORAGE_UPSTREAM_ERROR",
          `S3 元数据读取失败：${err instanceof Error ? err.message : String(err)}`,
          true,
        );
      }
    }

    const fullPath = resolveLocalStorageFilePath(input.fileKey, this.localRoot);
    await assertNoSymlinkChain(this.localRoot, fullPath);
    try {
      const lst = await fsp.lstat(fullPath);
      if (lst.isSymbolicLink() || !lst.isFile()) {
        throw new StorageError("STORAGE_FORBIDDEN", "非法存储对象类型", false);
      }
      return {
        key: input.fileKey,
        fileName: lastSegment(input.fileKey),
        size: lst.size,
        contentType: guessContentType(input.fileKey),
        lastModified: lst.mtime.toISOString(),
        reviewStatus: "active",
      };
    } catch (err) {
      if (err instanceof StorageError) throw err;
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        throw new StorageError(
          "STORAGE_OBJECT_NOT_FOUND",
          `对象不存在：${input.fileKey}`,
          false,
        );
      }
      throw new StorageError(
        "STORAGE_UPSTREAM_ERROR",
        `本地元数据读取失败：${err instanceof Error ? err.message : String(err)}`,
        false,
      );
    }
  }

  async listFiles(input: ListFilesInput = {}): Promise<ListFilesResult> {
    const prefix = input.prefix ?? "";
    assertValidPrefix(prefix);
    const delimiter = input.delimiter ?? "/";
    const maxKeys = Math.min(input.maxKeys ?? MAX_LIST_PAGE_SIZE, MAX_LIST_PAGE_SIZE);

    if (this.driverKind === "s3") {
      const out = await this.s3Client!.send(
        new ListObjectsV2Command({
          Bucket: this.s3Bucket!,
          Prefix: prefix || undefined,
          Delimiter: delimiter || undefined,
          MaxKeys: maxKeys,
          ContinuationToken: input.pageToken,
        }),
      );
      return {
        folders: (out.CommonPrefixes ?? [])
          .map((p) => p.Prefix ?? "")
          .filter(Boolean),
        objects: (out.Contents ?? [])
          .filter((item): item is { Key: string } & typeof item => Boolean(item.Key))
          .map((item) => ({
            key: item.Key,
            fileName: lastSegment(item.Key),
            size: Number(item.Size ?? 0),
            contentType: guessContentType(item.Key),
            etag: item.ETag,
            lastModified: item.LastModified?.toISOString(),
            reviewStatus: "active" as const,
          })),
        nextPageToken: out.NextContinuationToken,
      };
    }

    const allKeys: FileMeta[] = [];
    const walk = async (dir: string): Promise<void> => {
      let entries: fs.Dirent[];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.name.includes(".tmp-") || entry.isSymbolicLink()) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(this.localRoot, full).split(path.sep).join("/");
          if (!prefix || rel.startsWith(prefix)) {
            const st = await fsp.stat(full);
            allKeys.push({
              key: rel,
              fileName: entry.name,
              size: st.size,
              contentType: guessContentType(rel),
              lastModified: st.mtime.toISOString(),
              reviewStatus: "active",
            });
          }
        }
      }
    };
    await walk(this.localRoot);
    allKeys.sort((a, b) => a.key.localeCompare(b.key));

    if (delimiter === "/") {
      const folderSet = new Set<string>();
      const directObjects: FileMeta[] = [];
      for (const item of allKeys) {
        const rest = item.key.slice(prefix.length);
        const slashIdx = rest.indexOf("/");
        if (slashIdx >= 0) {
          folderSet.add(`${prefix}${rest.slice(0, slashIdx + 1)}`);
        } else {
          directObjects.push(item);
        }
      }
      return {
        folders: [...folderSet].sort(),
        objects: directObjects.slice(0, maxKeys),
      };
    }

    return {
      folders: [],
      objects: allKeys.slice(0, maxKeys),
    };
  }

  async deleteFile(input: { fileKey: string }): Promise<boolean> {
    assertValidStorageKey(input.fileKey, "key");

    if (this.driverKind === "gateway") {
      await this.gatewayRequest(
        `/oss/${this.gatewayResourceId}/${encodeObjectKey(input.fileKey)}`,
        { method: "DELETE" },
      );
      return true;
    }

    if (this.driverKind === "s3") {
      await this.s3Client!.send(
        new DeleteObjectCommand({ Bucket: this.s3Bucket!, Key: input.fileKey }),
      );
      return true;
    }

    const fullPath = resolveLocalStorageFilePath(input.fileKey, this.localRoot);
    await assertNoSymlinkChain(this.localRoot, fullPath);
    try {
      await fsp.unlink(fullPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw new StorageError(
          "STORAGE_UPSTREAM_ERROR",
          `删除本地对象失败：${err instanceof Error ? err.message : String(err)}`,
          false,
        );
      }
    }
    return true;
  }

  async deleteFiles(input: { fileKeys: string[] }): Promise<DeleteFilesResult> {
    if (!input.fileKeys.length || input.fileKeys.length > MAX_DELETE_KEYS) {
      throw new StorageError(
        "STORAGE_INVALID_INPUT",
        `fileKeys 数量须为 1-${MAX_DELETE_KEYS}`,
        false,
      );
    }
    for (const key of input.fileKeys) assertValidStorageKey(key, "key");

    if (this.driverKind === "s3") {
      const out = await this.s3Client!.send(
        new DeleteObjectsCommand({
          Bucket: this.s3Bucket!,
          Delete: { Objects: input.fileKeys.map((Key) => ({ Key })) },
        }),
      );
      const failed = (out.Errors ?? []).map((e) => ({
        key: e.Key ?? "",
        message: e.Message ?? "delete failed",
      }));
      const failedSet = new Set(failed.map((f) => f.key));
      return {
        deleted: input.fileKeys.filter((k) => !failedSet.has(k)),
        failed,
      };
    }

    const deleted: string[] = [];
    const failed: { key: string; message: string }[] = [];
    for (const key of input.fileKeys) {
      try {
        await this.deleteFile({ fileKey: key });
        deleted.push(key);
      } catch (err) {
        failed.push({
          key,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return { deleted, failed };
  }

  private async readGatewayFileWithRetry(fileKey: string): Promise<Uint8Array> {
    let lastError: StorageError | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { url } = await this.getPresignedUrl({ key: fileKey });
        let res: Response;
        try {
          res = await fetch(url);
        } catch (e) {
          throw new StorageError(
            "STORAGE_UPSTREAM_ERROR",
            `文件读取失败：${e instanceof Error ? e.message : String(e)}`,
            true,
          );
        }
        if (!res.ok) {
          throw new StorageError(
            "STORAGE_UPSTREAM_ERROR",
            `文件读取失败：HTTP ${res.status}`,
            res.status >= 500,
          );
        }
        return new Uint8Array(await res.arrayBuffer());
      } catch (error) {
        lastError =
          error instanceof StorageError
            ? error
            : new StorageError(
                "STORAGE_UPSTREAM_ERROR",
                `文件读取失败：${error instanceof Error ? error.message : String(error)}`,
                true,
              );
        if (!lastError.retryable || attempt === 2) throw lastError;
        await new Promise((resolve) => setTimeout(resolve, 150 * 3 ** attempt));
      }
    }
    throw lastError ?? new StorageError("STORAGE_UPSTREAM_ERROR", "文件读取失败", true);
  }

  private async gatewayRequest(
    reqPath: string,
    opts: {
      method: "GET" | "POST" | "PUT" | "HEAD" | "DELETE";
      json?: Record<string, unknown>;
      body?: Uint8Array;
      contentType?: string;
      contentLength?: number;
    },
  ): Promise<Response> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.gatewayApiKey}`,
    };
    let body: FetchBodyInit | undefined;
    if (opts.body !== undefined) {
      body = asFetchBody(opts.body);
      headers["Content-Type"] = opts.contentType ?? "application/octet-stream";
      headers["Content-Length"] = String(opts.contentLength ?? opts.body.byteLength);
    } else if (opts.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.json);
    }

    let res: Response;
    try {
      res = await fetch(`${this.gatewayBaseUrl}${reqPath}`, {
        method: opts.method,
        headers,
        body,
      });
    } catch (e) {
      throw new StorageError(
        "STORAGE_UPSTREAM_ERROR",
        `存储服务不可达：${e instanceof Error ? e.message : String(e)}`,
        true,
      );
    }
    if (!res.ok) {
      let parsed: ErrorBody = {};
      try {
        parsed = (await res.json()) as ErrorBody;
      } catch {
        // ignore non-json
      }
      const error = parsed.error ?? parsed;
      const code = (error.code as StorageErrorCode | undefined) ?? connectErrorToCode(res.status);
      throw new StorageError(
        code,
        error.message ?? `存储服务返回 ${res.status}`,
        code === "STORAGE_UPSTREAM_ERROR",
      );
    }
    return res;
  }
}

let _instance: Storage | undefined;
export const storage: Storage = new Proxy({} as Storage, {
  get(_target, prop) {
    _instance ??= new Storage();
    const value = Reflect.get(_instance, prop);
    return typeof value === "function" ? value.bind(_instance) : value;
  },
});
