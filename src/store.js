// Tiny external store backed by localStorage (no backend). Every write goes through the functions here,
// and every write that matters is recorded in the audit log from this one place.
import { useSyncExternalStore } from 'react';
import { MASTERS, TYPES, metaOf } from './schema.js';
import { makeSeed, SEED_VERSION } from './seed.js';
import { agendaLabel, agendaOf } from './lib/agenda.js';
import { activeDelegationFor, validateDelegation } from './lib/delegation.js';
import { makeEmail, nextControlNo } from './lib/letter.js';
import { replaceKeyword } from './lib/keywords.js';
import { splitKeywords, uniqueKeywords } from './lib/text.js';

const DB_KEY = 'plm-rms-db';
const SESSION_KEY = 'plm-rms-session';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full/blocked: keep in memory */ } };

function loadDb() {
  const saved = read(DB_KEY);
  if (saved && saved.version === SEED_VERSION) return saved; // version bump discards stale demo data
  const fresh = makeSeed();
  write(DB_KEY, fresh);
  return fresh;
}

let state = { db: loadDb(), session: read(SESSION_KEY) };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

export const useStore = () => useSyncExternalStore(subscribe, () => state);
export const getState = () => state;

const setDb = (db) => { state = { ...state, db }; write(DB_KEY, db); emit(); };
const setSession = (session) => { state = { ...state, session }; if (session) write(SESSION_KEY, session); else localStorage.removeItem(SESSION_KEY); emit(); };

// Forces every subscriber to re-render (used when a delegation starts or ends while someone is signed in).
export const refresh = () => { state = { ...state }; emit(); };

// The signed-in user. While an administrator's delegation covers today, the delegate is returned with admin rights and an
// `actingFor` marker; every permission check goes through here, so access starts and stops with the dates. Never written back to db.users.
let acting = { base: null, d: null, user: null };
export const getUser = (s = state) => {
  const u = s.db.users.find((x) => x.id === s.session?.userId && x.status === 'active');
  if (!u) return null;
  const d = u.role === 'admin' ? null : activeDelegationFor(s.db, u.id);
  if (!d) return u;
  if (acting.base !== u || acting.d !== d) {
    const admin = s.db.users.find((x) => x.id === d.adminId);
    acting = { base: u, d, user: { ...u, role: 'admin', baseRole: u.role, college: null, actingFor: { id: d.adminId, name: admin?.name || 'the Administrator', until: d.endDate, delegationId: d.id } } };
  }
  return acting.user;
};
export const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// Append an audit entry (newest first, capped). `db` is the db being written.
function withAudit(db, user, e) {
  const entry = {
    id: newId('a'), ts: new Date().toISOString(), userId: user?.id || null, userName: user?.name || e.userName || 'Anonymous',
    role: user ? user.baseRole || user.role : null, actingFor: user?.actingFor?.name || null, college: null, recordId: null, recordTitle: '', ...e,
  };
  return { ...db, audit: [entry, ...db.audit].slice(0, 2000) };
}
const collegeOfRecord = (db, r) => r.college || db.offices.find((o) => o.id === r.office)?.college || null;

// ─── Session ───────────────────────────────────────────────────────────────────
export function login(email, password) {
  const { db } = state;
  const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
  if (!u || u.password !== password) return { ok: false, error: 'Incorrect email or password.' };
  if (u.status !== 'active') return { ok: false, error: 'This account has been deactivated. Please contact the Research Office.' };
  const now = new Date().toISOString();
  const users = db.users.map((x) => (x.id === u.id ? { ...x, lastLogin: now } : x));
  const d = activeDelegationFor(db, u.id);
  const adminName = d && db.users.find((x) => x.id === d.adminId)?.name;
  setDb(withAudit({ ...db, users }, u, { action: 'login', module: 'Authentication', summary: d ? `Signed in as delegate for ${adminName} (until ${d.endDate})` : 'Signed in', college: u.college }));
  setSession({ userId: u.id, lastActive: Date.now() });
  return { ok: true, user: u };
}

export function logout(reason) {
  const u = getUser();
  if (u) setDb(withAudit(state.db, u, { action: 'logout', module: 'Authentication', summary: reason || 'Signed out', college: u.college }));
  setSession(null);
}

// Idle tracking is deliberately not a store update (would re-render on every mouse move).
export const touch = () => { if (state.session) { state.session.lastActive = Date.now(); write(SESSION_KEY, state.session); } };

export function requestPasswordReset(email) {
  const u = state.db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
  if (u) setDb(withAudit(state.db, null, { userName: u.name, action: 'reset-request', module: 'Authentication', summary: `Password reset requested for ${u.email}` }));
  return !!u;
}

