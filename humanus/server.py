#!/usr/bin/env python3
"""
Humanus — a home for research, organized by field.

Zero-dependency server (Python 3.8+ standard library only).
Run:  python3 server.py            -> http://localhost:8000
      python3 server.py --port 9000
"""
import argparse
import base64
import datetime
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import threading
import time
import uuid
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(ROOT, "static")
DATA_DIR = os.path.join(ROOT, "data")
UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")
DB_PATH = os.path.join(DATA_DIR, "humanus.db")

MAX_UPLOAD_BYTES = 25 * 1024 * 1024          # 25 MB per file
MAX_BODY_BYTES = int(MAX_UPLOAD_BYTES * 1.4) + 64 * 1024  # base64 overhead
SESSION_TTL = 60 * 60 * 24 * 14              # 14 days
ALLOWED_EXT = {".pdf", ".doc", ".docx", ".txt", ".md", ".rtf", ".odt",
               ".tex", ".ppt", ".pptx", ".xls", ".xlsx", ".csv", ".zip"}

FIELDS = {
    "humanities": {
        "name": "Humanities",
        "subfields": ["Philosophy", "History", "Languages", "Literature", "Art"],
    },
    "natural-sciences": {
        "name": "Natural Sciences",
        "subfields": ["Physics", "Chemistry", "Biology", "Earth Sciences"],
    },
    "formal-sciences": {
        "name": "Formal Sciences",
        "subfields": ["Mathematics", "Computer Science"],
    },
    "social-sciences": {
        "name": "Social Sciences",
        "subfields": ["Economics", "Psychology", "Sociology", "Political Science"],
    },
    "applied-sciences": {
        "name": "Applied & Professional Sciences",
        "subfields": ["Engineering", "Medicine", "Law", "Business"],
    },
}

GOAL_STATUSES = ["Planned", "In progress", "Achieved"]
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
MAX_PHOTO_BYTES = 5 * 1024 * 1024
ALL_DISCIPLINES = [s for f in FIELDS.values() for s in f["subfields"]]
HERO_IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}
HERO_VIDEO_EXT = {".mp4", ".webm", ".mov", ".m4v"}
MAX_HERO_BYTES = 200 * 1024 * 1024          # 200 MB for the home-page photo/video
mimetypes.add_type("video/mp4", ".m4v")
mimetypes.add_type("video/quicktime", ".mov")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/avif", ".avif")

ASSET_KINDS = {**{e: "image" for e in HERO_IMAGE_EXT}, **{e: "video" for e in HERO_VIDEO_EXT}, ".pdf": "pdf"}
MAX_ASSET_BYTES = {"image": 25 * 1024 * 1024, "video": 200 * 1024 * 1024, "pdf": 50 * 1024 * 1024}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
_db_lock = threading.Lock()


