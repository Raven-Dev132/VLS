const session = require("express-session");
const Database = require("better-sqlite3");

class BetterSQLiteSessionStore extends session.Store {
  constructor(filename) {
    super();

    this.db = new Database(filename);
    this.db.pragma("busy_timeout = 5000");

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid PRIMARY KEY,
        expired,
        sess
      )
    `);

    this.getStatement = this.db.prepare(
      "SELECT sess FROM sessions WHERE sid = ? AND expired >= ?"
    );

    this.setStatement = this.db.prepare(
      "INSERT OR REPLACE INTO sessions (sid, expired, sess) VALUES (?, ?, ?)"
    );

    this.destroyStatement = this.db.prepare(
      "DELETE FROM sessions WHERE sid = ?"
    );

    this.touchStatement = this.db.prepare(
      "UPDATE sessions SET expired = ? WHERE sid = ?"
    );

    this.cleanupStatement = this.db.prepare(
      "DELETE FROM sessions WHERE expired < ?"
    );

    this.cleanupStatement.run(Date.now());

    this.cleanupTimer = setInterval(() => {
      this.cleanupStatement.run(Date.now());
    }, 24 * 60 * 60 * 1000);

    this.cleanupTimer.unref();
  }

  get(sid, callback) {
    try {
      const row = this.getStatement.get(sid, Date.now());
      callback(null, row ? JSON.parse(row.sess) : null);
    } catch (error) {
      callback(error);
    }
  }

  set(sid, sess, callback) {
    try {
      const now = Date.now();
      const expired = sess.cookie?.expires
        ? new Date(sess.cookie.expires).getTime()
        : now + (sess.cookie?.maxAge || 86400000);

      this.setStatement.run(sid, expired, JSON.stringify(sess));
      if (callback) callback(null);
    } catch (error) {
      if (callback) callback(error);
    }
  }

  destroy(sid, callback) {
    try {
      this.destroyStatement.run(sid);
      if (callback) callback(null);
    } catch (error) {
      if (callback) callback(error);
    }
  }

  touch(sid, sess, callback) {
    try {
      const expired = sess.cookie?.expires
        ? new Date(sess.cookie.expires).getTime()
        : Date.now() + (sess.cookie?.maxAge || 86400000);

      this.touchStatement.run(expired, sid);
      if (callback) callback(null);
    } catch (error) {
      if (callback) callback(error);
    }
  }

  length(callback) {
    try {
      const result = this.db.prepare(
        "SELECT COUNT(*) AS count FROM sessions"
      ).get();

      callback(null, result.count);
    } catch (error) {
      callback(error);
    }
  }

  clear(callback) {
    try {
      this.db.prepare("DELETE FROM sessions").run();
      if (callback) callback(null);
    } catch (error) {
      if (callback) callback(error);
    }
  }

  close() {
    clearInterval(this.cleanupTimer);
    this.db.close();
  }
}

module.exports = BetterSQLiteSessionStore;
