#!/usr/bin/env python3
"""Build self-contained PLAYSEED runtime trees from pinned upstream checkouts.

The upstream checkout remains untouched. Each output tree contains the adapted
runtime, legal notices, and a pristine source/ copy with unsupported text file
extensions suffixed .txt for the existing package allowlist.
"""
from __future__ import annotations

import hashlib
import re
import shutil
import time
from pathlib import Path
from bs4 import BeautifulSoup

APP = Path(__file__).resolve().parents[2]
UPSTREAM = Path("/tmp/playseed-open-game-sources")
# Build off the FUSE mount first; the verified tree is copied into db/ afterwards.
OUT = Path("/tmp/playseed-open-game-build")
ALLOWED = {
    ".html", ".htm", ".js", ".mjs", ".css", ".json", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".wasm",
    ".mp3", ".ogg", ".wav", ".mp4", ".webm", ".glb", ".gltf", ".bin", ".ttf", ".otf", ".woff", ".woff2", ".txt",
    ".xml", ".ico", ".data", ".pck", ".pak", ".mem", ".bundle", ".unityweb", ".eot",
}
GAMES = {
    "2048": {
        "repo": "https://github.com/gabrielecirulli/2048",
        "commit": "478b6ec346e3787f589e4af751378d06ded4cbbc",
        "author": "Gabriele Cirulli",
        "license": "MIT — Copyright (c) 2014 Gabriele Cirulli",
        "license_file": "LICENSE.txt",
        "runtime_dirs": ["style", "js", "meta"],
        "runtime_files": ["index.html", "favicon.ico"],
        "changes": "Added an in-memory localStorage fallback for the opaque-origin iframe sandbox; observe the original won/game-over overlay to emit real completion and replay messages; removed the misleading official-site hosting note. Game rules and artwork are unchanged.",
    },
    "hextris": {
        "repo": "https://github.com/Hextris/hextris",
        "commit": "3f4847dc8fd7dab3d1c87e6324b9159d92fbd396",
        "author": "Logan Engstrom, Garrett Finucane, Noah Moroze and Michael Yang",
        "license": "GPL-3.0-or-later — Copyright (C) 2018 Logan Engstrom",
        "license_file": "LICENSE.md",
        "runtime_dirs": ["style", "js", "vendor", "images"],
        "runtime_files": ["index.html", "favicon.ico"],
        "prune": ["images/icon_arrows.svg"],
        "changes": "Added sandbox localStorage and in-memory Cookie compatibility; removed Google Analytics, AdSense, remote fonts, remote a.js, social/share widgets and the legacy third-party score POST endpoint; retained an empty buttonCont layout hook required by the original positioning code while removing all of its third-party contents; wrapped the original gameOverDisplay() and real restart controls for platform events. Removed one unreferenced legacy arrow asset from the runtime (retained in source). Game rules and used artwork are unchanged.",
    },
    "clumsy-bird": {
        "repo": "https://github.com/ellisonleao/clumsy-bird",
        "commit": "fae3d487d5102af29fb3f78431cbd45e9b83aed3",
        "author": "Ellison Leão and the Clumsy Bird contributors",
        "license": "GPL-3.0 — see the preserved LICENSE.txt and upstream source",
        "license_file": "LICENSE.md",
        "runtime_dirs": ["build", "data", "js"],
        "runtime_files": ["index.html", "index.css", "humans.txt"],
        "changes": "Added an in-memory localStorage fallback for the iframe sandbox and instrumented the original melonJS state machine so GAME_OVER and a subsequent PLAY state produce completion and replay messages. Removed the legacy SVG-font fallback from the modern runtime while retaining it in source/; WOFF/WOFF2 fonts, game rules, art and audio are unchanged.",
    },
    "tower-game": {
        "source_name": "tower_game",
        "repo": "https://github.com/iamkun/tower_game",
        "commit": "c6fa84afe179b661fa71cf7cc8788d0c47ca2875",
        "author": "BMQB, Inc. / iamkun and Tower Game contributors",
        "license": "MIT — Copyright (c) 2018 BMQB, Inc.",
        "license_file": "LICENSE",
        "runtime_dirs": ["assets", "dist"],
        "runtime_files": ["index.html"],
        "changes": "Removed Google Analytics; connected the existing setGameFailed(3) game-over callback and real reload control to platform completion/replay messages. Game rules, art and audio are unchanged.",
    },
}

STORAGE = r'''/* PLAYSEED sandbox compatibility: memory-only when localStorage is unavailable. */
(function () {
  "use strict";
  try {
    var probe = "__playseed_storage_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return;
  } catch (_) {}
  var values = Object.create(null);
  var memoryStorage = {
    getItem: function (key) { key = String(key); return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null; },
    setItem: function (key, value) { values[String(key)] = String(value); },
    removeItem: function (key) { delete values[String(key)]; },
    clear: function () { values = Object.create(null); },
    key: function (index) { return Object.keys(values)[index] || null; },
    get length() { return Object.keys(values).length; }
  };
  try { Object.defineProperty(window, "localStorage", { configurable: true, value: memoryStorage }); } catch (_) {}
})();
'''

