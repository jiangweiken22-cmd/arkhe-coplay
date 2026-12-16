import { describe, expect, it } from "vitest";
import { runtimeRequestedPath } from "../../api/routes/runtime";

describe("V5 运行包嵌套资源路径", () => {
  it("入口请求使用清单入口", () => {
    expect(runtimeRequestedPath("/api/runtime/42", "42", "index.html")).toBe("index.html");
    expect(runtimeRequestedPath("/api/runtime/42/", "42", "index.html")).toBe("index.html");
  });

  it("保留单层与多层资源相对路径", () => {
    expect(runtimeRequestedPath("/api/runtime/42/index.css", "42", "index.html")).toBe("index.css");
    expect(runtimeRequestedPath("/api/runtime/42/build/clumsy-min.js", "42", "index.html")).toBe("build/clumsy-min.js");
    expect(runtimeRequestedPath("/api/runtime/42/data/img/bg.png", "42", "index.html")).toBe("data/img/bg.png");
  });

  it("解码合法资源文件名并拒绝错误编码", () => {
    expect(runtimeRequestedPath("/api/runtime/42/data/My%20Game.js", "42", "index.html")).toBe("data/My Game.js");
    expect(runtimeRequestedPath("/api/runtime/42/data/%E0%A4%A", "42", "index.html")).toBe("");
    expect(runtimeRequestedPath("/another/base/42/data/a.js", "42", "index.html")).toBe("");
  });
});
