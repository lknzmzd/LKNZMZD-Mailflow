-- Proposed D1 schema. Not connected to public endpoints.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, issuer TEXT NOT NULL, subject TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(issuer,subject)
);
CREATE TABLE IF NOT EXISTS workspaces (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS memberships (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('owner','editor','viewer')),
 PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS records (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 id TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('Email','Template','Follow-up','Attachment')),
 title TEXT NOT NULL, contact TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '',
 priority TEXT NOT NULL CHECK(priority IN ('Low','Normal','High')),
 status TEXT NOT NULL CHECK(status IN ('Open','Waiting','Done')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at TEXT,
 PRIMARY KEY(workspace_id,id)
);
CREATE INDEX IF NOT EXISTS records_due ON records(workspace_id,due);
CREATE INDEX IF NOT EXISTS memberships_user ON memberships(user_id);

CREATE TABLE IF NOT EXISTS ai_usage (
 user_id TEXT NOT NULL, day TEXT NOT NULL, requests INTEGER NOT NULL CHECK(requests>=0),
 PRIMARY KEY(user_id,day)
);
CREATE TABLE IF NOT EXISTS ai_daily_total (
 day TEXT PRIMARY KEY, requests INTEGER NOT NULL CHECK(requests>=0)
);
