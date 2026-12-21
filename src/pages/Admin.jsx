// Administration: Users & Roles, Leave Delegation, Email Log, Audit Log (read-only), System Settings.
import React, { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Badge, Btn, Card, CardTitle, ConfirmModal, EmptyState, FilterSelect, FormField, Icon, IconBtn, Input, Modal, PageHeader, Pager, SearchInput, Select, Tabs, useToast } from '../components/ui.jsx';
import ExportMenu from '../components/ExportMenu.jsx';
import LetterModal from '../components/Letter.jsx';
import { changeKeyword, getUser, resetDemoData, resetPassword, revokeDelegation, saveDelegation, saveSettings, saveUser, useStore } from '../store.js';
import { ROLES, UNIT } from '../schema.js';
import { isAdmin, isRealAdmin } from '../perm.js';
import { byId, fmtDate, fmtDateTime, fullName, nameOf } from '../lib/data.js';
import { STATUS_BADGE, delegationStatus } from '../lib/delegation.js';
import { KEYWORD_MAX_LENGTH, ymd } from '../lib/text.js';
import { validateUser } from '../lib/validate.js';
import { keywordLibrary } from '../lib/keywords.js';
import NotFound from './NotFound.jsx';

const SECTIONS = { users: 'Users & Roles', delegation: 'Leave Delegation', emails: 'Email Log', keywords: 'Keyword Library', audit: 'Audit Log', settings: 'System Settings' };

export default function Admin() {
  const { section } = useParams();
  const user = getUser(useStore());
  if (!section) return <Navigate to={isAdmin(user) ? '/admin/users' : '/admin/audit'} replace />;
  if (!SECTIONS[section]) return <NotFound />;
  if (section === 'delegation' && !isRealAdmin(user)) return <Navigate to="/admin/users" replace />; // a delegate cannot hand the access on
  const tabs = Object.entries(SECTIONS).filter(([k]) => k === 'audit' || (k === 'delegation' ? isRealAdmin(user) : isAdmin(user))).map(([k, label]) => ({ id: k, label, to: `/admin/${k}` }));
  return (
    <div className="page">
      <PageHeader title="Administration" subtitle="User accounts, leave delegation, the email log, saved keywords, the audit trail and system configuration." />
      <div style={{ marginBottom: 16 }}><Tabs items={tabs} active={section} /></div>
      {section === 'users' && <Users />}
      {section === 'delegation' && <Delegation />}
      {section === 'emails' && <EmailLog />}
      {section === 'keywords' && <Keywords />}
      {section === 'audit' && <AuditLog />}
      {section === 'settings' && <Settings />}
    </div>
  );
}

