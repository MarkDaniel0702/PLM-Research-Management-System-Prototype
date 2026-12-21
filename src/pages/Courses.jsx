// Courses (Rev 7, administrator only): deactivate a course, then merge or split its papers into active courses.
// Merge = every paper goes to one active course. Split = papers are distributed across several. Both end in a preview + confirm step.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Btn, Card, CardTitle, ConfirmModal, EmptyState, FilterSelect, FormField, Icon, Modal, PageHeader, Select, useToast } from '../components/ui.jsx';
import { reassignRecords, saveMaster, useStore } from '../store.js';
import { PROGRAM, TYPES, UNIT } from '../schema.js';
import { recordCollege } from '../perm.js';
import { authorNames, nameOf } from '../lib/data.js';

export default function Courses() {
  const { db } = useStore();
  const toast = useToast();
  const [show, setShow] = useState('');
  const [dlg, setDlg] = useState(null); // { college, mode }
  const [toggle, setToggle] = useState(null); // college whose status is about to change
  const papersOf = (c) => db.records.filter((r) => r.college === c.id);
  const officePapers = (c) => db.records.filter((r) => r.office && db.offices.find((o) => o.id === r.office)?.college === c.id).length;
  const list = [...db.colleges].sort((a, b) => a.abbr.localeCompare(b.abbr)).filter((c) => !show || (show === 'off') === (c.active === false));
  const deactivated = db.colleges.filter((c) => c.active === false);
  const apply = () => { saveMaster('colleges', { ...toggle, active: toggle.active === false }); toast(`${toggle.abbr} ${toggle.active === false ? 'reactivated' : 'deactivated'}.`, 'success'); };

  return (
    <div className="page">
      <PageHeader title={UNIT.many} subtitle={`Deactivate a ${UNIT.lower}, then merge or split its papers into active ${UNIT.lowerMany}. Every change is previewed first.`} />

      <div className="filter-bar">
        <FilterSelect value={show} onChange={setShow} placeholder={`All ${UNIT.lowerMany}`} options={[{ value: 'on', label: 'Active only' }, { value: 'off', label: 'Deactivated only' }]} />
        <span style={{ marginLeft: 'auto', fontSize: 13, color: '#5C6B7A' }}>{db.colleges.length - deactivated.length} active · {deactivated.length} deactivated</span>
      </div>

      <Card pad={false} style={{ overflow: 'hidden', marginBottom: 20 }}>
        <div className="tbl-wrap"><table className="tbl">
          <caption style={{ position: 'absolute', left: -9999 }}>{UNIT.many}</caption>
          <thead><tr><th>Code</th><th>{UNIT.one}</th><th>Status</th><th className="num">Papers</th><th className="num">Via office</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>{list.map((c) => {
            const off = c.active === false;
            const n = papersOf(c).length;
            return (
              <tr key={c.id} style={off ? { opacity: 0.85 } : undefined}>
                <td style={{ fontWeight: 600 }}>{c.abbr}</td>
                <td>{c.name}</td>
                <td><Badge variant={off ? 'muted' : 'success'}>{off ? 'Deactivated' : 'Active'}</Badge></td>
                <td className="num">{n}</td>
                <td className="num" style={{ color: '#5C6B7A' }}>{officePapers(c) || '—'}</td>
                <td><div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  {off && n > 0 && <><Btn size="sm" icon="layers" onClick={() => setDlg({ college: c, mode: 'merge' })}>Merge</Btn><Btn size="sm" variant="secondary" icon="sliders" onClick={() => setDlg({ college: c, mode: 'split' })}>Split</Btn></>}
                  <Btn size="sm" variant="ghost" icon={off ? 'check' : 'lock'} onClick={() => setToggle(c)}>{off ? 'Reactivate' : 'Deactivate'}</Btn>
                </div></td>
              </tr>);
          })}</tbody></table></div>
        <div style={{ padding: '10px 18px', fontSize: 12.5, color: '#5C6B7A', borderTop: '1px solid #F0F2F4' }}>“Papers” are classified by {UNIT.lower}. “Via office” counts Employee Research of an attached office; it stays with its office and is not moved.</div>
      </Card>

      {deactivated.length === 0 && <Card pad={false}><EmptyState icon="layers" title={`No deactivated ${UNIT.lowerMany}`} desc={`Deactivate a ${UNIT.lower} above to move its papers to another one.`} /></Card>}
      {deactivated.map((c) => {
        const papers = papersOf(c);
        return (
          <Card key={c.id} style={{ marginBottom: 16 }}>
            <CardTitle title={`${c.abbr} — ${c.name}`} sub={`Deactivated · ${papers.length} paper${papers.length === 1 ? '' : 's'} still here`}
              right={papers.length > 0 && <span style={{ display: 'flex', gap: 8 }}><Btn size="sm" icon="layers" onClick={() => setDlg({ college: c, mode: 'merge' })}>Merge all…</Btn><Btn size="sm" variant="secondary" icon="sliders" onClick={() => setDlg({ college: c, mode: 'split' })}>Split…</Btn></span>} />
            {papers.length === 0 ? <p style={{ fontSize: 14, color: '#5C6B7A' }}>No papers are left in this {UNIT.lower}. All have been moved.</p> : (
              <div className="tbl-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}><table className="tbl">
                <thead><tr><th>ID</th><th>Title</th><th>Type</th><th>Authors</th><th>{PROGRAM}</th></tr></thead>
                <tbody>{papers.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{r.id}</td>
                    <td style={{ maxWidth: 360 }}><Link to={`/records/${r.type}/${r.id}`} className="clip" style={{ display: 'block', color: '#1F2933', textDecoration: 'none', fontWeight: 500 }}>{r.title}</Link></td>
                    <td><Badge color={TYPES[r.type].color}>{TYPES[r.type].singular}</Badge></td>
                    <td style={{ fontSize: 13, color: '#5C6B7A', maxWidth: 220 }}><span className="clip" style={{ display: 'block', maxWidth: 220 }}>{authorNames(db, r)}</span></td>
                    <td style={{ fontSize: 13 }}>{r.course ? nameOf(db, 'courses', r.course, 'code') : '—'}</td>
                  </tr>))}</tbody></table></div>
            )}
          </Card>
        );
      })}

      {dlg && <ReassignModal key={`${dlg.college.id}-${dlg.mode}`} db={db} college={dlg.college} mode={dlg.mode} onClose={() => setDlg(null)} />}
      <ConfirmModal isOpen={!!toggle} onClose={() => setToggle(null)} danger={toggle?.active !== false} confirmLabel={toggle?.active === false ? 'Reactivate' : 'Deactivate'} title={`${toggle?.active === false ? 'Reactivate' : 'Deactivate'} ${toggle?.abbr || ''}`}
        message={toggle?.active === false ? `Reactivate ${toggle?.abbr}? It will appear in new-record dropdowns again.` : `Deactivate ${toggle?.abbr}? It disappears from new-record dropdowns. Its papers stay where they are until you merge or split them here, and its coordinator account is not changed.`}
        onConfirm={apply} />
    </div>
  );
}

