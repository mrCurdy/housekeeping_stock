/**
 * Append-only list. Never edit an applied migration — add a new one with the next id.
 *
 * No foreign keys: restoring a backup must accept rows that point at removed things (counts of a
 * removed room, ticks of an old task), so the repos delete dependent rows themselves.
 * `pos` is the display order of a list (0, 1, 2…).
 */
export const migrations: { id: number; name: string; sql: string }[] = [
  {
    id: 1,
    name: 'init',
    sql: `
      CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL);
      CREATE TABLE multipliers (
        item_id TEXT NOT NULL,
        group_id TEXT NOT NULL,
        qty REAL NOT NULL,
        PRIMARY KEY (item_id, group_id)
      );
      CREATE TABLE records (
        item_id TEXT NOT NULL,
        date TEXT NOT NULL,
        c REAL, i REAL, m REAL, mc REAL,
        PRIMARY KEY (item_id, date)
      );

      CREATE TABLE groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL);
      CREATE TABLE departures (
        group_id TEXT NOT NULL,
        date TEXT NOT NULL,
        d REAL NOT NULL,
        PRIMARY KEY (group_id, date)
      );

      CREATE TABLE locations (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL);
      CREATE TABLE counts (
        date TEXT NOT NULL,
        location_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        value REAL NOT NULL,
        PRIMARY KEY (date, location_id, item_id)
      );
      CREATE INDEX idx_counts_item ON counts(item_id);

      CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        added TEXT,
        removed TEXT,
        earlier_json TEXT,
        pos INTEGER NOT NULL
      );
      CREATE TABLE checks (
        date TEXT NOT NULL,
        task_id TEXT NOT NULL,
        at TEXT NOT NULL,
        PRIMARY KEY (date, task_id)
      );
      CREATE TABLE notes (date TEXT PRIMARY KEY, text TEXT NOT NULL);

      CREATE TABLE pins (role TEXT PRIMARY KEY, hash TEXT NOT NULL);
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        link_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE qr_links (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
    `,
  },
  {
    id: 2,
    name: 'stock cards',
    sql: 'CREATE TABLE stock_cards (id TEXT PRIMARY KEY, pos INTEGER NOT NULL);',
  },
  {
    id: 3,
    name: 'settings',
    sql: 'CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);',
  },
  {
    id: 4,
    name: 'checklist groups',
    sql: `
      CREATE TABLE task_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL);
      INSERT INTO task_groups (id, name, pos) VALUES ('default', '', 0);
      ALTER TABLE tasks ADD COLUMN group_id TEXT;
      UPDATE tasks SET group_id = 'default';
    `,
  },
  {
    id: 5,
    name: 'room cards',
    sql: `
      CREATE TABLE rooms (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, type_id TEXT, note TEXT);
      CREATE TABLE room_types (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL);
      CREATE TABLE room_units (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL);
      CREATE TABLE room_statuses (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        pos INTEGER NOT NULL
      );
      CREATE TABLE unit_status (
        room_id TEXT NOT NULL,
        unit_id TEXT NOT NULL,
        status_id TEXT NOT NULL,
        by TEXT NOT NULL,
        at TEXT NOT NULL,
        note TEXT,
        PRIMARY KEY (room_id, unit_id)
      );
      CREATE TABLE cleanings (room_id TEXT NOT NULL, date TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL);
      CREATE INDEX cleanings_room ON cleanings (room_id, date);
    `,
  },
  {
    id: 6,
    name: 'worker becomes housekeeper',
    sql: `
      UPDATE pins SET role = 'housekeeper' WHERE role = 'worker';
      UPDATE sessions SET role = 'housekeeper' WHERE role = 'worker';
    `,
  },
  {
    // Per-language name versions as JSON ({ en?, et?, ru? }); NULL = none. `name` stays the base.
    id: 7,
    name: 'localized names',
    sql: `
      ALTER TABLE items ADD COLUMN names TEXT;
      ALTER TABLE room_types ADD COLUMN names TEXT;
      ALTER TABLE room_units ADD COLUMN names TEXT;
      ALTER TABLE room_statuses ADD COLUMN names TEXT;
    `,
  },
  {
    id: 8,
    name: 'room unit groups',
    // Units had no group: they all go, in their order, into one group created only if any exist
    sql: `
      CREATE TABLE room_unit_groups (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL, names TEXT
      );
      ALTER TABLE room_units ADD COLUMN group_id TEXT;
      INSERT INTO room_unit_groups (id, name, pos)
        SELECT 'units', '', 0 WHERE EXISTS (SELECT 1 FROM room_units);
      UPDATE room_units SET group_id = 'units';
    `,
  },
  {
    // The QR code opened a today-only `counter` session; it now opens a housekeeper one
    id: 9,
    name: 'qr counter becomes housekeeper',
    sql: `UPDATE sessions SET role = 'housekeeper' WHERE role = 'counter';`,
  },
  {
    // Notes left with a general cleaning; never pruned. Newest first = ROOM_NOTE_ORDER
    id: 10,
    name: 'room notes',
    sql: `
      CREATE TABLE room_notes (
        id TEXT PRIMARY KEY, room_id TEXT NOT NULL, date TEXT NOT NULL, by TEXT NOT NULL,
        text TEXT NOT NULL, at TEXT NOT NULL
      );
      CREATE INDEX room_notes_room ON room_notes (room_id, date);
    `,
  },
  {
    // The Team stage: members, task library, day tasks (copies), schedule. `pos` = display order
    id: 11,
    name: 'team',
    sql: `
      CREATE TABLE team_members (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
        pos INTEGER NOT NULL
      );
      CREATE TABLE team_templates (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
        minutes REAL NOT NULL, points REAL NOT NULL, special INTEGER NOT NULL DEFAULT 0,
        pos INTEGER NOT NULL
      );
      CREATE TABLE team_day_tasks (
        id TEXT PRIMARY KEY, date TEXT NOT NULL, template_id TEXT, title TEXT NOT NULL,
        description TEXT NOT NULL, minutes REAL NOT NULL, points REAL NOT NULL,
        special INTEGER NOT NULL DEFAULT 0, member_id TEXT, done_at TEXT, pos INTEGER NOT NULL
      );
      CREATE INDEX team_day_tasks_date ON team_day_tasks (date);
      CREATE TABLE team_schedule (
        member_id TEXT NOT NULL, date TEXT NOT NULL, hours REAL NOT NULL,
        PRIMARY KEY (member_id, date)
      );
    `,
  },
  {
    // Personal member PINs (auth storage, not in backups) and the member a session belongs to
    id: 12,
    name: 'member pins',
    sql: `
      CREATE TABLE member_pins (member_id TEXT PRIMARY KEY, hash TEXT NOT NULL);
      ALTER TABLE sessions ADD COLUMN member_id TEXT;
    `,
  },
  {
    // A member's own 100 % fireworks as JSON ({ text?, colors?, off? }); NULL = the defaults
    id: 13,
    name: 'member salute',
    sql: `ALTER TABLE team_members ADD COLUMN salute TEXT;`,
  },
  {
    // A member's own app colours as JSON ({ palette?, theme? }); NULL = the defaults
    id: 14,
    name: 'member look',
    sql: `ALTER TABLE team_members ADD COLUMN look TEXT;`,
  },
  {
    // One per card: a task whose copies are never merged into "×n" (copied into each day task)
    id: 15,
    name: 'task single',
    sql: `
      ALTER TABLE team_templates ADD COLUMN single INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE team_day_tasks ADD COLUMN single INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    // The built-in General cleaning task: kind 'cleaning' on templates (copied to day tasks) and the
    // room a cleaning day task is for (no FK: the room may be removed later)
    id: 16,
    name: 'general cleaning task',
    sql: `
      ALTER TABLE team_templates ADD COLUMN kind TEXT;
      ALTER TABLE team_day_tasks ADD COLUMN kind TEXT;
      ALTER TABLE team_day_tasks ADD COLUMN room_id TEXT;
      UPDATE team_templates SET pos = pos + 1;
      INSERT INTO team_templates (id, title, description, minutes, points, special, single, kind, pos)
        VALUES ('tpl-general-cleaning', '', '', 60, 60, 0, 1, 'cleaning', 0);
    `,
  },
  {
    // The daily plan, versioned by date (template ids as a JSON array, in Day order), and the days
    // already filled from it or edited (never refilled; days planned before this count as filled)
    id: 17,
    name: 'team daily plan',
    sql: `
      CREATE TABLE team_plans (from_date TEXT PRIMARY KEY, template_ids TEXT NOT NULL);
      CREATE TABLE team_days_filled (date TEXT PRIMARY KEY);
      INSERT INTO team_days_filled (date) SELECT DISTINCT date FROM team_day_tasks;
    `,
  },
  {
    // #048: no automatic daily plan any more (a new day starts empty)
    id: 18,
    name: 'drop team daily plan',
    sql: `
      DROP TABLE team_plans;
      DROP TABLE team_days_filled;
    `,
  },
  {
    // #053: a library task's card colour (a `RoomColor`; NULL = none)
    id: 19,
    name: 'team template colour',
    sql: `ALTER TABLE team_templates ADD COLUMN color TEXT;`,
  },
  {
    // #054: a member's board colour (a `RoomColor`; NULL = none), admin only
    id: 20,
    name: 'team member colour',
    sql: `ALTER TABLE team_members ADD COLUMN color TEXT;`,
  },
  {
    // #055: a library task's per-language title and description versions (JSON; NULL = none)
    id: 21,
    name: 'team template title versions',
    sql: `
      ALTER TABLE team_templates ADD COLUMN titles TEXT;
      ALTER TABLE team_templates ADD COLUMN descriptions TEXT;
    `,
  },
  {
    // #065: named Day templates (tasks: JSON array of `DayTemplateTask`, Day order) and the
    // template each day was saved from or chosen with
    id: 22,
    name: 'team day templates',
    sql: `
      CREATE TABLE team_day_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        pos INTEGER NOT NULL,
        tasks TEXT NOT NULL
      );
      CREATE TABLE team_day_template_of (date TEXT PRIMARY KEY, template_id TEXT NOT NULL);
    `,
  },
  {
    // #068: a library task's "last done" tracking: due every N days (NULL = off)
    id: 23,
    name: 'team template every days',
    sql: `ALTER TABLE team_templates ADD COLUMN every_days INTEGER;`,
  },
  {
    // Guides: guides with localized titles, their topics (photo list and checklist as JSON),
    // photo bytes (full + 480px thumbnail), per-member read marks and a library task's topic link
    id: 24,
    name: 'guides',
    sql: `
      CREATE TABLE guides (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        titles TEXT,
        pos INTEGER NOT NULL
      );
      CREATE TABLE guide_topics (
        id TEXT PRIMARY KEY,
        guide_id TEXT NOT NULL,
        title TEXT NOT NULL,
        titles TEXT,
        text TEXT NOT NULL DEFAULT '',
        texts TEXT,
        photos TEXT NOT NULL DEFAULT '[]',
        checklist TEXT,
        revised_at TEXT NOT NULL,
        pos INTEGER NOT NULL
      );
      CREATE INDEX idx_guide_topics_guide ON guide_topics (guide_id, pos);
      CREATE TABLE guide_images (
        id TEXT PRIMARY KEY,
        mime TEXT NOT NULL,
        w INTEGER NOT NULL,
        h INTEGER NOT NULL,
        data BLOB NOT NULL,
        thumb BLOB NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE guide_reads (
        member_id TEXT NOT NULL,
        topic_id TEXT NOT NULL,
        read_at TEXT NOT NULL,
        PRIMARY KEY (member_id, topic_id)
      );
      ALTER TABLE team_templates ADD COLUMN guide_topic_id TEXT;
    `,
  },
];