// ─── Research records ──────────────────────────────────────────────────────────
const DIFF_FIELDS = { title: 'title', authors: 'authors', honorifics: 'author titles', email: 'email address', abstract: 'abstract', keywords: 'keywords', college: 'course', office: 'office',
  course: 'program', year: 'academic year', semester: 'semester', funded: 'funding', fundingAgency: 'funding agency', event: 'event', venue: 'venue', eventDate: 'event date', journal: 'journal',
  issn: 'ISSN', volume: 'volume', yearPublished: 'year published', doi: 'DOI', indexing: 'journal type', journalTypeOther: 'journal type (other)', authorKind: 'author type', driveLink: 'Google Drive link' };

// Saving a new record uploads it: status "uploaded", a Control Number and a (simulated) Acknowledgement Letter email.
export function saveRecord(rec) {
  const user = getUser();
  const { db } = state;
  const existing = db.records.find((r) => r.id === rec.id);
  const now = new Date().toISOString();
  let saved; let records; let summary; let emails = db.emails;
  if (existing) {
    const changed = Object.keys(DIFF_FIELDS).filter((k) => JSON.stringify(existing[k] ?? null) !== JSON.stringify(rec[k] ?? null)).map((k) => DIFF_FIELDS[k]);
    saved = { ...existing, ...rec, status: 'uploaded', updatedAt: now, updatedBy: user.id };
    records = db.records.map((r) => (r.id === saved.id ? saved : r));
    summary = changed.length ? `Updated: ${changed.join(', ')}` : 'Saved with no changes';
  } else {
    const t = TYPES[rec.type];
    const n = db.records.filter((r) => r.type === rec.type).reduce((m, r) => Math.max(m, parseInt(r.id.split('-')[1], 10) || 0), 0) + 1;
    // the email log is counted too: it keeps the numbers of deleted papers, so a Control Number is never reused
    saved = { ...rec, id: `${t.prefix}-${String(n).padStart(4, '0')}`, status: 'uploaded', controlNo: nextControlNo([...db.records, ...db.emails]), createdAt: now, createdBy: user.id, updatedAt: now, updatedBy: user.id };
    records = [saved, ...db.records];
    emails = [{ id: newId('m'), ...makeEmail({ ...db, records }, saved) }, ...db.emails];
    summary = `Uploaded and accredited. Acknowledgement Letter ${saved.controlNo} emailed to ${saved.email}`;
  }
  const keywords = uniqueKeywords([...db.keywords, ...splitKeywords(saved.keywords)]); // new ones join the shared library
  setDb(withAudit({ ...db, records, emails, keywords }, user, { action: existing ? 'update' : 'create', module: TYPES[saved.type].label, recordId: saved.id,
    recordTitle: saved.title, summary, kind: metaOf(saved).people, college: collegeOfRecord(db, saved) }));
  return saved;
}

// Administrator's manual correction of the automatic Research Agenda tag (`null` goes back to automatic tagging).
export function setAgendaOverride(id, value) {
  const user = getUser();
  const { db } = state;
  const r = db.records.find((x) => x.id === id);
  if (!r || user.role !== 'admin') return;
  const before = agendaOf(r);
  const override = value ? { agenda: value.agenda, sustainable: !!value.sustainable, by: user.id, at: new Date().toISOString() } : null;
  const after = override ? { agenda: override.agenda, sustainable: override.sustainable } : agendaOf({ ...r, agendaOverride: null });
  const fmt = (a) => `${agendaLabel(a.agenda)} · Sustainability ${a.sustainable ? 'Yes' : 'No'}`;
  setDb(withAudit({ ...db, records: db.records.map((x) => (x.id === id ? { ...x, agendaOverride: override } : x)) }, user, { action: 'update', module: TYPES[r.type].label, recordId: r.id, recordTitle: r.title,
    summary: override ? `Research Agenda corrected: ${fmt(before)} → ${fmt(after)}` : `Research Agenda reset to automatic tagging (${fmt(after)})`, kind: metaOf(r).people, college: collegeOfRecord(db, r) }));
}