// ─── Users & roles ─────────────────────────────────────────────────────────────
function Users() {
  const state = useStore();
  const { db } = state;
  const me = getUser(state);
  const toast = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [edit, setEdit] = useState(null);
  const [reset, setReset] = useState(null); // user to reset
  const [temp, setTemp] = useState(null); // { user, password }
  const rows = db.users.filter((u) => (!role || u.role === role) && (!q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase())));
  const scope = (u) => (u.role === 'coordinator' ? nameOf(db, 'colleges', u.college, 'abbr') : u.personId ? fullName(byId([...db.faculty, ...db.students, ...db.employees], u.personId) || { name: '—' }) : '—');

  const toggle = (u) => {
    if (u.id === me.id) { toast('You cannot deactivate your own account.', 'error'); return; }
    const res = saveUser({ ...u, status: u.status === 'active' ? 'inactive' : 'active' });
    if (!res.ok) { toast(Object.values(res.errors)[0], 'error'); return; }
    toast(`${u.name} ${u.status === 'active' ? 'deactivated' : 'activated'}.`, 'success');
  };
  const exportSpec = () => ({ title: 'User accounts', head: ['Name', 'Email', 'Role', 'Scope', 'Status', 'Last sign-in'], rows: rows.map((u) => [u.name, u.email, ROLES[u.role].label, scope(u), u.status, fmtDateTime(u.lastLogin)]) });

  return (
    <>
      <div className="filter-bar">
        <SearchInput value={q} onChange={setQ} placeholder="Search name or email…" style={{ flex: '1 1 220px', maxWidth: 360 }} aria-label="Search users" />
        <FilterSelect value={role} onChange={setRole} placeholder="All roles" options={Object.entries(ROLES).map(([k, r]) => ({ value: k, label: r.label }))} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}><ExportMenu build={exportSpec} /><Btn icon="plus" onClick={() => setEdit({})}>Add user</Btn></span>
      </div>
      <Card pad={false} style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <EmptyState icon="users" title="No users match" desc="Adjust the search or role filter." /> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Scope</th><th>Status</th><th>Last sign-in</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
            <tbody>{rows.map((u) => (
              <tr key={u.id}>
                <td style={{ fontWeight: 600 }}>{u.name}{u.id === me.id && <span style={{ color: '#5C6B7A', fontWeight: 400 }}> (you)</span>}</td>
                <td style={{ color: '#5C6B7A' }}>{u.email}</td>
                <td><Badge>{ROLES[u.role].short}</Badge></td>
                <td style={{ fontSize: 13 }}>{scope(u)}</td>
                <td><Badge variant={u.status === 'active' ? 'success' : 'muted'}>{u.status === 'active' ? 'Active' : 'Inactive'}</Badge></td>
                <td style={{ fontSize: 13, color: '#5C6B7A', whiteSpace: 'nowrap' }}>{u.lastLogin ? fmtDateTime(u.lastLogin) : 'Never'}</td>
                <td><div style={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
                  <IconBtn icon="edit" label={`Edit ${u.name}`} color="#1F3A93" onClick={() => setEdit(u)} disabled={me.actingFor && u.role === 'admin'} />
                  <IconBtn icon="key" label={`Reset password for ${u.name}`} color="#B7791F" onClick={() => setReset(u)} disabled={me.actingFor && u.role === 'admin'} />
                  <IconBtn icon={u.status === 'active' ? 'lock' : 'check'} label={u.status === 'active' ? `Deactivate ${u.name}` : `Activate ${u.name}`} color="#9B1B1B" onClick={() => toggle(u)} disabled={me.actingFor && u.role === 'admin'} />
                </div></td>
              </tr>))}</tbody></table></div>
        )}
      </Card>
      {edit && <UserModal key={edit.id || 'new'} user={edit} me={me} onClose={() => setEdit(null)} />}
      <ConfirmModal isOpen={!!reset} onClose={() => setReset(null)} title="Reset password" danger={false} confirmLabel="Reset password" message={`Generate a temporary password for ${reset?.name}? Their current password will stop working.`}
        onConfirm={() => { const pw = resetPassword(reset.id); if (pw) setTemp({ user: reset, password: pw }); }} />
      <Modal isOpen={!!temp} onClose={() => setTemp(null)} title="Temporary password" width={420} footer={<Btn onClick={() => setTemp(null)}>Done</Btn>}>
        <p style={{ fontSize: 14, marginBottom: 12 }}>Give this to <strong>{temp?.user.name}</strong>. It is shown only once.</p>
        <div style={{ fontFamily: 'monospace', fontSize: 20, background: '#F7F8FA', border: '1px dashed #D9DEE4', borderRadius: 6, padding: '12px 16px', textAlign: 'center', userSelect: 'all' }}>{temp?.password}</div>
      </Modal>
    </>
  );
}