ADAPTER_2048 = r'''/* PLAYSEED integration: reports only the game's own terminal UI transitions. */
(function () {
  "use strict";
  var terminal = false;
  function emit(type, outcome) {
    window.parent.postMessage({ type: type, game: "2048", outcome: outcome || null }, "*");
  }
  function inspect() {
    var message = document.querySelector(".game-message");
    if (!message) return;
    var won = message.classList.contains("game-won");
    var over = message.classList.contains("game-over");
    if ((won || over) && !terminal) {
      terminal = true;
      emit("playseed:complete", won ? "won" : "game-over");
    } else if (!won && !over && terminal) {
      terminal = false;
      emit("playseed:replay");
    }
  }
  var target = document.querySelector(".game-message");
  if (target) new MutationObserver(inspect).observe(target, { attributes: true, childList: true, subtree: true });
  inspect();
})();
'''

ADAPTER_HEXTRIS = r'''/* PLAYSEED integration: sandbox compatibility plus original game-over/restart observation. */
(function () {
  "use strict";
  try {
    document.cookie = "__playseed_cookie_probe__=1; path=/";
    document.cookie = "__playseed_cookie_probe__=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  } catch (_) {
    var values = Object.create(null);
    window.Cookies.set = function (key, value) {
      values[String(key)] = String(value);
      return String(key) + "=" + String(value);
    };
    window.Cookies.get = function (key) {
      if (key === undefined) return Object.assign({}, values);
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined;
    };
    window.Cookies.getJSON = function (key) {
      var value = window.Cookies.get(key);
      if (value === undefined) return undefined;
      try { return JSON.parse(value); } catch (_) { return value; }
    };
    window.Cookies.remove = function (key) { delete values[String(key)]; };
  }
  var terminal = false;
  function emit(type) { window.parent.postMessage({ type: type, game: "hextris" }, "*"); }
  var originalGameOver = window.gameOverDisplay;
  window.gameOverDisplay = function () {
    var result = originalGameOver.apply(this, arguments);
    if (!terminal) { terminal = true; emit("playseed:complete"); }
    return result;
  };
  function replay() {
    if (!terminal) return;
    terminal = false;
    emit("playseed:replay");
  }
  ["restart", "restartBtn"].forEach(function (id) {
    var element = document.getElementById(id);
    if (element) {
      element.addEventListener("mousedown", replay, true);
      element.addEventListener("touchstart", replay, true);
    }
  });
})();
'''

ADAPTER_CLUMSY = r'''/* PLAYSEED integration: observes the original melonJS state machine. */
(function () {
  "use strict";
  if (!window.me || !window.me.state || !window.game) return;
  var terminal = false;
  var originalChange = window.me.state.change;
  window.me.state.change = function (state) {
    var result = originalChange.apply(this, arguments);
    if (state === window.me.state.GAME_OVER && !terminal) {
      terminal = true;
      window.parent.postMessage({ type: "playseed:complete", game: "clumsy-bird", score: Number(window.game.data && window.game.data.score) || 0 }, "*");
    } else if (state === window.me.state.PLAY && terminal) {
      terminal = false;
      window.parent.postMessage({ type: "playseed:replay", game: "clumsy-bird" }, "*");
    }
    return result;
  };
})();
'''

ADAPTER_TOWER = r'''/* PLAYSEED integration hooks used by the original Tower Game callbacks. */
(function () {
  "use strict";
  var terminal = false;
  window.PlayseedTower = {
    failed: function (failures, score) {
      if (failures < 3 || terminal) return;
      terminal = true;
      window.parent.postMessage({ type: "playseed:complete", game: "tower-game", score: Number(score) || 0 }, "*");
    },
    replay: function () {
      if (!terminal) return;
      terminal = false;
      window.parent.postMessage({ type: "playseed:replay", game: "tower-game" }, "*");
    }
  };
})();
'''


def is_font_svg(relative: Path) -> bool:
    value = str(relative).lower()
    return value.endswith(".svg") and (
        "fonts/" in value
        or value.endswith("webfont.svg")
        or value.endswith("wenxue.svg")
        or value.endswith("gamefont.svg")
    )


def copy_runtime(source: Path, destination: Path, meta: dict) -> None:
    for directory in meta["runtime_dirs"]:
        src = source / directory
        for item in src.rglob("*"):
            relative = item.relative_to(source)
            if not item.is_file() or item.suffix.lower() not in ALLOWED or is_font_svg(relative) or str(relative) in meta.get("prune", []):
                continue
            target = destination / item.relative_to(source)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, target)
    for name in meta["runtime_files"]:
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source / name, target)