// Two steps: choose where the papers go, then preview the result and confirm.
function ReassignModal({ db, college, mode, onClose }) {
  const toast = useToast();
  const papers = db.records.filter((r) => r.college === college.id);
  const targets = db.colleges.filter((c) => c.active !== false && c.id !== college.id).sort((a, b) => a.abbr.localeCompare(b.abbr));
  const programsOf = (cid) => db.courses.filter((p) => p.college === cid && p.active !== false);
  const [step, setStep] = useState('setup');
  const [merge, setMerge] = useState({ college: '', course: '' });
  const [assign, setAssign] = useState({}); // split: record id → { college, course }
  const [picked, setPicked] = useState([]);
  const [bulk, setBulk] = useState({ college: '', course: '' });
  const [err, setErr] = useState('');
  const needsProgram = (r) => !!TYPES[r.type].course;

  const moves = mode === 'merge' ? papers.map((r) => ({ id: r.id, ...merge })) : papers.filter((r) => assign[r.id]?.college).map((r) => ({ id: r.id, ...assign[r.id] }));
  const paperOf = (id) => papers.find((r) => r.id === id);
  const targetName = (id) => { const c = db.colleges.find((x) => x.id === id); return `${c.abbr} — ${c.name}`; };

  const toPreview = () => {
    let e = '';
    if (mode === 'merge' && !merge.college) e = `Choose the ${UNIT.lower} that will receive all ${papers.length} papers.`;
    else if (mode === 'split' && !moves.length) e = `Choose a ${UNIT.lower} for at least one paper. Papers left blank stay here.`;
    else if (moves.some((m) => needsProgram(paperOf(m.id)) && !m.course)) e = `Student Research needs a ${PROGRAM.toLowerCase()} in the new ${UNIT.lower}. Choose one for each student paper.`;
    setErr(e);
    if (!e) setStep('preview');
  };
  const confirm = () => {
    const n = reassignRecords(moves, mode);
    toast(`${n} paper${n === 1 ? '' : 's'} moved out of ${college.abbr}. Counts and reports are updated.`, 'success');
    onClose();
  };

  // Counts before → after for every course the change touches
  const count = (id) => db.records.filter((r) => recordCollege(db, r) === id).length;
  const delta = {};
  moves.forEach((m) => { delta[college.id] = (delta[college.id] || 0) - 1; delta[m.college] = (delta[m.college] || 0) + 1; });

  const setRow = (id, patch) => setAssign((a) => ({ ...a, [id]: { college: '', course: '', ...a[id], ...patch } }));
  const allPicked = papers.length > 0 && picked.length === papers.length;
  const collegeSelect = (value, onChange, label) => <Select aria-label={label} value={value} onChange={onChange} placeholder={`Choose ${UNIT.lower}`} options={targets.map((c) => ({ value: c.id, label: `${c.abbr} — ${c.name}` }))} />;
  const programSelect = (cid, value, onChange, label) => <Select aria-label={label} value={value} onChange={onChange} disabled={!cid} placeholder={cid ? `Choose ${PROGRAM.toLowerCase()}` : '—'} options={programsOf(cid).map((p) => ({ value: p.id, label: `${p.code} — ${p.name}` }))} />;

  return (
    <Modal isOpen onClose={onClose} width={940} title={`${mode === 'merge' ? 'Merge' : 'Split'} papers of ${college.abbr} (${step === 'setup' ? 'step 1 of 2' : 'step 2 of 2: review'})`}
      footer={step === 'setup'
        ? <><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={toPreview}>Preview changes</Btn></>
        : <><Btn variant="ghost" onClick={() => setStep('setup')}>Back</Btn><Btn variant="danger" icon="check" onClick={confirm}>Confirm and move {moves.length} paper{moves.length === 1 ? '' : 's'}</Btn></>}>
      {err && <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', background: '#F7E5E5', border: '1px solid #9B1B1B33', borderRadius: 6, padding: '10px 12px', fontSize: 13.5, color: '#9B1B1B', marginBottom: 14 }}><Icon name="alert" size={14} color="#9B1B1B" />{err}</div>}

      {step === 'setup' && mode === 'merge' && (
        <>
          <p style={{ fontSize: 14, color: '#5C6B7A', lineHeight: 1.55, marginBottom: 14 }}>Merge moves <strong>all {papers.length} papers</strong> of {college.abbr} into one active {UNIT.lower}. Each paper keeps a note: “Moved from {college.abbr} on {'<date>'}”.</p>
          <div className="form-grid" style={{ marginBottom: 14 }}>
            <FormField label={`Receiving ${UNIT.lower}`} required>{collegeSelect(merge.college, (v) => setMerge({ college: v, course: '' }), `Receiving ${UNIT.lower}`)}</FormField>
            {papers.some(needsProgram) && <FormField label={`${PROGRAM} for Student Research`} required hint={`Student papers need a ${PROGRAM.toLowerCase()} of the receiving ${UNIT.lower}.`}>{programSelect(merge.college, merge.course, (v) => setMerge({ ...merge, course: v }), `${PROGRAM} for Student Research`)}</FormField>}
          </div>
          <PaperTable papers={papers} db={db} />
        </>
      )}

      {step === 'setup' && mode === 'split' && (
        <>
          <p style={{ fontSize: 14, color: '#5C6B7A', lineHeight: 1.55, marginBottom: 12 }}>Split lets you send each paper to a different active {UNIT.lower}. Tick papers and move them together, or choose a {UNIT.lower} per row. Papers left blank stay in {college.abbr}.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', background: '#F7F8FA', border: '1px solid #D9DEE4', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
            <div style={{ flex: '1 1 220px' }}><FormField label={`Move ${picked.length} selected to`}>{collegeSelect(bulk.college, (v) => setBulk({ college: v, course: '' }), 'Move selected to')}</FormField></div>
            <div style={{ flex: '1 1 200px' }}><FormField label={PROGRAM}>{programSelect(bulk.college, bulk.course, (v) => setBulk({ ...bulk, course: v }), `${PROGRAM} for selected`)}</FormField></div>
            <Btn variant="secondary" disabled={!picked.length || !bulk.college} onClick={() => setAssign((a) => ({ ...a, ...Object.fromEntries(picked.map((id) => [id, { college: bulk.college, course: needsProgram(paperOf(id)) ? bulk.course : '' }])) }))}>Apply to selected</Btn>
          </div>
          <div className="tbl-wrap" style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid #D9DEE4', borderRadius: 8 }}><table className="tbl">
            <thead><tr><th style={{ width: 32 }}><input type="checkbox" aria-label="Select all papers" checked={allPicked} onChange={() => setPicked(allPicked ? [] : papers.map((r) => r.id))} /></th><th>Paper</th><th style={{ minWidth: 220 }}>Move to</th><th style={{ minWidth: 190 }}>{PROGRAM}</th></tr></thead>
            <tbody>{papers.map((r) => (
              <tr key={r.id}>
                <td><input type="checkbox" aria-label={`Select ${r.id}`} checked={picked.includes(r.id)} onChange={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} /></td>
                <td style={{ maxWidth: 300 }}><div className="clip" style={{ maxWidth: 300, fontWeight: 500 }} title={r.title}>{r.title}</div><div style={{ fontSize: 12, color: '#5C6B7A' }}>{r.id} · {TYPES[r.type].singular}</div></td>
                <td>{collegeSelect(assign[r.id]?.college || '', (v) => setRow(r.id, { college: v, course: '' }), `Move ${r.id} to`)}</td>
                <td>{needsProgram(r) ? programSelect(assign[r.id]?.college, assign[r.id]?.course || '', (v) => setRow(r.id, { course: v }), `${PROGRAM} for ${r.id}`) : <span style={{ color: '#6B7280', fontSize: 13 }}>not needed</span>}</td>
              </tr>))}</tbody></table></div>
        </>
      )}

      {step === 'preview' && (
        <>
          <p style={{ fontSize: 14, lineHeight: 1.55, marginBottom: 12 }}>You are about to {mode === 'merge' ? 'merge' : 'split'} <strong>{moves.length}</strong> paper{moves.length === 1 ? '' : 's'} out of <strong>{college.abbr}</strong>. Nothing changes until you confirm.</p>
          <div className="tbl-wrap" style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid #D9DEE4', borderRadius: 8, marginBottom: 14 }}><table className="tbl">
            <thead><tr><th>Paper</th><th>From</th><th>To</th></tr></thead>
            <tbody>{moves.map((m) => { const r = paperOf(m.id); return (
              <tr key={m.id}>
                <td style={{ maxWidth: 340 }}><div className="clip" style={{ maxWidth: 340, fontWeight: 500 }} title={r.title}>{r.title}</div><div style={{ fontSize: 12, color: '#5C6B7A' }}>{r.id} · {TYPES[r.type].singular}</div></td>
                <td style={{ fontSize: 13 }}>{college.abbr}{r.course ? ` · ${nameOf(db, 'courses', r.course, 'code')}` : ''}</td>
                <td style={{ fontSize: 13, fontWeight: 600, color: '#1F3A93' }}>{targetName(m.college)}{needsProgram(r) && m.course ? ` · ${nameOf(db, 'courses', m.course, 'code')}` : ''}</td>
              </tr>); })}</tbody></table></div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#1F3A93', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 6 }}>Counts after the change</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            {Object.keys(delta).map((id) => <div key={id} style={{ background: '#F7F8FA', border: '1px solid #D9DEE4', borderRadius: 8, padding: '8px 14px', fontSize: 13.5 }}><strong>{nameOf(db, 'colleges', id, 'abbr')}</strong>: {count(id)} → <strong style={{ color: delta[id] < 0 ? '#9B1B1B' : '#2E7D4F' }}>{count(id) + delta[id]}</strong></div>)}
          </div>
          <p style={{ fontSize: 13, color: '#5C6B7A', lineHeight: 1.55 }}>Each moved paper gets a history note (“Moved from {college.abbr} on today’s date”) and an audit-log entry. Dashboard and Reports & Analytics update straight away.</p>
        </>
      )}
    </Modal>
  );
}

function PaperTable({ papers, db }) {
  return (
    <div className="tbl-wrap" style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid #D9DEE4', borderRadius: 8 }}><table className="tbl">
      <thead><tr><th>ID</th><th>Title</th><th>Type</th><th>{PROGRAM}</th></tr></thead>
      <tbody>{papers.map((r) => <tr key={r.id}><td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.id}</td><td style={{ maxWidth: 380 }}><span className="clip" style={{ display: 'block', maxWidth: 380 }} title={r.title}>{r.title}</span></td><td style={{ fontSize: 13 }}>{TYPES[r.type].singular}</td><td style={{ fontSize: 13 }}>{r.course ? nameOf(db, 'courses', r.course, 'code') : '—'}</td></tr>)}</tbody></table>
    </div>
  );
}