function UserModal({ user, me, onClose }) {
  const { db } = useStore();
  const toast = useToast();
  const isNew = !user.id;
  const [form, setForm] = useState({ name: '', email: '', role: 'faculty', college: null, personId: null, status: 'active', ...user, password: isNew ? '' : undefined });
  const [errors, setErrors] = useState({});
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const peopleKey = ROLES[form.role].people;
  const save = (e) => {
    e?.preventDefault();
    if (user.id === me.id && (form.role !== me.role || form.status !== 'active')) { setErrors({ role: 'You cannot change your own role or deactivate yourself.' }); return; }
    const er = validateUser(form, db);
    setErrors(er);
    if (Object.keys(er).length) { toast('Please fix the highlighted fields.', 'error'); return; }
    const out = { ...form, college: form.role === 'coordinator' ? form.college : null, personId: peopleKey ? form.personId : null };
    if (!out.password) delete out.password;
    const res = saveUser(out);
    if (!res.ok) { setErrors(res.errors); toast(Object.values(res.errors)[0], 'error'); return; }
    toast(`User ${isNew ? 'created' : 'updated'} successfully.`, 'success');
    onClose();
  };
  return (
    <Modal isOpen onClose={onClose} title={isNew ? 'Add user' : 'Edit user'} width={500} footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save}>{isNew ? 'Create user' : 'Save changes'}</Btn></>}>
      <form onSubmit={save} noValidate className="form-stack">
        <FormField label="Full name" required error={errors.name}><Input value={form.name} onChange={(v) => set('name', v)} error={errors.name} /></FormField>
        <FormField label="Email (login)" required error={errors.email}><Input type="email" value={form.email} onChange={(v) => set('email', v)} error={errors.email} placeholder="name@plm.edu.ph" /></FormField>
        <FormField label="Role" required error={errors.role}><Select value={form.role} onChange={(v) => setForm((f) => ({ ...f, role: v, college: null, personId: null }))} error={errors.role} options={Object.entries(ROLES).map(([k, r]) => ({ value: k, label: r.label }))} /></FormField>
        {form.role === 'coordinator' && <FormField label="Assigned college" required error={errors.college}><Select value={form.college || ''} onChange={(v) => set('college', v)} error={errors.college} placeholder="Select college" options={db.colleges.map((c) => ({ value: c.id, label: `${c.abbr} — ${c.name}` }))} /></FormField>}
        {peopleKey && <FormField label={`Linked ${peopleKey === 'faculty' ? 'faculty research contributor' : peopleKey === 'students' ? 'student' : 'employee'}`} required error={errors.personId} hint="Defines which records this user owns.">
          <Select value={form.personId || ''} onChange={(v) => set('personId', v)} error={errors.personId} placeholder="Select person" options={db[peopleKey].map((p) => ({ value: p.id, label: fullName(p) }))} /></FormField>}
        <FormField label={isNew ? 'Password' : 'New password'} required={isNew} error={errors.password} hint={isNew ? 'At least 8 characters, letters and numbers.' : 'Leave blank to keep the current password.'}>
          <Input type="password" value={form.password || ''} onChange={(v) => set('password', v)} error={errors.password} autoComplete="new-password" /></FormField>
        <FormField label="Status"><Select value={form.status} onChange={(v) => set('status', v)} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive (cannot sign in)' }]} /></FormField>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// ─── Audit log ─────────────────────────────────────────────────────────────────
const ACTION_BADGE = { create: 'success', update: 'default', move: 'gold', delete: 'error', login: 'muted', logout: 'muted', export: 'gold', 'delegate-assign': 'gold', 'delegate-revoke': 'warning', 'reset-request': 'warning' };

