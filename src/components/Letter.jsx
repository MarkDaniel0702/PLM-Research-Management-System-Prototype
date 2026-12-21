// Email preview + Acknowledgement Letter (Rev 4). There is no mail server: this shows exactly what was "sent" and lets the
// researcher view, print / save the letter as PDF, or open it in their own email app (a free mailto: link; nothing is sent by the system).
import React from 'react';
import { Btn, Icon, Modal, useToast } from './ui.jsx';
import { letterHtml, letterParts, mailtoHref } from '../lib/letter.js';
import { fmtDateTime } from '../lib/data.js';
import { printHtml } from '../lib/export.js';

export default function LetterModal({ db, r, email, onClose }) {
  const toast = useToast();
  const p = letterParts(db, r);
  const html = letterHtml(p);
  const row = (k, v) => <div style={{ display: 'flex', gap: 8, fontSize: 13.5, padding: '2px 0' }}><span style={{ width: 62, color: '#5C6B7A', flexShrink: 0 }}>{k}</span><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{v}</span></div>;
  return (
    <Modal isOpen onClose={onClose} title="Acknowledgement Letter" width={760}
      footer={<>
        <Btn variant="ghost" onClick={onClose}>Close</Btn>
        <Btn variant="secondary" icon="external" onClick={() => { window.location.href = mailtoHref(r.email, p); toast('Opening your email app…', 'info'); }} title="Opens a ready-to-send draft in your own email program (free; the system sends nothing)">Open in email app</Btn>
        <Btn icon="printer" onClick={() => printHtml(html).then(() => toast('Letter ready: choose “Save as PDF” in the print dialog.', 'success'))}>Download / print (PDF)</Btn>
      </>}>
      <div style={{ background: '#F7F8FA', border: '1px solid #D9DEE4', borderRadius: 8, padding: '10px 14px', marginBottom: 12 }}>
        {row('From', 'PLM Research Office <no-reply@plm-rms.example>')}
        {row('To', r.email)}
        {row('Subject', <strong>{p.subject}</strong>)}
        {row('Sent', email ? `${fmtDateTime(email.sentAt)} · ${email.status}` : 'Not logged')}
      </div>
      <iframe title={`Acknowledgement Letter ${p.controlNo}`} srcDoc={html} style={{ width: '100%', height: 520, border: '1px solid #D9DEE4', borderRadius: 6, background: '#fff' }} />
      <p style={{ fontSize: 12.5, color: '#5C6B7A', marginTop: 8, lineHeight: 1.5, display: 'flex', gap: 6 }}>
        <Icon name="info" size={14} color="#5C6B7A" style={{ marginTop: 2 }} />Prototype: no real email is sent. “Sent” means it was added to the system’s email log (Administration → Email Log).
      </p>
    </Modal>
  );
}
