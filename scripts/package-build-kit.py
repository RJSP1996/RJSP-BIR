#!/usr/bin/env python3
"""
Package the RJSP BIR Windows Build Kit into a clean, safe, self-contained zip.
Strictly uses an explicit allowlist so user databases, .env secrets, and Linux
binaries are never included.
"""

from __future__ import annotations

import datetime
import json
import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "build-kit"
OUT_ZIP = OUT_DIR / "RJSP-BIR-Windows-Build-Kit.zip"
ARCHIVE_PREFIX = "RJSP-BIR-Build-Kit"

INCLUDE_FILES = [
    "BUILD_INSTALLER.bat",
    "BUILD_WINDOWS.md",
    "electron-builder.yml",
    "index.html",
    "metadata.json",
    "package.json",
    "tsconfig.json",
    "vite.config.ts",
    "server.ts",
]

INCLUDE_DIRS = [
    "build",
    "dist",
    "dist-server",
    "electron",
    "public",
    "scripts",
    "server",
    "shared",
    "src",
]

EXCLUDE_NAMES = {
    ".DS_Store",
    "Thumbs.db",
    "__pycache__",
}


def read_version() -> str:
    try:
        pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
        return str(pkg.get("version", "1.0.0"))
    except Exception:
        return "1.0.0"


def should_include(path: Path) -> bool:
    if not path.is_file():
        return False
    for part in path.relative_to(ROOT).parts:
        if part in EXCLUDE_NAMES or part.endswith(".sqlite") or part.endswith(".env"):
            return False
    return True


def write_with_crlf(zf: zipfile.ZipFile, arcname: str, data: bytes) -> None:
    text = data.decode("utf-8").replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\r\n")
    zf.writestr(arcname, text.encode("utf-8"))


def build_zip() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tmp_zip = OUT_DIR / ".RJSP-BIR-Windows-Build-Kit.zip.tmp"
    version = read_version()
    bundled_files: list[str] = []

    with zipfile.ZipFile(tmp_zip, mode="w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for rel in INCLUDE_FILES:
            src = ROOT / rel
            if not src.is_file():
                continue
            arcname = f"{ARCHIVE_PREFIX}/{rel}"
            if src.suffix.lower() == ".bat":
                write_with_crlf(zf, arcname, src.read_bytes())
            else:
                zf.write(src, arcname=arcname)
            bundled_files.append(rel)

        for folder in INCLUDE_DIRS:
            base = ROOT / folder
            if not base.is_dir():
                continue
            for root_str, dirnames, filenames in os.walk(base):
                dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDE_NAMES)
                for fname in sorted(filenames):
                    fpath = Path(root_str) / fname
                    if not should_include(fpath):
                        continue
                    rel = fpath.relative_to(ROOT).as_posix()
                    arcname = f"{ARCHIVE_PREFIX}/{rel}"
                    if fpath.suffix.lower() == ".bat":
                        write_with_crlf(zf, arcname, fpath.read_bytes())
                    else:
                        zf.write(fpath, arcname=arcname)
                    bundled_files.append(rel)

        # Guarantee Windows installer icons exist inside build/ even when build/ is gitignored
        if "build/icon.ico" not in bundled_files:
            fallback_ico = ROOT / "public" / "favicon.ico"
            if fallback_ico.is_file():
                zf.write(fallback_ico, arcname=f"{ARCHIVE_PREFIX}/build/icon.ico")
                bundled_files.append("build/icon.ico")
        for png in ("icon-32.png", "icon-128.png", "icon-256.png"):
            rel_icon = f"build/icons/{png}"
            if rel_icon not in bundled_files:
                fallback_png = ROOT / "public" / png
                if fallback_png.is_file():
                    zf.write(fallback_png, arcname=f"{ARCHIVE_PREFIX}/{rel_icon}")
                    bundled_files.append(rel_icon)

        manifest_lines = [
            "RJSP BIR — Windows Build Kit Manifest",
            f"Version: {version}",
            f"Generated (UTC): {datetime.datetime.now(datetime.timezone.utc).isoformat()}",
            "Author: RJSP (Rodney Jan S. Parian)",
            "",
            "HOW TO BUILD THE WINDOWS INSTALLER (.exe):",
            "1. Extract this zip archive completely to a Windows folder.",
            "2. Double-click BUILD_INSTALLER.bat (or run scripts\\build-win.bat).",
            "3. Wait for the build script to finish.",
            "4. Find the standalone installer at: release\\RJSP-BIR-Setup-" + version + ".exe",
            "",
            "NOTE ON WINDOWS RUNTIME BINARIES & DLLS:",
            "Because this kit is exported from the Linux Web Preview environment,",
            "platform-specific Windows binaries (Electron executable, Chromium DLLs,",
            "portable Node.js 22 runtime, and NSIS compiler) are automatically downloaded",
            "and bundled into the final .exe installer by BUILD_INSTALLER.bat on Windows.",
            "No personal data, .env files, or local SQLite tax records are included.",
            "",
            f"BUNDLED FILES ({len(bundled_files)}):",
            *[f"  - {item}" for item in bundled_files],
            "",
        ]
        write_with_crlf(
            zf,
            f"{ARCHIVE_PREFIX}/KIT_MANIFEST.txt",
            "\n".join(manifest_lines).encode("utf-8"),
        )

    tmp_zip.replace(OUT_ZIP)
    size_kb = OUT_ZIP.stat().st_size / 1024
    print(f"Packaged {len(bundled_files)} files into {OUT_ZIP.relative_to(ROOT)} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_zip()
