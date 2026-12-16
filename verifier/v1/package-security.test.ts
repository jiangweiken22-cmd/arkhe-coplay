import { describe, expect, it } from "vitest";
import AdmZip from "adm-zip";
import { inspectPackage } from "../../api/services/package-service";

function zipWith(entries: Array<[string, string | Buffer]>) {
  const zip = new AdmZip();
  for (const [path, content] of entries) zip.addFile(path, Buffer.isBuffer(content) ? content : Buffer.from(content));
  return zip.toBuffer();
}

function zipWithRawName(safeName: string, rawName: string) {
  const bytes = zipWith([["index.html", "<html></html>"], [safeName, "bad"]]);
  const safe = Buffer.from(safeName);
  const raw = Buffer.from(rawName);
  if (safe.length !== raw.length) throw new Error("Test names must have equal byte lengths");
  let replacements = 0;
  for (let index = 0; index <= bytes.length - safe.length; index++) {
    if (!bytes.subarray(index, index + safe.length).equals(safe)) continue;
    raw.copy(bytes, index);
    replacements++;
    index += safe.length - 1;
  }
  if (replacements < 2) throw new Error("Failed to patch local and central ZIP filenames");
  return bytes;
}

describe("游戏包安全与入口检查", () => {
  it("接受有效单 HTML 并规范为 index.html", () => {
    const result = inspectPackage(Buffer.from("<!doctype html><html><body>ok</body></html>"), "game.HTML");
    expect(result.entryFile).toBe("index.html");
    expect(result.entries).toHaveLength(1);
  });

  it("接受 ZIP 并优先选择层级最浅的入口", () => {
    const result = inspectPackage(zipWith([["assets/index.html", "<html>nested</html>"], ["index.html", "<html>root</html>"], ["assets/app.js", "console.log('ok')"]]), "game.zip");
    expect(result.entryFile).toBe("index.html");
    expect(result.entries).toHaveLength(3);
  });

  it("拒绝非 HTML 单文件", () => {
    expect(() => inspectPackage(Buffer.from("plain"), "game.txt")).toThrow("仅支持");
  });

  it("拒绝没有入口的 ZIP", () => {
    expect(() => inspectPackage(zipWith([["app.js", "alert(1)"]]), "game.zip")).toThrow("未找到 index.html");
  });

  it.each([
    ["xx/evil.js", "../evil.js"],
    ["Aabsolute.js", "/absolute.js"],
    ["folder/evil.js", "folder\\evil.js"],
    ["folder/x/evil.js", "folder/./evil.js"],
  ])("拒绝原始 ZIP 不安全路径 %s → %s", (safeName, rawName) => {
    expect(() => inspectPackage(zipWithRawName(safeName, rawName), "game.zip")).toThrow();
  });

  it("拒绝 Windows 盘符路径", () => {
    expect(() => inspectPackage(zipWith([["index.html", "<html></html>"], ["C:/evil.js", "bad"]]), "game.zip")).toThrow();
  });

  it("拒绝危险扩展名", () => {
    expect(() => inspectPackage(zipWith([["index.html", "<html></html>"], ["payload.exe", "bad"]]), "game.zip")).toThrow("不允许");
  });

  it.each(["shell.php", "backdoor.jsp", "run.sh", "trojan.exe", "library.dll"])("拒绝可执行或服务端脚本扩展名 %s", (badFile) => {
    expect(() => inspectPackage(zipWith([["index.html", "<html></html>"], [badFile, "bad"]]), "game.zip")).toThrow("不允许");
  });

  it("拒绝 ZIP 内符号链接条目", () => {
    const zip = new AdmZip();
    zip.addFile("index.html", Buffer.from("<html></html>"));
    zip.addFile("assets/link.txt", Buffer.from("/etc/passwd"));
    const linkEntry = zip.getEntry("assets/link.txt");
    if (!linkEntry) throw new Error("missing entry");
    linkEntry.header.attr = (0o120777 << 16) >>> 0;
    expect(() => inspectPackage(zip.toBuffer(), "game.zip")).toThrow("符号链接");
  });

  it("拒绝异常压缩比资源", () => {
    expect(() => inspectPackage(zipWith([["index.html", "<html></html>"], ["assets/big.bin", Buffer.alloc(2 * 1024 * 1024)]]), "game.zip")).toThrow("异常压缩比");
  });

  it("拒绝超过文件数上限的包", () => {
    const entries: Array<[string, string]> = [["index.html", "<html></html>"]];
    for (let index = 0; index < 1500; index++) entries.push([`assets/${index}.txt`, "x"]);
    expect(() => inspectPackage(zipWith(entries), "game.zip")).toThrow("文件数");
  });
});