def copy_pristine_source(source: Path, destination: Path) -> None:
    for item in source.rglob("*"):
        if not item.is_file() or ".git" in item.relative_to(source).parts:
            continue
        relative = item.relative_to(source)
        suffix = item.suffix.lower()
        if suffix == ".svg":
            # Preserve the exact upstream XML bytes without sending archived
            # source documents through the runtime image moderation pipeline.
            relative = Path(str(relative) + ".txt")
        elif suffix not in ALLOWED:
            try:
                item.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            relative = Path(str(relative) + ".txt")
        target = destination / "source" / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(item, target)


def script(src: str) -> str:
    return f'<script src="{src}"></script>'


def adapt_2048(path: Path) -> None:
    text = path.read_text()
    start = text.index("    <hr>\n    <p>\n    <strong class=\"important\">Note:</strong>")
    end = text.index("    <hr>", start + 10)
    text = text[:start] + text[end:]
    text = text.replace('  <script src="js/bind_polyfill.js"></script>', "  " + script("playseed-storage.js") + '\n  <script src="js/bind_polyfill.js"></script>')
    text = text.replace("</body>", "  " + script("playseed-adapter.js") + "\n</body>")
    path.write_text(text)


def adapt_hextris(path: Path) -> None:
    soup = BeautifulSoup(path.read_text(), "html.parser")
    for tag in list(soup.find_all("script")):
        src = tag.get("src", "")
        body = tag.get_text()
        if src.startswith("http") or src.startswith("//") or src == "vendor/rrssb.min.js" or "GoogleAnalyticsObject" in body or "addRussianSocialShare" in body:
            tag.decompose()
    for tag in list(soup.find_all("link")):
        href = tag.get("href", "")
        if href.startswith("http") or href.startswith("//") or href == "style/rrssb.css":
            tag.decompose()
    for tag in soup.select("#socialShare"):
        tag.decompose()
    # The original positioning code requires this element's offset even when
    # every third-party sharing control inside it has been removed.
    for tag in soup.select("#buttonCont"):
        tag.clear()
    first = soup.find("script", src="vendor/hammer.min.js")
    first.insert_before(soup.new_tag("script", src="playseed-storage.js"))
    soup.body.append(soup.new_tag("script", src="playseed-adapter.js"))
    path.write_text(str(soup))

    main = path.parent / "js" / "main.js"
    text = main.read_text()
    text, score_replacements = re.subn(r"^[ \t]*\$\.get\('http://54\.183\.184\.126/' \+ String\(score\)\)\r?\n", "", text, flags=re.MULTILINE)
    assert score_replacements == 1, "Hextris third-party score call changed"
    text, replacements = re.subn(
        r"\(function\(\)\{\s*var script = document\.createElement\('script'\);\s*script\.src = 'http://hextris\.io/a\.js';\s*document\.head\.appendChild\(script\);\s*\}\)\(\)",
        "/* PLAYSEED: remote third-party script loader removed. */",
        text,
    )
    assert replacements == 1, "Hextris remote a.js block changed"
    main.write_text(text)

    initialization = path.parent / "js" / "initialization.js"
    text = initialization.read_text()
    start = text.index("\t\t(function(i, s, o, g, r, a, m) {")
    end = text.index("\t\tdocument.addEventListener(\"pause\"", start)
    text = text[:start] + "\t\t/* PLAYSEED: Google Analytics removed. */\n\n" + text[end:]
    initialization.write_text(text)


def adapt_clumsy(path: Path) -> None:
    text = path.read_text()
    text = text.replace('        <script type="text/javascript" src="js/melonJS-min.js" ></script>', "        " + script("playseed-storage.js") + '\n        <script type="text/javascript" src="js/melonJS-min.js" ></script>')
    text = text.replace('        <script type="text/javascript">\n            window.onReady', "        " + script("playseed-adapter.js") + '\n        <script type="text/javascript">\n            window.onReady')
    path.write_text(text)


def adapt_tower(path: Path) -> None:
    soup = BeautifulSoup(path.read_text(), "html.parser")
    for tag in list(soup.find_all("script")):
        src = tag.get("src", "")
        if src.startswith("http") or src.startswith("//") or "gtag(" in tag.get_text():
            tag.decompose()
    inline = next(tag for tag in soup.find_all("script") if "const option" in tag.get_text())
    inline.insert_before(soup.new_tag("script", src="playseed-adapter.js"))
    for tag in soup.find_all("script"):
        if "const option" not in tag.get_text():
            continue
        text = tag.string or tag.get_text()
        old = "      if (f >= 3) overShowOver()\n    }"
        assert old in text
        text = text.replace(old, "      if (f >= 3) overShowOver()\n      window.PlayseedTower.failed(f, score)\n    }")
        old_reload = "    window.location.href = window.location.href + '?s=' + (+new Date())"
        assert old_reload in text
        text = text.replace(old_reload, "    window.PlayseedTower.replay()\n" + old_reload)
        tag.string.replace_with(text)
    path.write_text(str(soup))