function AuditLog() {
  const state = useStore();
  const { db } = state;
  const me = getUser(state);
  const [f, setF] = useState({ q: '', user: '', module: '', action: '', from: '', to: '', acting: '' });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const set = (k) => (v) => { setF((p) => ({ ...p, [k]: v })); setPage(1); };

  const mine = useMemo(() => db.audit.filter((a) => me.role !== 'coordinator' || (a.college === me.college && a.kind !== 'employees')), [db.audit, me]);
  const modules = [...new Set(mine.map((a) => a.module.split(' · ')[0]))].sort();
  const users = [...new Map(mine.filter((a) => a.userId).map((a) => [a.userId, a.userName])).entries()];
  const rows = mine.filter((a) => (!f.acting || a.actingFor) && (!f.user || a.userId === f.user) && (!f.module || a.module.startsWith(f.module)) && (!f.action || a.action === f.action)
    && (!f.from || a.ts.slice(0, 10) >= f.from) && (!f.to || a.ts.slice(0, 10) <= f.to) && (!f.q || `${a.recordTitle} ${a.summary} ${a.recordId}`.toLowerCase().includes(f.q.toLowerCase())));
  const paged = rows.slice((page - 1) * size, page * size);
  const exportSpec = () => ({ title: 'Audit log', filters: [f.from && `from ${f.from}`, f.to && `to ${f.to}`, f.action, f.module].filter(Boolean), head: ['Time', 'User', 'Role', 'Acting for', 'Action', 'Module', 'Record', 'Details'],
    rows: rows.map((a) => [fmtDateTime(a.ts), a.userName, a.role ? ROLES[a.role].short : '—', a.actingFor || '', a.action, a.module, a.recordTitle || a.recordId || '', a.summary]) });
  const dirty = Object.values(f).some(Boolean);

  return (
    <>
      <div className="filter-bar">
        <SearchInput value={f.q} onChange={set('q')} placeholder="Search record or details…" style={{ flex: '1 1 200px' }} aria-label="Search audit log" />
        <FilterSelect value={f.user} onChange={set('user')} placeholder="All users" options={users.map(([v, label]) => ({ value: v, label }))} />
        <FilterSelect value={f.module} onChange={set('module')} placeholder="All modules" options={modules} />
        <FilterSelect value={f.action} onChange={set('action')} placeholder="All actions" options={Object.keys(ACTION_BADGE)} />
        {me.role === 'admin' && <FilterSelect value={f.acting} onChange={set('acting')} placeholder="All actors" options={[{ value: 'yes', label: 'Delegate actions only' }]} />}
        <label style={{ fontSize: 13, color: '#5C6B7A', display: 'flex', alignItems: 'center', gap: 6 }}>From <input className="field" type="date" value={f.from} onChange={(e) => set('from')(e.target.value)} aria-label="From date" style={{ padding: '6px 8px', border: '1.5px solid #D9DEE4', borderRadius: 6, fontSize: 13 }} /></label>
        <label style={{ fontSize: 13, color: '#5C6B7A', display: 'flex', alignItems: 'center', gap: 6 }}>To <input className="field" type="date" value={f.to} onChange={(e) => set('to')(e.target.value)} aria-label="To date" style={{ padding: '6px 8px', border: '1.5px solid #D9DEE4', borderRadius: 6, fontSize: 13 }} /></label>
        {dirty && <button type="button" onClick={() => { setF({ q: '', user: '', module: '', action: '', from: '', to: '', acting: '' }); setPage(1); }} style={{ fontSize: 13, color: '#9B1B1B', background: 'none', border: 'none', cursor: 'pointer' }}>Clear</button>}
        <span style={{ marginLeft: 'auto' }}><ExportMenu build={exportSpec} /></span>
      </div>
      <Card pad={false} style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <EmptyState icon="shield" title="No audit entries" desc="No entries match the current filters." /> : (
          <>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Module</th><th>Record</th><th>Details</th></tr></thead>
              <tbody>{paged.map((a) => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 13, color: '#5C6B7A' }}>{fmtDateTime(a.ts)}</td>
                  <td><div style={{ fontWeight: 500 }}>{a.userName}</div><div style={{ fontSize: 12, color: '#5C6B7A' }}>{a.role ? ROLES[a.role].short : '—'}</div>{a.actingFor && <Badge variant="warning" style={{ marginTop: 3 }}>Acting for {a.actingFor}</Badge>}</td>
                  <td><Badge variant={ACTION_BADGE[a.action] || 'default'}>{a.action}</Badge></td>
                  <td style={{ fontSize: 13 }}>{a.module}</td>
                  <td style={{ maxWidth: 280 }}><div className="clip" style={{ maxWidth: 280 }} title={a.recordTitle}>{a.recordTitle || '—'}</div>{a.recordId && <div style={{ fontSize: 12, color: '#5C6B7A' }}>{a.recordId}</div>}</td>
                  <td style={{ fontSize: 13 }}>{a.summary}</td>
                </tr>))}</tbody></table></div>
            <Pager total={rows.length} page={page} pageSize={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
          </>
        )}
      </Card>
      <p style={{ fontSize: 12.5, color: '#5C6B7A', marginTop: 10 }}>The audit log is read-only: entries are appended automatically and can’t be edited or deleted.{me.role === 'coordinator' && ` You see entries for your ${UNIT.lower}.`}</p>
    </>
  );
}

