// Stamps on the paper's "coming soon" page (ADR 022): one per account per open pull request, in D1.
// Who stamped never leaves this file; a pull request's stamps go when it closes.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS pr_stamps (n INTEGER NOT NULL, pr INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (n, pr))`,
  `CREATE INDEX IF NOT EXISTS pr_stamps_pr ON pr_stamps (pr)`,
];

export class StampStore {
  constructor(db) {
    this.db = db;
    this.setup = null;
  }
  ready() {
    this.setup ||= this.db.batch(SCHEMA.map((sql) => this.db.prepare(sql))).catch((e) => ((this.setup = null), Promise.reject(e)));
    return this.setup;
  }
  /** @returns {Promise<Map<number, number>>} pull request -> stamps */
  async counts() {
    await this.ready();
    const { results } = await this.db.prepare("SELECT pr, COUNT(*) AS c FROM pr_stamps GROUP BY pr").all();
    return new Map(results.map((r) => [r.pr, r.c]));
  }
  /** @returns {Promise<number[]>} the pull requests account `n` stamped */
  async mine(n) {
    await this.ready();
    const { results } = await this.db.prepare("SELECT pr FROM pr_stamps WHERE n = ?").bind(n).all();
    return results.map((r) => r.pr);
  }
  /** @returns {Promise<number>} the pull request's stamps after the change */
  async set(n, pr, on) {
    await this.ready();
    const write = on
      ? this.db.prepare("INSERT OR IGNORE INTO pr_stamps (n, pr, created_at) VALUES (?, ?, ?)").bind(n, pr, Date.now())
      : this.db.prepare("DELETE FROM pr_stamps WHERE n = ? AND pr = ?").bind(n, pr);
    const [, count] = await this.db.batch([write, this.db.prepare("SELECT COUNT(*) AS c FROM pr_stamps WHERE pr = ?").bind(pr)]);
    return count.results[0]?.c | 0;
  }
  /** Drops the stamps of every pull request not in `open`: only with the whole list of open ones. */
  async keepOnly(open) {
    await this.ready();
    await this.db.prepare("DELETE FROM pr_stamps WHERE pr NOT IN (SELECT value FROM json_each(?))").bind(JSON.stringify(open)).run();
  }
  async forget(pr) {
    await this.ready();
    await this.db.prepare("DELETE FROM pr_stamps WHERE pr = ?").bind(pr).run();
  }
}