// Rev 7: move papers out of a deactivated course. moves = [{ id, college, course }] (course = program, needed for Student Research).
// Each moved paper keeps a history note ("Moved from … on …") and gets an audit entry; counts and reports follow because they are computed from the records.
export function reassignRecords(moves, mode) {
  const user = getUser();
  const { db } = state;
  const now = new Date().toISOString();
  const college = (id) => db.colleges.find((c) => c.id === id);
  const byId = new Map(moves.map((m) => [m.id, m]));
  const moved = [];
  const records = db.records.map((r) => {
    const m = byId.get(r.id);
    const to = m && college(m.college);
    if (!m || !to || to.active === false || !r.college || r.college === m.college) return r;
    moved.push({ r, from: college(r.college), to });
    return { ...r, college: m.college, course: TYPES[r.type].course ? m.course || null : r.course,
      moveNotes: [...(r.moveNotes || []), { from: r.college, fromProgram: r.course || null, to: m.college, toProgram: TYPES[r.type].course ? m.course || null : null, at: now, by: user.id, mode }] };
  });
  let next = { ...db, records };
  moved.forEach(({ r, from, to }) => { next = withAudit(next, user, { action: 'move', module: TYPES[r.type].label, recordId: r.id, recordTitle: r.title, summary: `Moved from ${from.abbr} to ${to.abbr} (${mode})`, kind: metaOf(r).people, college: to.id }); });
  if (moved.length) next = withAudit(next, user, { action: 'move', module: 'Courses', recordTitle: `${moved.length} paper${moved.length === 1 ? '' : 's'}`, summary: `${mode === 'merge' ? 'Merged' : 'Split'}: ${moved.length} paper${moved.length === 1 ? '' : 's'} moved out of ${[...new Set(moved.map((x) => x.from.abbr))].join(', ')}` });
  setDb(next);
  return moved.length;
}

export function deleteRecord(id) {
  const user = getUser();
  const { db } = state;
  const r = db.records.find((x) => x.id === id);
  if (!r) return;
  setDb(withAudit({ ...db, records: db.records.filter((x) => x.id !== id) }, user, { action: 'delete', module: TYPES[r.type].label,
    recordId: r.id, recordTitle: r.title, summary: 'Record deleted', kind: metaOf(r).people, college: collegeOfRecord(db, r) }));
}

// Keyword library clean-up (administrator only): merge/rename, or remove when `to` is empty.
export function changeKeyword(from, to) {
  const user = getUser();
  if (user.role !== 'admin') return { error: 'Only the administrator can clean up keywords.' };
  const res = replaceKeyword(state.db, from, to);
  if (res.error) return res;
  const papers = `${res.changed} paper${res.changed === 1 ? '' : 's'}`;
  setDb(withAudit(res.db, user, { action: res.target ? 'update' : 'delete', module: 'Keyword Library', recordTitle: from,
    summary: res.target ? `Keyword “${from}” merged into “${res.target}” (${papers})` : `Keyword “${from}” removed (${papers})` }));
  return res;
}

// ─── Master data ───────────────────────────────────────────────────────────────
// How many other rows reference this master entry (drives the "in use" delete block).
export function usageCount(db, entity, id) {
  return MASTERS[entity].refs.reduce((n, [coll, field, isArray]) => n + (db[coll] || []).filter((row) => (isArray ? (row[field] || []).includes(id) : row[field] === id)).length, 0);
}

export function saveMaster(entity, item) {
  const user = getUser();
  const { db } = state;
  const cfg = MASTERS[entity];
  const label = (it) => it[cfg.fields[0].key];
  const isNew = !item.id;
  const next = { ...item };
  if (isNew) next.id = entity === 'academicYears' ? item.label : newId(entity.slice(0, 3));
  if (isNew && db[entity].some((x) => x.id === next.id)) return { ok: false, errors: { [cfg.fields[0].key]: `${cfg.singular} already exists.` } };
  const list = isNew ? [next, ...db[entity]] : db[entity].map((x) => (x.id === next.id ? next : x));
  setDb(withAudit({ ...db, [entity]: list }, user, { action: isNew ? 'create' : 'update', module: `Maintenance · ${cfg.title}`, recordId: next.id, recordTitle: label(next), summary: isNew ? `${cfg.singular} added` : `${cfg.singular} updated` }));
  return { ok: true, item: next };
}

export function deleteMaster(entity, id) {
  const user = getUser();
  const { db } = state;
  const cfg = MASTERS[entity];
  const item = db[entity].find((x) => x.id === id);
  const used = usageCount(db, entity, id);
  if (used) return { ok: false, error: `“${item[cfg.fields[0].key]}” is used by ${used} other record${used > 1 ? 's' : ''} and cannot be deleted. Deactivate it instead.` };
  setDb(withAudit({ ...db, [entity]: db[entity].filter((x) => x.id !== id) }, user, { action: 'delete', module: `Maintenance · ${cfg.title}`, recordId: id, recordTitle: item[cfg.fields[0].key], summary: `${cfg.singular} deleted` }));
  return { ok: true };
}