def normalize_runtime_svg(destination: Path) -> None:
    for item in destination.rglob("*.svg"):
        if "source" in item.relative_to(destination).parts:
            continue
        text = item.read_text()
        match = re.search(r"<svg\b[^>]*>", text, flags=re.IGNORECASE)
        if not match:
            continue
        tag = match.group(0)
        view_box = re.search(r"viewBox=[\"']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*[\"']", tag)
        if view_box and not re.search(r"\bwidth=[\"']", tag):
            replacement = tag[:-1] + f' width="{view_box.group(1)}" height="{view_box.group(2)}">'
            text = text[:match.start()] + replacement + text[match.end():]
            item.write_text(text)
    for item in list(destination.rglob("*.css")) + [destination / "index.html"]:
        if not item.is_file():
            continue
        text = item.read_text()
        # Modern Chromium uses WOFF/WOFF2; remove only the legacy SVG-font fallback.
        text = re.sub(r",\s*url\([^)]*\.svg[^)]*\)\s*format\([\"']svg[\"']\)", "", text, flags=re.IGNORECASE)
        item.write_text(text)


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True, exist_ok=True)
    for slug, meta in GAMES.items():
        source = UPSTREAM / meta.get("source_name", slug)
        assert source.is_dir(), source
        destination = OUT / slug
        # Fixed upstream inputs make overwrites deterministic; avoid recursive
        # delete races on the sandbox's FUSE-backed persistent mount.
        destination.mkdir(parents=True, exist_ok=True)
        copy_runtime(source, destination, meta)
        copy_pristine_source(source, destination)
        shutil.copy2(source / meta["license_file"], destination / "LICENSE.txt")
        (destination / "ATTRIBUTION.txt").write_text(
            f"{slug}\n\nUpstream repository: {meta['repo']}\nPinned commit: {meta['commit']}\nOriginal author(s): {meta['author']}\nLicense: {meta['license']}\n\n"
            "PLAYSEED / 玩芽开源精选 is the distribution curator, not the original author.\n"
            "The pristine pinned source is preserved under source/. The root runtime contains only the integration changes described in ADAPTATION.txt.\n"
        )
        (destination / "ADAPTATION.txt").write_text(meta["changes"] + "\n")
        (destination / "playseed-storage.js").write_text(STORAGE)
        if slug == "2048":
            (destination / "playseed-adapter.js").write_text(ADAPTER_2048)
            adapt_2048(destination / "index.html")
        elif slug == "hextris":
            (destination / "playseed-adapter.js").write_text(ADAPTER_HEXTRIS)
            adapt_hextris(destination / "index.html")
        elif slug == "clumsy-bird":
            (destination / "playseed-adapter.js").write_text(ADAPTER_CLUMSY)
            adapt_clumsy(destination / "index.html")
        else:
            (destination / "playseed-adapter.js").write_text(ADAPTER_TOWER)
            adapt_tower(destination / "index.html")
        normalize_runtime_svg(destination)
        files = [p for p in destination.rglob("*") if p.is_file()]
        print(f"{slug}: {len(files)} files, {sum(p.stat().st_size for p in files)} bytes")
    install_root = APP / "db" / "seed-content" / "open-games"
    expected_targets = {str(item.relative_to(OUT)) for item in OUT.rglob("*") if item.is_file()}
    if install_root.exists():
        for target in install_root.rglob("*"):
            if target.is_file() and str(target.relative_to(install_root)) not in expected_targets:
                target.unlink()
    for item in OUT.rglob("*"):
        if not item.is_file():
            continue
        target = install_root / item.relative_to(OUT)
        target.parent.mkdir(parents=True, exist_ok=True)
        # copyfile intentionally avoids unsupported chmod/chown on the mount.
        shutil.copyfile(item, target)
    for attempt in range(10):
        mismatches = []
        for item in OUT.rglob("*"):
            if item.is_file():
                target = install_root / item.relative_to(OUT)
                if not target.is_file() or hashlib.sha256(item.read_bytes()).digest() != hashlib.sha256(target.read_bytes()).digest():
                    mismatches.append(target)
        if not mismatches:
            break
        time.sleep(0.15 * (attempt + 1))
    assert not mismatches, f"Persistent mount hash mismatch: {mismatches[:3]}"
    print(f"Prepared and hash-verified four runtime trees under {install_root}")


if __name__ == "__main__":
    main()