# --------------------------------------------------------------------------- #
# Database
# --------------------------------------------------------------------------- #
def db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    with db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                username      TEXT UNIQUE NOT NULL COLLATE NOCASE,
                display_name  TEXT NOT NULL,
                affiliation   TEXT DEFAULT '',
                password_hash TEXT NOT NULL,
                salt          TEXT NOT NULL,
                created_at    INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token      TEXT PRIMARY KEY,
                user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS research (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title         TEXT NOT NULL,
                authors       TEXT NOT NULL,
                abstract      TEXT NOT NULL,
                field         TEXT NOT NULL,
                subfield      TEXT NOT NULL,
                year          INTEGER,
                keywords      TEXT DEFAULT '',
                link          TEXT DEFAULT '',
                file_name     TEXT,
                file_stored   TEXT,
                file_size     INTEGER,
                created_at    INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_research_field ON research(field, subfield);
            CREATE TABLE IF NOT EXISTS members (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                created_by   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name         TEXT NOT NULL,
                role         TEXT DEFAULT '',
                discipline   TEXT DEFAULT '',
                bio          TEXT DEFAULT '',
                link         TEXT DEFAULT '',
                photo_stored TEXT,
                created_at   INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS assets (
                stored     TEXT PRIMARY KEY,
                user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name       TEXT NOT NULL,
                kind       TEXT NOT NULL,
                size       INTEGER NOT NULL,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS projects (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                field      TEXT NOT NULL,
                data       TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT
            );
            CREATE TABLE IF NOT EXISTS goals (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                created_by  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title       TEXT NOT NULL,
                description TEXT DEFAULT '',
                status      TEXT DEFAULT 'In progress',
                target      TEXT DEFAULT '',
                created_at  INTEGER NOT NULL
            );
            """
        )
        # Upgrade older databases: full publication date (YYYY-MM-DD).
        cols = {r[1] for r in conn.execute("PRAGMA table_info(research)")}
        if "pub_date" not in cols:
            conn.execute("ALTER TABLE research ADD COLUMN pub_date TEXT")


def get_setting(key, default=None):
    with db() as conn:
        r = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return r["value"] if r else default


def set_setting(key, value):
    with db() as conn:
        if value is None:
            conn.execute("DELETE FROM settings WHERE key = ?", (key,))
        else:
            conn.execute("INSERT INTO settings (key, value) VALUES (?, ?) "
                         "ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, str(value)))


def owner_id():
    """The site owner manages the home page. Defaults to the first account created."""
    v = get_setting("owner_id")
    if v:
        return int(v)
    with db() as conn:
        r = conn.execute("SELECT MIN(id) FROM users").fetchone()
    return r[0]


def hero_info():
    stored = get_setting("hero_file")
    if not stored or not os.path.isfile(os.path.join(UPLOAD_DIR, stored)):
        return None
    ext = os.path.splitext(stored)[1].lower()
    return {"type": "video" if ext in HERO_VIDEO_EXT else "image",
            "url": f"/media/{stored}", "name": get_setting("hero_name", "")}


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000)
    return digest.hex(), salt


def row_to_research(r, include_abstract=True):
    d = {
        "id": r["id"],
        "title": r["title"],
        "authors": r["authors"],
        "field": r["field"],
        "field_name": FIELDS.get(r["field"], {}).get("name", r["field"]),
        "subfield": r["subfield"],
        "year": r["year"],
        "pub_date": r["pub_date"] if "pub_date" in r.keys() else None,
        "keywords": [k.strip() for k in (r["keywords"] or "").split(",") if k.strip()],
        "link": r["link"] or "",
        "has_file": bool(r["file_stored"]),
        "file_name": r["file_name"],
        "file_size": r["file_size"],
        "created_at": r["created_at"],
        "owner": {"username": r["username"], "display_name": r["display_name"]},
    }
    d["abstract"] = r["abstract"] if include_abstract else (r["abstract"][:280] + ("…" if len(r["abstract"]) > 280 else ""))
    return d


RESEARCH_SELECT = """
    SELECT research.*, users.username, users.display_name
    FROM research JOIN users ON users.id = research.user_id
"""


# --------------------------------------------------------------------------- #
# HTTP handler
# --------------------------------------------------------------------------- #
class Handler(SimpleHTTPRequestHandler):
    server_version = "Humanus/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC_DIR, **kwargs)

    def log_message(self, fmt, *args):
        print("  %s  %s" % (self.command, self.path.split("?")[0]))

    # Make browsers re-check page files (HTML/CSS/JS) every time, so an
    # updated version shows up without a manual hard refresh.
    def send_header(self, keyword, value):
        if keyword.lower() == "cache-control":
            self._has_cc = True
        super().send_header(keyword, value)

    def end_headers(self):
        if not getattr(self, "_has_cc", False):
            super().send_header("Cache-Control", "no-cache")
        self._has_cc = False
        super().end_headers()

    # ---- helpers ---------------------------------------------------------- #
    def send_json(self, data, status=200, headers=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def error(self, message, status=400):
        self.send_json({"error": message}, status)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY_BYTES:
            raise ValueError("Upload is too large (max 25 MB).")
        raw = self.rfile.read(length) if length else b"{}"
        try:
            return json.loads(raw or b"{}")
        except json.JSONDecodeError:
            raise ValueError("Malformed request.")

    def current_user(self):
        cookie = SimpleCookie(self.headers.get("Cookie", ""))
        if "humanus_session" not in cookie:
            return None
        token = cookie["humanus_session"].value
        with db() as conn:
            row = conn.execute(
                "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id "
                "WHERE token = ? AND expires_at > ?", (token, int(time.time()))
            ).fetchone()
        return row

    def session_cookie(self, token, max_age):
        return f"humanus_session={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={max_age}"

    @staticmethod
    def user_public(u):
        return {"username": u["username"], "display_name": u["display_name"],
                "affiliation": u["affiliation"] or "", "is_owner": u["id"] == owner_id()}

    def send_file_ranged(self, path, ctype, cache="public, max-age=31536000, immutable"):
        """Serve a file with HTTP Range support (needed for video in Safari)."""
        size = os.path.getsize(path)
        start, end, status = 0, size - 1, 200
        rng = (self.headers.get("Range") or "").strip()
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng) if rng else None
        if m and (m.group(1) or m.group(2)):
            s_, e_ = m.groups()
            if s_ == "":
                start = max(0, size - int(e_))
            else:
                start = int(s_)
                end = min(int(e_), size - 1) if e_ else size - 1
            if start > end or start >= size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            status = 206
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command == "HEAD":
            return
        try:
            with open(path, "rb") as fh:
                fh.seek(start)
                remaining = end - start + 1
                while remaining > 0:
                    chunk = fh.read(min(256 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass  # browser stopped reading (e.g. video seek) — normal

    # ---- routing ---------------------------------------------------------- #
    def do_GET(self):
        url = urlparse(self.path)
        p = url.path
        try:
            if p == "/api/me":
                u = self.current_user()
                return self.send_json({"user": self.user_public(u) if u else None})
            if p == "/api/fields":
                return self.api_fields()
            if p == "/api/research":
                return self.api_list(parse_qs(url.query))
            m = re.fullmatch(r"/api/research/(\d+)", p)
            if m:
                return self.api_get(int(m.group(1)))
            m = re.fullmatch(r"/api/research/(\d+)/file", p)
            if m:
                return self.api_file(int(m.group(1)))
            if p == "/api/team":
                return self.api_team()
            if p == "/api/projects":
                return self.api_projects_list(parse_qs(url.query))
            m = re.fullmatch(r"/api/projects/(\d+)", p)
            if m:
                return self.api_project_get(int(m.group(1)))
            if p == "/api/site":
                u = self.current_user()
                return self.send_json({"hero": hero_info(),
                                       "can_edit": bool(u and u["id"] == owner_id())})
            m = re.fullmatch(r"/media/([0-9a-f]{32}\.[a-z0-9]+)", p)
            if m:
                return self.api_media(m.group(1))
            m = re.fullmatch(r"/api/members/(\d+)/photo", p)
            if m:
                return self.api_member_photo(int(m.group(1)))
            if p.startswith("/api/"):
                return self.error("Not found", 404)
        except Exception as e:  # pragma: no cover
            print("  ! error:", e)
            return self.error("Server error", 500)
        # static / SPA fallback
        if p != "/" and not os.path.exists(os.path.join(STATIC_DIR, p.lstrip("/"))):
            self.path = "/"
        return super().do_GET()

    def do_POST(self):
        p = urlparse(self.path).path
        try:
            if p == "/api/register":
                return self.api_register()
            if p == "/api/login":
                return self.api_login()
            if p == "/api/logout":
                return self.api_logout()
            if p == "/api/research":
                return self.api_create()
            if p == "/api/members":
                return self.api_member_save(None)
            if p == "/api/goals":
                return self.api_goal_save(None)
            if p == "/api/projects":
                return self.api_project_save(None)
            return self.error("Not found", 404)
        except ValueError as e:
            return self.error(str(e), 400)
        except Exception as e:  # pragma: no cover
            print("  ! error:", e)
            return self.error("Server error", 500)

    def do_HEAD(self):
        p = urlparse(self.path).path
        m = re.fullmatch(r"/media/([0-9a-f]{32}\.[a-z0-9]+)", p)
        if m:
            return self.api_media(m.group(1))
        return super().do_HEAD()

    def do_PUT(self):
        p = urlparse(self.path).path
        try:
            if p == "/api/site/hero":
                return self.api_hero_upload()
            if p == "/api/assets":
                return self.api_asset_upload()
            m = re.fullmatch(r"/api/projects/(\d+)", p)
            if m:
                return self.api_project_save(int(m.group(1)))
            m = re.fullmatch(r"/api/members/(\d+)", p)
            if m:
                return self.api_member_save(int(m.group(1)))
            m = re.fullmatch(r"/api/goals/(\d+)", p)
            if m:
                return self.api_goal_save(int(m.group(1)))
            return self.error("Not found", 404)
        except ValueError as e:
            return self.error(str(e), 400)
        except Exception as e:  # pragma: no cover
            print("  ! error:", e)
            return self.error("Server error", 500)

    def do_DELETE(self):
        p = urlparse(self.path).path
        m = re.fullmatch(r"/api/research/(\d+)", p)
        if m:
            return self.api_delete(int(m.group(1)))
        m = re.fullmatch(r"/api/(members|goals)/(\d+)", p)
        if m:
            return self.api_team_delete(m.group(1), int(m.group(2)))
        if p == "/api/site/hero":
            return self.api_hero_delete()
        m = re.fullmatch(r"/api/projects/(\d+)", p)
        if m:
            return self.api_project_delete(int(m.group(1)))
        return self.error("Not found", 404)

    # ---- auth ------------------------------------------------------------- #
    def api_register(self):
        data = self.read_json()
        username = (data.get("username") or "").strip()
        password = data.get("password") or ""
        display = (data.get("display_name") or "").strip() or username
        affiliation = (data.get("affiliation") or "").strip()[:120]
        if not USERNAME_RE.match(username):
            raise ValueError("ID must be 3–32 characters: letters, numbers, . _ -")
        if len(password) < 8:
            raise ValueError("Password must be at least 8 characters.")
        pw_hash, salt = hash_password(password)
        with _db_lock, db() as conn:
            if conn.execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone():
                raise ValueError("That ID is already taken.")
            cur = conn.execute(
                "INSERT INTO users (username, display_name, affiliation, password_hash, salt, created_at) "
                "VALUES (?,?,?,?,?,?)",
                (username, display[:80], affiliation, pw_hash, salt, int(time.time())),
            )
            user_id = cur.lastrowid
        return self._start_session(user_id)

    def api_login(self):
        data = self.read_json()
        username = (data.get("username") or "").strip()
        password = data.get("password") or ""
        with db() as conn:
            u = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        if not u:
            hash_password(password)  # equalize timing
            raise ValueError("Incorrect ID or password.")
        candidate, _ = hash_password(password, u["salt"])
        if not hmac.compare_digest(candidate, u["password_hash"]):
            raise ValueError("Incorrect ID or password.")
        return self._start_session(u["id"])

    def _start_session(self, user_id):
        token = secrets.token_urlsafe(32)
        with db() as conn:
            conn.execute("DELETE FROM sessions WHERE expires_at < ?", (int(time.time()),))
            conn.execute("INSERT INTO sessions VALUES (?,?,?)",
                         (token, user_id, int(time.time()) + SESSION_TTL))
            u = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return self.send_json({"user": self.user_public(u)},
                              headers={"Set-Cookie": self.session_cookie(token, SESSION_TTL)})

    def api_logout(self):
        cookie = SimpleCookie(self.headers.get("Cookie", ""))
        if "humanus_session" in cookie:
            with db() as conn:
                conn.execute("DELETE FROM sessions WHERE token = ?", (cookie["humanus_session"].value,))
        return self.send_json({"ok": True}, headers={"Set-Cookie": self.session_cookie("", 0)})

    # ---- research --------------------------------------------------------- #
    def api_fields(self):
        with db() as conn:
            rows = conn.execute(
                "SELECT field, subfield, COUNT(*) AS n FROM research GROUP BY field, subfield"
            ).fetchall()
            total = conn.execute("SELECT COUNT(*) FROM research").fetchone()[0]
            researchers = conn.execute("SELECT COUNT(DISTINCT user_id) FROM research").fetchone()[0]
        counts = {}
        for r in rows:
            counts.setdefault(r["field"], {})[r["subfield"]] = r["n"]
        out = []
        for slug, f in FIELDS.items():
            sub = counts.get(slug, {})
            out.append({
                "slug": slug, "name": f["name"],
                "subfields": [{"name": s, "count": sub.get(s, 0)} for s in f["subfields"]],
                "count": sum(sub.values()),
            })
        return self.send_json({"fields": out, "total": total, "researchers": researchers})

    def api_list(self, qs):
        where, args = [], []
        field = (qs.get("field") or [""])[0]
        subfield = (qs.get("subfield") or [""])[0]
        q = (qs.get("q") or [""])[0].strip()
        sort = (qs.get("sort") or ["recent"])[0]
        if field:
            where.append("research.field = ?"); args.append(field)
        if subfield:
            where.append("research.subfield = ?"); args.append(subfield)
        if (qs.get("mine") or [""])[0] == "1":
            u = self.current_user()
            if not u:
                return self.error("Please log in.", 401)
            where.append("research.user_id = ?"); args.append(u["id"])
        if q:
            like = f"%{q}%"
            where.append("(title LIKE ? OR authors LIKE ? OR abstract LIKE ? OR keywords LIKE ?)")
            args += [like] * 4
        sql = RESEARCH_SELECT + (" WHERE " + " AND ".join(where) if where else "")
        sql += {"year": " ORDER BY year DESC, pub_date DESC, research.created_at DESC",
                "title": " ORDER BY title COLLATE NOCASE ASC"}.get(sort, " ORDER BY research.created_at DESC")
        limit = min(int((qs.get("limit") or ["200"])[0] or 200), 500)
        sql += f" LIMIT {limit}"
        with db() as conn:
            rows = conn.execute(sql, args).fetchall()
        return self.send_json({"research": [row_to_research(r, False) for r in rows]})

    def api_get(self, rid):
        with db() as conn:
            r = conn.execute(RESEARCH_SELECT + " WHERE research.id = ?", (rid,)).fetchone()
        if not r:
            return self.error("Research not found.", 404)
        d = row_to_research(r)
        u = self.current_user()
        d["is_owner"] = bool(u and u["id"] == r["user_id"])
        return self.send_json({"research": d})

    def api_file(self, rid):
        with db() as conn:
            r = conn.execute("SELECT file_name, file_stored FROM research WHERE id = ?", (rid,)).fetchone()
        if not r or not r["file_stored"]:
            return self.error("No file attached.", 404)
        path = os.path.join(UPLOAD_DIR, r["file_stored"])
        if not os.path.isfile(path):
            return self.error("File missing on disk.", 404)
        ctype = mimetypes.guess_type(r["file_name"])[0] or "application/octet-stream"
        size = os.path.getsize(path)
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size))
        disp = "inline" if ctype in ("application/pdf", "text/plain") else "attachment"
        self.send_header("Content-Disposition", f"{disp}; filename*=UTF-8''{quote(r['file_name'])}")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        with open(path, "rb") as fh:
            while chunk := fh.read(64 * 1024):
                self.wfile.write(chunk)

    def api_create(self):
        u = self.current_user()
        if not u:
            return self.error("Please log in to upload research.", 401)
        data = self.read_json()
        title = (data.get("title") or "").strip()
        authors = (data.get("authors") or "").strip()
        abstract = (data.get("abstract") or "").strip()
        field = data.get("field") or ""
        subfield = data.get("subfield") or ""
        keywords = ",".join(k.strip() for k in (data.get("keywords") or "").split(",") if k.strip())[:400]
        link = (data.get("link") or "").strip()[:500]
        year = data.get("year")
        pub_date = (data.get("pub_date") or "").strip() or None
        if not title or len(title) > 300:
            raise ValueError("Please give your research a title (max 300 characters).")
        if not authors:
            raise ValueError("Please list the author(s).")
        if len(abstract) < 20:
            raise ValueError("Please write an abstract of at least 20 characters.")
        if field not in FIELDS or subfield not in FIELDS[field]["subfields"]:
            raise ValueError("Please choose a valid field and discipline.")
        if link and not re.match(r"^https?://", link):
            raise ValueError("Links must start with http:// or https://")
        try:
            year = int(year) if year not in (None, "") else None
        except (TypeError, ValueError):
            raise ValueError("Year must be a number.")
        if pub_date:
            try:
                d = datetime.date.fromisoformat(pub_date)
            except ValueError:
                raise ValueError("Please enter a valid publication date.")
            year = d.year
            pub_date = d.isoformat()
        if year is not None and not (1000 <= year <= 2100):
            raise ValueError("Please enter a realistic year.")

        file_name = file_stored = None
        file_size = None
        f = data.get("file")
        if f:
            file_name = os.path.basename(str(f.get("name") or "file"))[:200]
            ext = os.path.splitext(file_name)[1].lower()
            if ext not in ALLOWED_EXT:
                raise ValueError("Unsupported file type. Allowed: " + ", ".join(sorted(ALLOWED_EXT)))
            try:
                blob = base64.b64decode(f.get("data") or "", validate=True)
            except Exception:
                raise ValueError("Could not read the uploaded file.")
            if len(blob) > MAX_UPLOAD_BYTES:
                raise ValueError("File is too large (max 25 MB).")
            file_stored = uuid.uuid4().hex + ext
            with open(os.path.join(UPLOAD_DIR, file_stored), "wb") as out:
                out.write(blob)
            file_size = len(blob)

        with _db_lock, db() as conn:
            cur = conn.execute(
                "INSERT INTO research (user_id, title, authors, abstract, field, subfield, year, pub_date, keywords, "
                "link, file_name, file_stored, file_size, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (u["id"], title, authors[:400], abstract[:20000], field, subfield, year, pub_date, keywords,
                 link, file_name, file_stored, file_size, int(time.time())),
            )
            rid = cur.lastrowid
        return self.send_json({"id": rid}, 201)

    def api_delete(self, rid):
        u = self.current_user()
        if not u:
            return self.error("Please log in.", 401)
        with _db_lock, db() as conn:
            r = conn.execute("SELECT user_id, file_stored FROM research WHERE id = ?", (rid,)).fetchone()
            if not r:
                return self.error("Research not found.", 404)
            if r["user_id"] != u["id"]:
                return self.error("You can only delete your own research.", 403)
            conn.execute("DELETE FROM research WHERE id = ?", (rid,))
        if r["file_stored"]:
            try:
                os.remove(os.path.join(UPLOAD_DIR, r["file_stored"]))
            except OSError:
                pass
        return self.send_json({"ok": True})


    # ---- team: members & goals ------------------------------------------- #
    def api_team(self):
        u = self.current_user()
        uid = u["id"] if u else None
        with db() as conn:
            members = conn.execute("SELECT * FROM members ORDER BY created_at ASC, id ASC").fetchall()
            goals = conn.execute("SELECT * FROM goals ORDER BY created_at ASC, id ASC").fetchall()
        return self.send_json({
            "members": [{
                "id": m["id"], "name": m["name"], "role": m["role"], "discipline": m["discipline"],
                "field": next((s for s, f in FIELDS.items() if m["discipline"] in f["subfields"]), ""),
                "bio": m["bio"], "link": m["link"], "has_photo": bool(m["photo_stored"]),
                "photo_v": m["photo_stored"][:8] if m["photo_stored"] else "",
                "can_edit": m["created_by"] == uid,
            } for m in members],
            "goals": [{
                "id": g["id"], "title": g["title"], "description": g["description"],
                "status": g["status"], "target": g["target"], "can_edit": g["created_by"] == uid,
            } for g in goals],
            "statuses": GOAL_STATUSES,
        })

    def api_member_photo(self, mid):
        with db() as conn:
            r = conn.execute("SELECT photo_stored FROM members WHERE id = ?", (mid,)).fetchone()
        if not r or not r["photo_stored"]:
            return self.error("No photo.", 404)
        path = os.path.join(UPLOAD_DIR, r["photo_stored"])
        if not os.path.isfile(path):
            return self.error("No photo.", 404)
        with open(path, "rb") as fh:
            blob = fh.read()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path)[0] or "image/jpeg")
        self.send_header("Content-Length", str(len(blob)))
        self.send_header("Cache-Control", "public, max-age=86400")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(blob)

    def _owned(self, conn, table, rid, u):
        row = conn.execute(f"SELECT * FROM {table} WHERE id = ?", (rid,)).fetchone()
        if not row:
            raise LookupError("Not found.")
        if row["created_by"] != u["id"]:
            raise PermissionError("You can only change entries you created.")
        return row

    def api_member_save(self, mid):
        u = self.current_user()
        if not u:
            return self.error("Please log in to edit the team.", 401)
        data = self.read_json()
        name = (data.get("name") or "").strip()[:100]
        role = (data.get("role") or "").strip()[:100]
        discipline = (data.get("discipline") or "").strip()
        bio = (data.get("bio") or "").strip()[:2000]
        link = (data.get("link") or "").strip()[:300]
        if not name:
            raise ValueError("Please enter the member's name.")
        if discipline and discipline not in ALL_DISCIPLINES:
            raise ValueError("Please choose a valid discipline.")
        if link and not re.match(r"^(https?://|mailto:)", link):
            if re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", link):
                link = "mailto:" + link
            else:
                raise ValueError("Links must start with http:// or https://, or be an email address.")

        new_photo = None
        photo = data.get("photo")
        if photo:
            ext = os.path.splitext(str(photo.get("name") or ""))[1].lower()
            if ext not in IMAGE_EXT:
                raise ValueError("Photo must be PNG, JPG, WEBP or GIF.")
            try:
                blob = base64.b64decode(photo.get("data") or "", validate=True)
            except Exception:
                raise ValueError("Could not read the photo.")
            if len(blob) > MAX_PHOTO_BYTES:
                raise ValueError("Photo is too large (max 5 MB).")
            new_photo = uuid.uuid4().hex + (".jpg" if ext == ".jpeg" else ext)
            with open(os.path.join(UPLOAD_DIR, new_photo), "wb") as out:
                out.write(blob)

        old_photo = None
        try:
            with _db_lock, db() as conn:
                if mid is None:
                    cur = conn.execute(
                        "INSERT INTO members (created_by, name, role, discipline, bio, link, photo_stored, created_at) "
                        "VALUES (?,?,?,?,?,?,?,?)",
                        (u["id"], name, role, discipline, bio, link, new_photo, int(time.time())))
                    mid = cur.lastrowid
                else:
                    row = self._owned(conn, "members", mid, u)
                    photo_stored = row["photo_stored"]
                    if new_photo or data.get("remove_photo"):
                        old_photo, photo_stored = row["photo_stored"], new_photo
                    conn.execute(
                        "UPDATE members SET name=?, role=?, discipline=?, bio=?, link=?, photo_stored=? WHERE id=?",
                        (name, role, discipline, bio, link, photo_stored, mid))
        except (LookupError, PermissionError) as e:
            if new_photo:
                os.remove(os.path.join(UPLOAD_DIR, new_photo))
            return self.error(str(e), 404 if isinstance(e, LookupError) else 403)
        if old_photo:
            try:
                os.remove(os.path.join(UPLOAD_DIR, old_photo))
            except OSError:
                pass
        return self.send_json({"id": mid})

    def api_goal_save(self, gid):
        u = self.current_user()
        if not u:
            return self.error("Please log in to edit goals.", 401)
        data = self.read_json()
        title = (data.get("title") or "").strip()[:200]
        description = (data.get("description") or "").strip()[:2000]
        status = data.get("status") or "In progress"
        target = (data.get("target") or "").strip()[:60]
        if not title:
            raise ValueError("Please give the goal a title.")
        if status not in GOAL_STATUSES:
            raise ValueError("Invalid status.")
        try:
            with _db_lock, db() as conn:
                if gid is None:
                    cur = conn.execute(
                        "INSERT INTO goals (created_by, title, description, status, target, created_at) VALUES (?,?,?,?,?,?)",
                        (u["id"], title, description, status, target, int(time.time())))
                    gid = cur.lastrowid
                else:
                    self._owned(conn, "goals", gid, u)
                    conn.execute("UPDATE goals SET title=?, description=?, status=?, target=? WHERE id=?",
                                 (title, description, status, target, gid))
        except (LookupError, PermissionError) as e:
            return self.error(str(e), 404 if isinstance(e, LookupError) else 403)
        return self.send_json({"id": gid})

    def api_team_delete(self, table, rid):
        u = self.current_user()
        if not u:
            return self.error("Please log in.", 401)
        try:
            with _db_lock, db() as conn:
                row = self._owned(conn, table, rid, u)
                conn.execute(f"DELETE FROM {table} WHERE id = ?", (rid,))
        except (LookupError, PermissionError) as e:
            return self.error(str(e), 404 if isinstance(e, LookupError) else 403)
        if table == "members" and row["photo_stored"]:
            try:
                os.remove(os.path.join(UPLOAD_DIR, row["photo_stored"]))
            except OSError:
                pass
        return self.send_json({"ok": True})


    # ---- home-page hero media -------------------------------------------- #
    def api_media(self, name):
        if name != get_setting("hero_file"):
            with db() as conn:
                if not conn.execute("SELECT 1 FROM assets WHERE stored = ?", (name,)).fetchone():
                    return self.error("Not found", 404)
        path = os.path.join(UPLOAD_DIR, name)
        if not os.path.isfile(path):
            return self.error("Not found", 404)
        return self.send_file_ranged(path, mimetypes.guess_type(path)[0] or "application/octet-stream")

    def api_hero_upload(self):
        """Raw binary body; original filename in the X-Filename header (URL-encoded)."""
        u = self.current_user()
        if not u:
            return self.error("Please log in.", 401)
        if u["id"] != owner_id():
            return self.error("Only the site owner can change the home page media.", 403)
        name = unquote(self.headers.get("X-Filename") or "")
        ext = os.path.splitext(name)[1].lower()
        if ext not in HERO_IMAGE_EXT | HERO_VIDEO_EXT:
            raise ValueError("Please choose an image (JPG, PNG, WEBP, GIF) or a video (MP4, WEBM, MOV).")
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            raise ValueError("The file is empty.")
        if length > MAX_HERO_BYTES:
            raise ValueError("That file is too large (max 200 MB). Try compressing the video.")
        stored = uuid.uuid4().hex + (".jpg" if ext == ".jpeg" else ext)
        dest = os.path.join(UPLOAD_DIR, stored)
        remaining = length
        try:
            with open(dest + ".part", "wb") as out:
                while remaining > 0:
                    chunk = self.rfile.read(min(256 * 1024, remaining))
                    if not chunk:
                        raise ValueError("Upload was interrupted.")
                    out.write(chunk)
                    remaining -= len(chunk)
            os.replace(dest + ".part", dest)
        except Exception:
            try:
                os.remove(dest + ".part")
            except OSError:
                pass
            raise
        old = get_setting("hero_file")
        set_setting("hero_file", stored)
        set_setting("hero_name", os.path.basename(name)[:200])
        if old and old != stored:
            try:
                os.remove(os.path.join(UPLOAD_DIR, old))
            except OSError:
                pass
        return self.send_json({"hero": hero_info()})

    def api_hero_delete(self):
        u = self.current_user()
        if not u:
            return self.error("Please log in.", 401)
        if u["id"] != owner_id():
            return self.error("Only the site owner can change the home page media.", 403)
        old = get_setting("hero_file")
        set_setting("hero_file", None)
        set_setting("hero_name", None)
        if old:
            try:
                os.remove(os.path.join(UPLOAD_DIR, old))
            except OSError:
                pass
        return self.send_json({"hero": None})


    # ---- projects ---------------------------------------------------------- #
    def _read_raw_upload(self, name, max_bytes):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            raise ValueError("The file is empty.")
        if length > max_bytes:
            raise ValueError(f"That file is too large (max {max_bytes // (1024 * 1024)} MB).")
        ext = os.path.splitext(name)[1].lower()
        stored = uuid.uuid4().hex + (".jpg" if ext == ".jpeg" else ext)
        dest = os.path.join(UPLOAD_DIR, stored)
        remaining = length
        try:
            with open(dest + ".part", "wb") as out:
                while remaining > 0:
                    chunk = self.rfile.read(min(256 * 1024, remaining))
                    if not chunk:
                        raise ValueError("Upload was interrupted.")
                    out.write(chunk)
                    remaining -= len(chunk)
            os.replace(dest + ".part", dest)
        except Exception:
            try:
                os.remove(dest + ".part")
            except OSError:
                pass
            raise
        return stored, length

    def api_asset_upload(self):
        u = self.current_user()
        if not u:
            return self.error("Please log in.", 401)
        name = os.path.basename(unquote(self.headers.get("X-Filename") or ""))[:200]
        kind = ASSET_KINDS.get(os.path.splitext(name)[1].lower())
        if not kind:
            raise ValueError("Please choose an image, a video (MP4, WEBM, MOV) or a PDF.")
        stored, size = self._read_raw_upload(name, MAX_ASSET_BYTES[kind])
        with db() as conn:
            conn.execute("INSERT INTO assets VALUES (?,?,?,?,?,?)",
                         (stored, u["id"], name, kind, size, int(time.time())))
        return self.send_json({"stored": stored, "url": f"/media/{stored}", "kind": kind, "name": name, "size": size})

    @staticmethod
    def _asset_refs(d):
        refs = {d.get("cover"), d.get("pdf")}
        refs |= {(sec.get("figure") or {}).get("asset") for sec in d.get("sections", [])}
        return {r for r in refs if r}

    def _project_out(self, row, full=True, owner=None, uid=None):
        d = json.loads(row["data"])
        out = {
            "id": row["id"], "name": d.get("name", ""), "headline": d.get("headline", ""),
            "dek": d.get("dek", ""), "field": row["field"],
            "field_name": FIELDS.get(row["field"], {}).get("name", row["field"]),
            "discipline": d.get("discipline", ""), "date": d.get("date", ""),
            "tags": d.get("tags", []), "cover": d.get("cover"),
            "created_at": row["created_at"], "updated_at": row["updated_at"],
        }
        if full:
            out.update({k: d.get(k, v) for k, v in (
                ("summary", []), ("sections", []), ("footnotes", []), ("references", []),
                ("authors", ""), ("acknowledgements", ""), ("pdf", None))})
            with db() as conn:
                names = {r["stored"]: (r["name"], r["kind"], r["size"]) for r in conn.execute(
                    "SELECT stored, name, kind, size FROM assets WHERE stored IN (%s)" %
                    ",".join("?" * len(self._asset_refs(d)) or "''"), tuple(self._asset_refs(d))).fetchall()}
            out["assets"] = {k: {"name": v[0], "kind": v[1], "size": v[2], "url": f"/media/{k}"} for k, v in names.items()}
            out["can_edit"] = uid is not None and uid == row["user_id"]
            out["owner"] = owner
        return out

    def api_projects_list(self, qs):
        field = (qs.get("field") or [""])[0]
        sql, args = "SELECT * FROM projects", []
        if field:
            sql += " WHERE field = ?"; args.append(field)
        with db() as conn:
            rows = conn.execute(sql, args).fetchall()
        items = [self._project_out(r, full=False) for r in rows]
        items.sort(key=lambda x: (x["date"] or "", x["created_at"]), reverse=True)
        return self.send_json({"projects": items})

    def api_project_get(self, pid):
        u = self.current_user()
        with db() as conn:
            r = conn.execute("SELECT projects.*, users.username, users.display_name FROM projects "
                             "JOIN users ON users.id = projects.user_id WHERE projects.id = ?", (pid,)).fetchone()
            if not r:
                return self.error("Project not found.", 404)
            others = conn.execute("SELECT * FROM projects WHERE id != ?", (pid,)).fetchall()
        out = self._project_out(r, owner={"username": r["username"], "display_name": r["display_name"]},
                                uid=u["id"] if u else None)
        rel = [self._project_out(o, full=False) for o in others]
        rel.sort(key=lambda x: (x["field"] == r["field"], x["date"] or "", x["created_at"]), reverse=True)
        out["related"] = rel[:3]
        return self.send_json({"project": out})

    def _clean_project(self, data, u):
        def txt(k, n):
            return str(data.get(k) or "").strip()[:n]
        def lines(v, n_items, n_len):
            if isinstance(v, str):
                v = v.split("\n")
            return [str(x).strip()[:n_len] for x in (v or []) if str(x).strip()][:n_items]
        d = {
            "name": txt("name", 120), "headline": txt("headline", 300), "dek": txt("dek", 600),
            "discipline": txt("discipline", 60), "date": txt("date", 10),
            "authors": txt("authors", 1000), "acknowledgements": txt("acknowledgements", 3000),
            "tags": [t.strip()[:40] for t in str(data.get("tags") or "").split(",") if t.strip()][:12]
                    if isinstance(data.get("tags"), str) else lines(data.get("tags"), 12, 40),
            "summary": lines(data.get("summary"), 20, 600),
            "footnotes": lines(data.get("footnotes"), 60, 1500),
            "references": lines(data.get("references"), 200, 1500),
            "cover": data.get("cover") or None, "pdf": data.get("pdf") or None,
            "sections": [],
        }
        field = data.get("field") or ""
        if not d["name"] and not d["headline"]:
            raise ValueError("Please give the project a name or a headline.")
        if field not in FIELDS:
            raise ValueError("Please choose a field.")
        if d["discipline"] and d["discipline"] not in FIELDS[field]["subfields"]:
            raise ValueError("Please choose a discipline within the selected field.")
        if d["date"] and not DATE_RE.match(d["date"]):
            raise ValueError("Date must look like 2026-11-11.")
        for sec in (data.get("sections") or [])[:40]:
            heading = str(sec.get("heading") or "").strip()[:200]
            body = str(sec.get("body") or "").strip()[:40000]
            fig = sec.get("figure") or {}
            fig = {"asset": fig.get("asset") or None, "caption": str(fig.get("caption") or "").strip()[:1000]}
            if heading or body or fig["asset"]:
                d["sections"].append({"heading": heading or "Untitled section", "body": body,
                                      "figure": fig if fig["asset"] else None})
        refs = self._asset_refs(d)
        if refs:
            with db() as conn:
                ok = {r["stored"]: r["kind"] for r in conn.execute(
                    "SELECT stored, kind FROM assets WHERE user_id = ? AND stored IN (%s)" % ",".join("?" * len(refs)),
                    (u["id"], *refs)).fetchall()}
            if refs - ok.keys():
                raise ValueError("One of the attached files is missing. Please upload it again.")
            if d["cover"] and ok[d["cover"]] == "pdf":
                raise ValueError("The cover must be an image or a video.")
            if d["pdf"] and ok[d["pdf"]] != "pdf":
                raise ValueError("The PDF attachment must be a .pdf file.")
        return field, d

    def _delete_assets(self, stored_names):
        if not stored_names:
            return
        with db() as conn:
            conn.executemany("DELETE FROM assets WHERE stored = ?", [(x,) for x in stored_names])
        for x in stored_names:
            try:
                os.remove(os.path.join(UPLOAD_DIR, x))
            except OSError:
                pass

    def api_project_save(self, pid):
        u = self.current_user()
        if not u:
            return self.error("Please log in to write projects.", 401)
        field, d = self._clean_project(self.read_json(), u)
        now = int(time.time())
        removed = set()
        with _db_lock, db() as conn:
            if pid is None:
                pid = conn.execute("INSERT INTO projects (user_id, field, data, created_at, updated_at) VALUES (?,?,?,?,?)",
                                   (u["id"], field, json.dumps(d), now, now)).lastrowid
            else:
                row = conn.execute("SELECT * FROM projects WHERE id = ?", (pid,)).fetchone()
                if not row:
                    return self.error("Project not found.", 404)
                if row["user_id"] != u["id"]:
                    return self.error("You can only edit your own projects.", 403)
                removed = self._asset_refs(json.loads(row["data"])) - self._asset_refs(d)
                conn.execute("UPDATE projects SET field=?, data=?, updated_at=? WHERE id=?",
                             (field, json.dumps(d), now, pid))
        self._delete_assets(removed)
        return self.send_json({"id": pid})

    def api_project_delete(self, pid):
        u = self.current_user()
        if not u:
            return self.error("Please log in.", 401)
        with _db_lock, db() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (pid,)).fetchone()
            if not row:
                return self.error("Project not found.", 404)
            if row["user_id"] != u["id"]:
                return self.error("You can only delete your own projects.", 403)
            conn.execute("DELETE FROM projects WHERE id = ?", (pid,))
        self._delete_assets(self._asset_refs(json.loads(row["data"])))
        return self.send_json({"ok": True})


def main():
    ap = argparse.ArgumentParser(description="Run the Humanus research library.")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    ap.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    ap.add_argument("--set-owner", metavar="ID",
                    help="make this account the site owner (can change the home-page photo/video), then exit")
    args = ap.parse_args()
    init_db()
    if args.set_owner:
        with db() as conn:
            u = conn.execute("SELECT id, username FROM users WHERE username = ?", (args.set_owner,)).fetchone()
        if not u:
            raise SystemExit(f"  No account with ID '{args.set_owner}'.")
        set_setting("owner_id", u["id"])
        print(f"  '{u['username']}' is now the site owner.")
        return
    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    url = f"http://{'localhost' if args.host in ('127.0.0.1', '0.0.0.0') else args.host}:{args.port}"
    print(f"\n  Humanus is running → {url}\n  Press Ctrl+C to stop.\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")


if __name__ == "__main__":
    main()
