#!/usr/bin/env python3
# ==============================================================================
# Arcadia OS — Windows Native Android (WSA / ADB) & PC Console Bridge
# Runs locally on http://127.0.0.1:8765 so https://arcadia-os.vercel.app
# launches real native Android TV / Android APKs on Windows without websites.
# ==============================================================================

import ctypes
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("ARCADIA_BRIDGE_PORT", 8765))
LOCAL_APP_DATA = os.environ.get("LOCALAPPDATA", os.path.expanduser("~\\AppData\\Local"))
ARCADIA_DIR = os.path.join(LOCAL_APP_DATA, "ArcadiaOS")
APK_CACHE_DIR = os.path.join(ARCADIA_DIR, "apks")
os.makedirs(APK_CACHE_DIR, exist_ok=True)

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0


def run_cmd(args, timeout=30):
    try:
        res = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            creationflags=CREATE_NO_WINDOW,
        )
        return res.returncode, (res.stdout or "") + (res.stderr or "")
    except Exception as exc:
        return -1, str(exc)


def find_adb():
    candidates = [
        os.path.join(ARCADIA_DIR, "platform-tools", "adb.exe"),
        shutil.which("adb") or "",
        os.path.join(LOCAL_APP_DATA, "Android", "Sdk", "platform-tools", "adb.exe"),
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def find_wsa_client():
    wsa_alias = os.path.join(LOCAL_APP_DATA, "Microsoft", "WindowsApps", "WsaClient.exe")
    if os.path.isfile(wsa_alias):
        return wsa_alias
    wsa_pkg_alias = os.path.join(
        LOCAL_APP_DATA,
        "Microsoft",
        "WindowsApps",
        "MicrosoftCorporationII.WindowsSubsystemForAndroid_8wekyb3d8bbwe",
        "WsaClient.exe",
    )
    if os.path.isfile(wsa_pkg_alias):
        return wsa_pkg_alias
    return shutil.which("WsaClient.exe")


def get_connected_device(adb_path):
    if not adb_path:
        return None
    code, out = run_cmd([adb_path, "devices"], timeout=8)
    if code != 0:
        return None
    for line in out.splitlines()[1:]:
        parts = line.strip().split()
        if len(parts) >= 2 and parts[1] == "device":
            return parts[0]
    return None


def ensure_android_connected(wake_wsa=False):
    adb_path = find_adb()
    if not adb_path:
        return None, None, "ADB não encontrado. Execute o instalador do Arcadia Windows."

    dev = get_connected_device(adb_path)
    if dev:
        return adb_path, dev, None

    # Try standard local Android endpoints: WSA (58526), BlueStacks/LDPlayer (5555), MuMu (16384)
    for endpoint in ["127.0.0.1:58526", "127.0.0.1:5555", "127.0.0.1:16384"]:
        run_cmd([adb_path, "connect", endpoint], timeout=5)
        dev = get_connected_device(adb_path)
        if dev:
            return adb_path, dev, None

    wsa_client = find_wsa_client()
    if wake_wsa and wsa_client:
        try:
            subprocess.Popen(
                [wsa_client, "/launch", "wsa://system"],
                creationflags=CREATE_NO_WINDOW,
            )
        except Exception:
            pass
        for _ in range(12):
            time.sleep(1.5)
            run_cmd([adb_path, "connect", "127.0.0.1:58526"], timeout=5)
            dev = get_connected_device(adb_path)
            if dev:
                return adb_path, dev, None

    return adb_path, None, "Nenhum motor Android conectado ao ADB (ative o Modo Desenvolvedor no WSA)."


def list_installed_packages(adb_path, device):
    if not adb_path or not device:
        return set()
    code, out = run_cmd([adb_path, "-s", device, "shell", "pm", "list", "packages"], timeout=10)
    if code != 0:
        return set()
    pkgs = set()
    for line in out.splitlines():
        line = line.strip()
        if line.startswith("package:"):
            pkgs.add(line.split("package:", 1)[1].strip())
    return pkgs


def resolve_auto_apk_url(source_key):
    headers = {"User-Agent": "ArcadiaOS-WindowsBridge/2.0"}
    if source_key == "smarttube":
        return "https://github.com/yuliskov/SmartTube/releases/download/latest/smarttube_stable.apk"
    if source_key == "projectivy":
        req = urllib.request.Request(
            "https://api.github.com/repos/spocky/miproja1/releases/latest", headers=headers
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            for asset in data.get("assets", []):
                if asset.get("name", "").endswith(".apk"):
                    return asset["browser_download_url"]
    if source_key == "aurora":
        req = urllib.request.Request(
            "https://f-droid.org/api/v1/packages/com.aurora.store", headers=headers
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            vc = data["packages"][0]["versionCode"]
            return f"https://f-droid.org/repo/com.aurora.store_{vc}.apk"
    return None


def download_and_install_apk(adb_path, device, apk_url, filename_hint="app.apk"):
    dest = os.path.join(APK_CACHE_DIR, filename_hint)
    req = urllib.request.Request(apk_url, headers={"User-Agent": "ArcadiaOS-WindowsBridge/2.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as out_file:
        shutil.copyfileobj(resp, out_file)

    code, out = run_cmd([adb_path, "-s", device, "install", "-r", dest], timeout=120)
    ok = code == 0 and "Success" in out
    return ok, out.strip()


def maximize_foreground_window_delayed():
    if os.name != "nt":
        return
    time.sleep(1.8)
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.GetForegroundWindow()
        if hwnd:
            SW_MAXIMIZE = 3
            user32.ShowWindow(hwnd, SW_MAXIMIZE)
    except Exception:
        pass


def launch_android_package(adb_path, device, pkg):
    wsa_client = find_wsa_client()
    # If connected to WSA, WsaClient launches the Android app as a native Windows window
    if wsa_client and ("58526" in (device or "")):
        try:
            subprocess.Popen(
                [wsa_client, "/launch", f"wsa://{pkg}"],
                creationflags=CREATE_NO_WINDOW,
            )
            threading.Thread(target=maximize_foreground_window_delayed, daemon=True).start()
            return True, f"Iniciado via WSA nativo ({pkg})"
        except Exception:
            pass

    # Standard ADB launch: prefer Android TV Leanback intent, fallback to standard Launcher intent
    code, out = run_cmd(
        [
            adb_path,
            "-s",
            device,
            "shell",
            "monkey",
            "-p",
            pkg,
            "-c",
            "android.intent.category.LEANBACK_LAUNCHER",
            "1",
        ],
        timeout=10,
    )
    if code == 0 and "No activities found" not in out:
        threading.Thread(target=maximize_foreground_window_delayed, daemon=True).start()
        return True, f"Iniciado em modo Android TV Leanback ({pkg})"

    code2, out2 = run_cmd(
        [
            adb_path,
            "-s",
            device,
            "shell",
            "monkey",
            "-p",
            pkg,
            "-c",
            "android.intent.category.LAUNCHER",
            "1",
        ],
        timeout=10,
    )
    if code2 == 0 and "No activities found" not in out2:
        threading.Thread(target=maximize_foreground_window_delayed, daemon=True).start()
        return True, f"Iniciado via Android Nativo ({pkg})"

    return False, out2.strip() or out.strip()


def open_in_native_store(adb_path, device, target_pkg, installed_pkgs):
    # Open inside native Google Play Store or Aurora Store on Android (NO browser!)
    if "com.android.vending" in installed_pkgs or "com.aurora.store" in installed_pkgs:
        store_pkg = "com.android.vending" if "com.android.vending" in installed_pkgs else "com.aurora.store"
        run_cmd(
            [
                adb_path,
                "-s",
                device,
                "shell",
                "am",
                "start",
                "-a",
                "android.intent.action.VIEW",
                "-d",
                f"market://details?id={target_pkg}",
                "-p",
                store_pkg,
            ],
            timeout=10,
        )
        threading.Thread(target=maximize_foreground_window_delayed, daemon=True).start()
        return True, store_pkg
    return False, None


class BridgeHandler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Filename")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/status":
            adb_path, device, err = ensure_android_connected(wake_wsa=False)
            wsa_client = find_wsa_client()
            pkgs = sorted(list_installed_packages(adb_path, device)) if device else []
            self._json(
                200,
                {
                    "online": True,
                    "version": "2.0.0",
                    "adbFound": bool(adb_path),
                    "wsaInstalled": bool(wsa_client),
                    "androidConnected": bool(device),
                    "device": device,
                    "installedPackages": pkgs,
                    "hint": err,
                },
            )
            return

        self._json(404, {"error": "Not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0") or "0")

        # Raw local .apk upload & install via ADB
        if self.path == "/api/android/upload-apk":
            raw_bytes = self.rfile.read(length) if length > 0 else b""
            if not raw_bytes:
                self._json(400, {"ok": False, "error": "Arquivo APK vazio."})
                return
            adb_path, device, err = ensure_android_connected(wake_wsa=True)
            if not device:
                self._json(503, {"ok": False, "error": err or "Android não conectado."})
                return
            fname = os.path.basename(self.headers.get("X-Filename", "upload.apk"))
            if not fname.lower().endswith(".apk"):
                fname += ".apk"
            tmp_path = os.path.join(tempfile.gettempdir(), f"arcadia_{int(time.time())}_{fname}")
            try:
                with open(tmp_path, "wb") as f:
                    f.write(raw_bytes)
                code, out = run_cmd([adb_path, "-s", device, "install", "-r", tmp_path], timeout=120)
                ok = code == 0 and "Success" in out
                self._json(200 if ok else 500, {"ok": ok, "output": out.strip()})
            finally:
                if os.path.exists(tmp_path):
                    try:
                        os.remove(tmp_path)
                    except Exception:
                        pass
            return

        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        try:
            data = json.loads(raw) if raw else {}
        except Exception:
            data = {}

        if self.path == "/api/android/connect":
            adb_path = find_adb()
            if not adb_path:
                self._json(503, {"ok": False, "error": "ADB não instalado."})
                return
            custom_host = (data.get("endpoint") or "").strip()
            if custom_host:
                run_cmd([adb_path, "connect", custom_host], timeout=8)
                dev = get_connected_device(adb_path)
                self._json(200, {"ok": bool(dev), "device": dev})
                return
            _, dev, err = ensure_android_connected(wake_wsa=True)
            self._json(200, {"ok": bool(dev), "device": dev, "error": err})
            return

        if self.path == "/api/android/launch":
            candidates = data.get("packages") or []
            if isinstance(candidates, str):
                candidates = [candidates]
            auto_source = data.get("autoApkSource")
            apk_url = data.get("apkUrl")

            adb_path, device, err = ensure_android_connected(wake_wsa=True)
            if not device:
                self._json(
                    503,
                    {
                        "ok": False,
                        "reason": "android_offline",
                        "error": err or "Motor Android não está conectado.",
                    },
                )
                return

            installed = list_installed_packages(adb_path, device)

            # 1. Check if any candidate Android package is already installed
            for pkg in candidates:
                if pkg in installed:
                    ok, msg = launch_android_package(adb_path, device, pkg)
                    self._json(200 if ok else 500, {"ok": ok, "action": "launched", "package": pkg, "message": msg})
                    return

            # 2. If not installed yet and has an official direct APK source, auto-install via ADB & launch!
            try:
                resolved_url = apk_url or (resolve_auto_apk_url(auto_source) if auto_source else None)
                if resolved_url:
                    hint_name = f"{auto_source or 'app'}.apk"
                    ok, out = download_and_install_apk(adb_path, device, resolved_url, hint_name)
                    if ok:
                        installed_after = list_installed_packages(adb_path, device)
                        for pkg in candidates:
                            if pkg in installed_after:
                                lok, lmsg = launch_android_package(adb_path, device, pkg)
                                self._json(
                                    200,
                                    {
                                        "ok": lok,
                                        "action": "installed_and_launched",
                                        "package": pkg,
                                        "message": lmsg,
                                    },
                                )
                                return
            except Exception as exc:
                self._json(500, {"ok": False, "reason": "apk_install_failed", "error": str(exc)})
                return

            # 3. Otherwise open directly inside native Google Play Store / Aurora Store on Android!
            target_pkg = candidates[-1] if candidates else ""
            if target_pkg:
                opened, store_used = open_in_native_store(adb_path, device, target_pkg, installed)
                if opened:
                    self._json(
                        200,
                        {
                            "ok": True,
                            "action": "opened_native_store",
                            "package": target_pkg,
                            "store": store_used,
                            "message": f"Aberto na loja nativa Android ({store_used}) para instalar {target_pkg}.",
                        },
                    )
                    return

            self._json(
                404,
                {
                    "ok": False,
                    "reason": "package_not_installed",
                    "package": target_pkg,
                    "error": f"O APK {target_pkg} ainda não está instalado no Android e nenhuma loja nativa (Play Store / Aurora) foi encontrada.",
                },
            )
            return

        if self.path == "/api/android/install-url":
            url = (data.get("url") or "").strip()
            auto_source = (data.get("autoApkSource") or "").strip()
            adb_path, device, err = ensure_android_connected(wake_wsa=True)
            if not device:
                self._json(503, {"ok": False, "error": err or "Android não conectado."})
                return
            try:
                final_url = url or resolve_auto_apk_url(auto_source)
                if not final_url:
                    self._json(400, {"ok": False, "error": "URL do APK não informada."})
                    return
                ok, out = download_and_install_apk(adb_path, device, final_url, f"{auto_source or 'custom'}.apk")
                self._json(200 if ok else 500, {"ok": ok, "output": out})
            except Exception as exc:
                self._json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/pc/steam":
            steam_paths = [
                r"C:\Program Files (x86)\Steam\steam.exe",
                r"C:\Program Files\Steam\steam.exe",
            ]
            for sp in steam_paths:
                if os.path.isfile(sp):
                    subprocess.Popen([sp, "-gamepadui"])
                    self._json(200, {"ok": True, "method": "exe"})
                    return
            os.startfile("steam://open/bigpicture")
            self._json(200, {"ok": True, "method": "protocol"})
            return

        self._json(404, {"error": "Endpoint desconhecido"})

    def log_message(self, fmt, *args):
        pass


def main():
    server = ThreadingHTTPServer(("127.0.0.1", PORT), BridgeHandler)
    print(f"[Arcadia Bridge] Rodando em http://127.0.0.1:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()