// ─── Users & settings ──────────────────────────────────────────────────────────
export function saveUser(u) {
  const actor = getUser();
  const { db } = state;
  const email = u.email.trim().toLowerCase();
  const prev = db.users.find((x) => x.id === u.id);
  if (actor.actingFor && (u.role === 'admin' || prev?.role === 'admin')) return { ok: false, errors: { role: 'A delegate cannot create, edit or deactivate administrator accounts.' } };
  if (db.users.some((x) => x.email.toLowerCase() === email && x.id !== u.id)) return { ok: false, errors: { email: 'This email is already used by another account.' } };
  const isNew = !u.id;
  const next = { ...u, email, id: u.id || newId('u') };
  const old = db.users.find((x) => x.id === next.id);
  const users = isNew ? [...db.users, { lastLogin: null, ...next }] : db.users.map((x) => (x.id === next.id ? { ...x, ...next } : x));
  let summary = isNew ? `Account created (${next.role})` : 'Account updated';
  if (old && old.role !== next.role) summary = `Role changed: ${old.role} → ${next.role}`;
  if (old && old.status !== next.status) summary = next.status === 'active' ? 'Account activated' : 'Account deactivated';
  setDb(withAudit({ ...db, users }, actor, { action: isNew ? 'create' : 'update', module: 'User Management', recordId: next.id, recordTitle: next.name, summary }));
  return { ok: true };
}

export function resetPassword(userId) {
  const actor = getUser();
  const { db } = state;
  const u = db.users.find((x) => x.id === userId);
  if (actor.actingFor && u.role === 'admin') return null; // a delegate cannot touch administrator accounts
  const temp = `Plm@${Math.floor(1000 + Math.random() * 9000)}`;
  setDb(withAudit({ ...db, users: db.users.map((x) => (x.id === userId ? { ...x, password: temp } : x)) }, actor, { action: 'update', module: 'User Management', recordId: userId, recordTitle: u.name, summary: 'Password reset by administrator' }));
  return temp;
}

export function saveSettings(settings) {
  setDb(withAudit({ ...state.db, settings }, getUser(), { action: 'update', module: 'System Settings', summary: 'System settings updated' }));
}

// ─── Admin leave delegation (Rev 2) ────────────────────────────────────────────
const isRealAdmin = (u) => u?.role === 'admin' && !u.actingFor;
export function saveDelegation(f) {
  const actor = getUser();
  const { db } = state;
  if (!isRealAdmin(actor)) return { ok: false, errors: { delegateId: 'Only the administrator can assign a delegate.' } };
  const errors = validateDelegation(f, db);
  if (Object.keys(errors).length) return { ok: false, errors };
  const delegate = db.users.find((u) => u.id === f.delegateId);
  const d = { id: newId('d'), adminId: actor.id, delegateId: f.delegateId, startDate: f.startDate, endDate: f.endDate, note: (f.note || '').trim(), createdAt: new Date().toISOString(), revokedAt: null };
  setDb(withAudit({ ...db, delegations: [d, ...(db.delegations || [])] }, actor, { action: 'delegate-assign', module: 'Leave Delegation', recordTitle: delegate.name,
    summary: `Delegated administrator access to ${delegate.name} from ${d.startDate} to ${d.endDate}` }));
  return { ok: true };
}
export function revokeDelegation(id) {
  const actor = getUser();
  const { db } = state;
  const d = (db.delegations || []).find((x) => x.id === id);
  if (!d || d.revokedAt || !isRealAdmin(actor)) return false;
  const delegate = db.users.find((u) => u.id === d.delegateId);
  setDb(withAudit({ ...db, delegations: db.delegations.map((x) => (x.id === id ? { ...x, revokedAt: new Date().toISOString() } : x)) }, actor, { action: 'delegate-revoke', module: 'Leave Delegation',
    recordTitle: delegate?.name || '', summary: `Revoked ${delegate?.name || 'the delegate'}'s administrator access (was ${d.startDate} to ${d.endDate})` }));
  return true;
}

export function logExport(title, format, count) {
  setDb(withAudit(state.db, getUser(), { action: 'export', module: 'Export', recordTitle: title, summary: `Exported ${count} row${count === 1 ? '' : 's'} to ${format}`, college: getUser()?.college || null }));
}

export function resetDemoData() {
  const fresh = makeSeed();
  write(DB_KEY, fresh);
  localStorage.removeItem(SESSION_KEY);
  state = { db: fresh, session: null };
  emit();
}
