// Focus loss is a signal, not proof of cheating. One away/return episode has one ID.
export class DepartureGuard {
  constructor({ onLeave, onReturn, onResume, target = window, documentTarget = document, storage, grace = 1000 }) {
    if (!storage) { try { storage = globalThis.sessionStorage; } catch { /* Browser storage may be disabled. */ } }
    Object.assign(this, { onLeave, onReturn, onResume, target, doc: documentTarget, storage, grace });
    this.active = false; this.attemptId = null; this.current = null; this.records = []; this.busy = false;
    this.listen('blur', () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { if (!this.doc.hasFocus()) this.leave('blur'); }, this.grace);
    });
    this.listen('focus', () => this.resume());
    this.listen('online', () => { this.pump(); this.onResume?.(); });
    this.listen('pagehide', () => this.leave('pagehide', true));
    this.listen('pageshow', () => this.resume());
    this.doc.addEventListener('visibilitychange', () => this.doc.hidden ? this.leave('hidden') : this.resume());
  }
  listen(type, fn) { this.target.addEventListener(type, fn); }
  setAttempt(id) {
    if (this.attemptId === id) return;
    this.attemptId = id; this.current = null;
    try { this.records = JSON.parse(this.storage.getItem('materials-exam-departures') || '[]').filter(r => r.attemptId === id && typeof r.id === 'string'); } catch { this.records = []; }
    // A persisted open episode came from the previous page instance. Resume it once.
    for (const record of this.records) record.returned = true;
    this.persist(); this.pump();
  }
  setActive(active) { this.active = active; if (!active) clearTimeout(this.timer); }
  persist() { try { this.storage.setItem('materials-exam-departures', JSON.stringify(this.records)); } catch { /* Storage may be disabled; current-page tracking still works. */ } }
  leave(kind, keepalive = false) {
    clearTimeout(this.timer);
    if (!this.active || this.current || !this.attemptId) return;
    this.current = { id: crypto.randomUUID(), attemptId: this.attemptId, kind, returned: false, sent: false };
    this.records.push(this.current); this.persist(); this.pump(keepalive);
  }
  resume() {
    if (this.doc.hidden) return;
    // A visible background window has not returned to the exam yet.
    if (!this.doc.hasFocus()) { this.pump(); return; }
    clearTimeout(this.timer);
    if (this.current) { this.current.returned = true; this.current = null; this.persist(); }
    this.pump();
    if (this.active) this.onResume?.();
  }
  async pump(keepalive = false) {
    if (this.busy) { this.pumpAgain = true; return; }
    if (!this.records.length) return;
    this.busy = true;
    try {
      for (const record of [...this.records]) {
        if (!record.sent) { await this.onLeave(record, keepalive); record.sent = true; this.persist(); }
        if (record.returned) {
          await this.onReturn(record);
          this.records = this.records.filter(r => r !== record); this.persist();
        }
      }
    } catch { /* Retry the same episode ID on return/online; never add a new count for a retry. */ }
    finally {
      this.busy = false;
      if (this.pumpAgain) { this.pumpAgain = false; queueMicrotask(() => this.pump()); }
    }
  }
}