// ─── Settings ──────────────────────────────────────────────────────────────────
function Settings() {
  const { db } = useStore();
  const toast = useToast();
  const nav = useNavigate();
  const [s, setS] = useState(db.settings);
  const [errors, setErrors] = useState({});
  const [confirm, setConfirm] = useState(false);

  const save = (e) => {
    e.preventDefault();
    const er = {};
    const mins = Number(s.idleMinutes);
    if (!Number.isInteger(mins) || mins < 5 || mins > 240) er.idleMinutes = 'Enter a whole number between 5 and 240.';
    if (!s.activeYear) er.activeYear = 'Select the active academic year.';
    setErrors(er);
    if (Object.keys(er).length) { toast('Please fix the highlighted fields.', 'error'); return; }
    saveSettings({ ...s, idleMinutes: mins });
    toast('System settings saved.', 'success');
  };
  return (
    <div className="grid-bottom" style={{ gridTemplateColumns: 'minmax(0, 560px) 1fr' }}>
      <Card>
        <CardTitle title="General settings" />
        <form onSubmit={save} noValidate className="form-stack">
          <FormField label="Active academic year" required error={errors.activeYear} hint="Default year for new records, the dashboard and reports."><Select value={s.activeYear} onChange={(v) => setS({ ...s, activeYear: v })} error={errors.activeYear} options={db.academicYears.filter((y) => y.active !== false).map((y) => y.label)} /></FormField>
          <FormField label="Default semester" hint="Pre-selected in record forms."><Select value={s.defaultSemester} onChange={(v) => setS({ ...s, defaultSemester: v })} options={db.semesters.filter((x) => x.active !== false).map((x) => ({ value: x.id, label: x.name }))} /></FormField>
          <FormField label="Idle session timeout (minutes)" required error={errors.idleMinutes} hint="Users are signed out after this much inactivity."><Input type="number" value={s.idleMinutes} onChange={(v) => setS({ ...s, idleMinutes: v })} error={errors.idleMinutes} min="5" max="240" /></FormField>
          <div><Btn type="submit">Save settings</Btn></div>
        </form>
      </Card>
      <Card>
        <CardTitle title="Prototype data" sub="Everything is stored in this browser (localStorage)." />
        <p style={{ fontSize: 14, color: '#5C6B7A', lineHeight: 1.6, marginBottom: 14 }}>{db.records.length} research records · {db.users.length} users · {db.audit.length} audit entries. Resetting restores the original sample data and signs everyone out.</p>
        <Btn variant="danger" icon="undo" onClick={() => setConfirm(true)}>Reset demo data</Btn>
      </Card>
      <ConfirmModal isOpen={confirm} onClose={() => setConfirm(false)} title="Reset demo data" confirmLabel="Reset everything" message="This discards every change made in this browser (records, users, settings, audit log) and restores the sample data."
        onConfirm={() => { resetDemoData(); nav('/login'); }} />
    </div>
  );
}

