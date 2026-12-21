// Landing page for Faculty / Student / Employee: their own uploaded research, each with its Control Number and Acknowledgement Letter.
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Btn, Card, EmptyState, FilterSelect, Icon, IconBtn, PageHeader, Pager, SearchInput } from '../components/ui.jsx';
import DriveBadge from '../components/DriveBadge.jsx';
import LetterModal from '../components/Letter.jsx';
import { getUser, useStore } from '../store.js';
import { ROLES, STATUS, TYPES } from '../schema.js';
import { canEdit, visibleTypes } from '../perm.js';
import { editPath, matchesQuery, newPath, semesterName, timeAgo, userName, visibleRecords } from '../lib/data.js';

export default function MySubmissions() {
  const state = useStore();
  const { db } = state;
  const user = getUser(state);
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [letter, setLetter] = useState(null);
  const types = visibleTypes(user);

  const mine = useMemo(() => visibleRecords(db, user), [db, user]);
  const rows = useMemo(() => mine.filter((r) => (!type || r.type === type) && (!q || matchesQuery(db, r, q))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [mine, type, q, db]);
  const paged = rows.slice((page - 1) * 10, page * 10);
  const upd = (fn) => (v) => { fn(v); setPage(1); };
  const filtered = type || q;
  // The "Uploaded" tile counts everything; each type tile narrows the list to that type.
  const tiles = [{ id: '', label: STATUS.uploaded.label, icon: 'check', color: '#2E7D4F', n: mine.length, hint: STATUS.uploaded.hint }, ...types.map((t) => ({ id: t.id, label: t.label, icon: t.icon, color: t.color, n: mine.filter((r) => r.type === t.id).length, hint: `Your ${t.label.toLowerCase()} on record.` }))];

  return (
    <div className="page">
      <PageHeader title="My Submissions" subtitle={`${ROLES[user.role].label} · your uploaded research and Acknowledgement Letters`}
        actions={types.map((t, i) => <Btn key={t.id} to={newPath(t.id)} icon="plus" variant={i === 0 ? 'primary' : 'secondary'}>Submit {t.singular.toLowerCase()}</Btn>)} />

      <div className="grid-metrics" style={{ gridTemplateColumns: `repeat(${Math.min(tiles.length, 4)}, minmax(0, 1fr))` }}>
        {tiles.map((k) => {
          const on = type === k.id;
          return (
            <button key={k.id || 'all'} type="button" aria-pressed={on} onClick={() => upd(setType)(on ? '' : k.id)} className="btn"
              style={{ textAlign: 'left', background: '#fff', border: `1.5px solid ${on ? k.color : '#D9DEE4'}`, borderRadius: 8, padding: '16px 18px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 500, color: '#5C6B7A' }}>{k.label}</span>
                <span style={{ background: `${k.color}14`, borderRadius: 8, padding: '6px 7px', display: 'flex' }}><Icon name={k.icon} size={16} color={k.color} /></span>
              </span>
              <span style={{ fontSize: 32, fontWeight: 700, lineHeight: 1 }}>{k.n}</span>
              <span style={{ fontSize: 12, color: '#5C6B7A' }}>{k.hint}</span>
            </button>
          );
        })}
      </div>

      <div className="filter-bar">
        <SearchInput value={q} onChange={upd(setQ)} placeholder="Search my submissions…" style={{ flex: '1 1 200px', minWidth: 180 }} aria-label="Search my submissions" />
        <FilterSelect value={type} onChange={upd(setType)} placeholder="All types" options={types.map((t) => ({ value: t.id, label: t.label }))} />
        {filtered && <button type="button" onClick={() => { setType(''); setQ(''); setPage(1); }} style={{ fontSize: 13, color: '#9B1B1B', background: 'none', border: 'none', cursor: 'pointer', padding: '7px 8px', display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="x" size={12} color="#9B1B1B" /> Clear filters</button>}
        <span style={{ marginLeft: 'auto', fontSize: 13, color: '#5C6B7A' }}>{rows.length} submission{rows.length === 1 ? '' : 's'}</span>
      </div>

      <Card pad={false} style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? (
          <EmptyState icon="file-text" title={filtered ? 'No submissions match your filters' : 'You have not submitted anything yet'}
            desc={filtered ? 'Try clearing the filters.' : 'Submit your first research entry. It is uploaded at once and an Acknowledgement Letter is emailed to you.'}
            action={filtered ? <Btn variant="secondary" onClick={() => { setType(''); setQ(''); }}>Clear filters</Btn> : <Btn to={newPath(types[0].id)} icon="plus">Submit {types[0].singular.toLowerCase()}</Btn>} />
        ) : (
          <>
            <div className="tbl-wrap">
              <table className="tbl">
                <caption style={{ position: 'absolute', left: -9999 }}>My submissions</caption>
                <thead><tr><th>Title</th><th>Type</th><th>Control No.</th><th>Year / Semester</th><th>Status</th><th>Drive</th><th>Last update</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                <tbody>
                  {paged.map((r) => (
                    <tr key={r.id}>
                      <td style={{ maxWidth: 360 }}>
                        <Link to={`/records/${r.type}/${r.id}`} className="clip" style={{ fontWeight: 500, color: '#1F2933', textDecoration: 'none', display: 'block' }}>{r.title}</Link>
                        <div style={{ fontSize: 12, color: '#5C6B7A', marginTop: 2 }}>{r.id}</div>
                      </td>
                      <td><Badge color={TYPES[r.type].color}>{TYPES[r.type].singular}</Badge></td>
                      <td style={{ fontSize: 12.5, whiteSpace: 'nowrap', fontWeight: 600, color: '#1F3A93' }}>{r.controlNo}</td>
                      <td style={{ fontSize: 13, color: '#5C6B7A', whiteSpace: 'nowrap' }}>{r.year}<br /><span style={{ fontSize: 12 }}>{semesterName(db, r.semester)}</span></td>
                      <td><Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge></td>
                      <td><DriveBadge db={db} user={user} r={r} /></td>
                      <td style={{ fontSize: 13, color: '#5C6B7A', whiteSpace: 'nowrap' }}>{timeAgo(r.updatedAt)}<br /><span style={{ fontSize: 12 }}>{r.updatedBy === user.id ? 'by you' : `by ${userName(db, r.updatedBy)}`}</span></td>
                      <td><div style={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                        <IconBtn icon="file-text" label={`Acknowledgement Letter for ${r.id}`} color="#2E7D4F" onClick={() => setLetter(r)} />
                        <IconBtn icon="eye" label={`View ${r.id}`} to={`/records/${r.type}/${r.id}`} />
                        {canEdit(db, user, r) && <IconBtn icon="edit" label={`Edit ${r.id}`} color="#1F3A93" to={editPath(r)} />}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager total={rows.length} page={page} pageSize={10} onPage={setPage} />
          </>
        )}
      </Card>
      {letter && <LetterModal db={db} r={letter} email={db.emails.find((e) => e.recordId === letter.id)} onClose={() => setLetter(null)} />}
    </div>
  );
}