// ─── Leave delegation (Rev 2) ───────────────────────────────────────────────────
function Delegation() {
  const state = useStore();
  const { db } = state;
  const me = getUser(state);
  const toast = useToast();
  const today = ymd();
  const [form, setForm] = useState({ delegateId: '', startDate: today, endDate: '', note: '' });
  const [errors, setErrors] = useState({});
  const [revoke, setRevoke] = useState(null);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const rows = [...(db.delegations || [])].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const active = rows.filter((d) => delegationStatus(d) === 'active');
  const candidates = db.users.filter((u) => u.status === 'active' && u.role !== 'admin' && u.role !== 'coordinator'); // coordinators are excluded: they must never see Employee Research
  const nameOfUser = (id) => byId(db.users, id)?.name || 'Unknown user';

  const submit = (e) => {
    e.preventDefault();
    const res = saveDelegation(form);
    if (!res.ok) { setErrors(res.errors); toast(Object.values(res.errors)[0], 'error'); return; }
    setErrors({});
    toast(`${nameOfUser(form.delegateId)} will act as delegate from ${fmtDate(form.startDate)} to ${fmtDate(form.endDate)}.`, 'success');
    setForm({ delegateId: '', startDate: today, endDate: '', note: '' });
  };

  return (
    <>
      {active.map((d) => (
        <div key={d.id} role="status" style={{ background: '#FEF3E2', border: '1px solid #B7791F55', borderRadius: 8, padding: '12px 16px', marginBottom: 16, fontSize: 14, color: '#7A5110', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Icon name="key" size={16} color="#B7791F" /><span><strong>{nameOfUser(d.delegateId)}</strong> is acting as your delegate until the end of {fmtDate(d.endDate)}.</span>
          <Btn variant="ghost" size="sm" onClick={() => setRevoke(d)} style={{ marginLeft: 'auto' }}>Revoke now</Btn>
        </div>
      ))}
      <div className="grid-bottom" style={{ gridTemplateColumns: 'minmax(0, 460px) 1fr', alignItems: 'start' }}>
        <Card>
          <CardTitle title="Assign a delegate" sub="Cover your leave" />
          <form onSubmit={submit} noValidate className="form-stack">
            <FormField label="Delegate" required error={errors.delegateId} hint="Any active user except College Research Coordinators. While the delegation is active they have full administrator access, including Employee Research.">
              <Select value={form.delegateId} onChange={set('delegateId')} error={errors.delegateId} placeholder="Choose a user" options={candidates.map((u) => ({ value: u.id, label: `${u.name} — ${ROLES[u.role].short}${u.college ? ` (${nameOf(db, 'colleges', u.college, 'abbr')})` : ''}` }))} />
            </FormField>
            <div className="form-grid">
              <FormField label="Start date" required error={errors.startDate}><Input type="date" value={form.startDate} onChange={set('startDate')} error={errors.startDate} /></FormField>
              <FormField label="End date" required error={errors.endDate} hint="Access ends automatically after this day."><Input type="date" value={form.endDate} onChange={set('endDate')} error={errors.endDate} min={form.startDate || today} /></FormField>
            </div>
            <FormField label="Note (optional)"><Input value={form.note} onChange={set('note')} placeholder="e.g. Annual leave" maxLength={120} /></FormField>
            <div><Btn type="submit" icon="key">Assign delegate</Btn></div>
          </form>
        </Card>
        <Card pad={false} style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #F0F2F4' }}><CardTitle title="Delegations" sub="Assigned, active, ended and revoked" /></div>
          {rows.length === 0 ? <EmptyState icon="key" title="No delegations yet" desc="Assign a delegate to cover your leave." /> : (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Delegate</th><th>Period</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>{rows.map((d) => {
                const st = delegationStatus(d);
                const [label, variant] = STATUS_BADGE[st];
                return (
                  <tr key={d.id}>
                    <td><div style={{ fontWeight: 600 }}>{nameOfUser(d.delegateId)}</div><div style={{ fontSize: 12, color: '#5C6B7A' }}>{d.note || '—'}</div></td>
                    <td style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{fmtDate(d.startDate)} – {fmtDate(d.endDate)}{d.revokedAt && <div style={{ fontSize: 12, color: '#B7791F' }}>Revoked {fmtDateTime(d.revokedAt)}</div>}</td>
                    <td><Badge variant={variant}>{label}</Badge></td>
                    <td><div style={{ display: 'flex', justifyContent: 'flex-end' }}>{(st === 'active' || st === 'scheduled') && <Btn variant="ghost" size="sm" onClick={() => setRevoke(d)} style={{ color: '#9B1B1B' }}>Revoke</Btn>}</div></td>
                  </tr>);
              })}</tbody></table></div>
          )}
        </Card>
      </div>
      <p style={{ fontSize: 12.5, color: '#5C6B7A', marginTop: 12, lineHeight: 1.6 }}>Every assignment, revocation and action taken by a delegate is recorded in the Audit Log (look for “Acting for {me.name}”). A delegate cannot assign further delegates or change administrator accounts.</p>
      <ConfirmModal isOpen={!!revoke} onClose={() => setRevoke(null)} title="Revoke delegation" confirmLabel="Revoke access" message={`Remove ${revoke ? nameOfUser(revoke.delegateId) : ''}'s administrator access now? They go back to their normal role immediately.`}
        onConfirm={() => { revokeDelegation(revoke.id); toast('Delegation revoked.', 'success'); }} />
    </>
  );
}

// ─── Email log (Rev 4): the prototype's stand-in for a mail server ──────────────
function EmailLog() {
  const { db } = useStore();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [view, setView] = useState(null);
  const rows = db.emails.filter((m) => !q || `${m.to} ${m.subject} ${m.controlNo} ${m.recordId}`.toLowerCase().includes(q.toLowerCase()));
  const paged = rows.slice((page - 1) * size, page * size);
  const exportSpec = () => ({ title: 'Email log', filters: q ? [`Search: “${q}”`] : [], head: ['Sent', 'To', 'Subject', 'Control No.', 'Record', 'Status'], rows: rows.map((m) => [fmtDateTime(m.sentAt), m.to, m.subject, m.controlNo, m.recordId, m.status]) });
  return (
    <>
      <div className="filter-bar">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search recipient, subject or control number…" style={{ flex: '1 1 260px', maxWidth: 420 }} aria-label="Search email log" />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ fontSize: 13, color: '#5C6B7A' }}>{rows.length} email{rows.length === 1 ? '' : 's'}</span><ExportMenu build={exportSpec} /></span>
      </div>
      <Card pad={false} style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <EmptyState icon="file-text" title="No emails" desc="Acknowledgement Letters appear here when research is uploaded." /> : (
          <>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Sent</th><th>To</th><th>Subject</th><th>Control No.</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>{paged.map((m) => {
                const rec = db.records.find((r) => r.id === m.recordId);
                return (
                  <tr key={m.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 13, color: '#5C6B7A' }}>{fmtDateTime(m.sentAt)}</td>
                    <td style={{ fontSize: 13 }}>{m.to}</td>
                    <td style={{ maxWidth: 340 }}><div className="clip" style={{ maxWidth: 340 }} title={m.subject}>{m.subject}</div>{rec ? <div style={{ fontSize: 12, color: '#5C6B7A' }}>{rec.id}</div> : <div style={{ fontSize: 12, color: '#9B1B1B' }}>{m.recordId} (record deleted)</div>}</td>
                    <td style={{ fontSize: 12.5, fontWeight: 600, color: '#1F3A93', whiteSpace: 'nowrap' }}>{m.controlNo}</td>
                    <td><Badge variant="success">{m.status}</Badge></td>
                    <td><div style={{ display: 'flex', justifyContent: 'flex-end' }}><IconBtn icon="eye" label={`Preview email ${m.controlNo}`} onClick={() => setView({ m, rec })} disabled={!rec} /></div></td>
                  </tr>);
              })}</tbody></table></div>
            <Pager total={rows.length} page={page} pageSize={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
          </>
        )}
      </Card>
      <p style={{ fontSize: 12.5, color: '#5C6B7A', marginTop: 10, lineHeight: 1.6 }}>Prototype: there is no email server, so nothing is delivered. Each upload adds a row here instead, and the preview shows exactly what would be sent. To send real email later, a free plan such as EmailJS can be connected (see the README).</p>
      {view && <LetterModal db={db} r={view.rec} email={view.m} onClose={() => setView(null)} />}
    </>
  );
}

// ─── Keyword library: clean up duplicates and misspellings ─────────────────────
function Keywords() {
  const { db } = useStore();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [merge, setMerge] = useState(null); // { name, to }
  const [remove, setRemove] = useState(null);
  const rows = keywordLibrary(db).filter((k) => k.name.toLowerCase().includes(q.trim().toLowerCase()));
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / size)));
  const exportSpec = () => ({ title: 'Keyword library', filters: q ? [`Search: “${q}”`] : [], head: ['Keyword', 'Times used'], rows: rows.map((k) => [k.name, k.uses]) });
  const apply = (from, to, message) => {
    const res = changeKeyword(from, to);
    toast(res.error || message(res), res.error ? 'error' : 'success');
    return !res.error;
  };
  const doMerge = (e) => {
    e?.preventDefault();
    const to = merge.to.trim();
    if (!to || to === merge.name || /,/.test(to) || to.length > KEYWORD_MAX_LENGTH) { toast(`Type one different keyword, up to ${KEYWORD_MAX_LENGTH} characters and without commas.`, 'error'); return; }
    if (apply(merge.name, to, (res) => `“${merge.name}” is now “${res.target}”.`)) setMerge(null);
  };
  return (
    <>
      <div className="filter-bar">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search keywords…" style={{ flex: '1 1 220px', maxWidth: 360 }} aria-label="Search keywords" />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ fontSize: 13, color: '#5C6B7A' }}>{rows.length} keyword{rows.length === 1 ? '' : 's'}</span><ExportMenu build={exportSpec} /></span>
      </div>
      <Card pad={false} style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <EmptyState icon="search" title="No keywords match" desc="Adjust the search." /> : (
          <>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Keyword</th><th className="num">Times used</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>{rows.slice((current - 1) * size, current * size).map((k) => (
                <tr key={k.name}>
                  <td style={{ fontWeight: 600 }}>{k.name}</td>
                  <td className="num">{k.uses}</td>
                  <td><div style={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
                    <IconBtn icon="edit" label={`Merge or rename ${k.name}`} color="#1F3A93" onClick={() => setMerge({ name: k.name, to: '' })} />
                    <IconBtn icon="trash" label={`Remove ${k.name}`} color="#9B1B1B" onClick={() => setRemove(k)} />
                  </div></td>
                </tr>))}</tbody></table></div>
            <Pager total={rows.length} page={current} pageSize={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />
          </>
        )}
      </Card>
      <Modal isOpen={!!merge} onClose={() => setMerge(null)} title="Merge or rename keyword" width={420}
        footer={<><Btn variant="ghost" onClick={() => setMerge(null)}>Cancel</Btn><Btn onClick={doMerge}>Apply</Btn></>}>
        {merge && <form onSubmit={doMerge}>
          <FormField label={`Replace “${merge.name}” with`} required hint="Pick an existing keyword to merge the two, or type the correct spelling. Every paper is updated.">
            <Input value={merge.to} onChange={(v) => setMerge({ ...merge, to: v })} list="keyword-targets" maxLength={KEYWORD_MAX_LENGTH} placeholder="Keyword" />
          </FormField>
          <datalist id="keyword-targets">{db.keywords.filter((k) => k !== merge.name).map((k) => <option key={k} value={k} />)}</datalist>
        </form>}
      </Modal>
      <ConfirmModal isOpen={!!remove} onClose={() => setRemove(null)} title="Remove keyword" confirmLabel="Remove"
        message={`Remove “${remove?.name}” from the library${remove?.uses ? ` and from ${remove.uses} paper${remove.uses === 1 ? '' : 's'}` : ''}? This cannot be undone.`}
        onConfirm={() => apply(remove.name, '', () => `“${remove.name}” removed.`)} />
    </>
  );
}
