# PLM Research Management System — Prototype

> **This is a prototype for demonstration and feedback.** It uses demo data only and stores everything in your own browser. Do not enter real personal or institutional data.

**Live demo:** https://markdaniel0702.github.io/PLM-Research-Management-System-Prototype/
**Leave feedback:** use the **Give feedback** button inside the app, or [open an issue](https://github.com/MarkDaniel0702/PLM-Research-Management-System-Prototype/issues/new).

## What it is

A clickable prototype of a research management and repository system for Pamantasan ng Lungsod ng Maynila (PLM). It replaces research spreadsheets with one system for recording, reporting and searching research output.

## Key features

- **Sign-in with roles:** Administrator, College Coordinator, Faculty Research Contributor, Student, Employee, Auditor. Menus and actions change by role.
- **Google Drive document link:** contributors paste a share link to the full research file; the record page shows an embedded preview with an "Open in Google Drive" fallback, and tables show which records have a link. Visible to the owner, the coordinator (own college) and the administrator. Sample links are placeholders, not real documents.
- **Coordinators** manage professors and students of their own course only: no Employee Research anywhere (menu, URL, search, reports, exports, dashboard).
- **Simple accounts for Faculty, Student and Employee:** a **My Submissions** page (an Uploaded total, per-type counts and a list of their own research with Control Numbers), tabs for their own Research, Presented Papers and Published Journals, a submission form, and their Acknowledgement Letters in the notification bell. No reports, search or admin screens, and they only ever see their own records.
- **Dashboard:** totals, charts and recent activity with year, semester and course filters.
- **Five record types:** Faculty Research, Employee Research (by office), Presented Papers, Published Journals, Student Research. Presented Papers and Published Journals are shared by faculty, students and employees (an *Author type* on each record). Search, filter, sort, add, edit, delete, and a detail page for each record.
- **Upload and Acknowledgement Letter:** there is no approval step. Submitting a paper uploads it (status **Uploaded**), gives it a unique **Control Number** (`PLM-RMS-2026-000001`, restarting each calendar year) and logs an **Acknowledgement Letter** email to the researcher. The letter can be viewed, printed or saved as PDF from the record page, and every sent email is listed in **Administration → Email Log**.
- **Paper details:** each paper has a researcher email (validated), an abstract (250 to 300 words, live counter, submission blocked outside that range), up to 10 keywords (tag input with a shared saved-keyword library, cleaned up in **Administration → Keyword Library**), and a per-author **title editor** (Dr., Atty., Prof., Engr., Mr., Ms., Mrs. or Other with free text) that is shown with the name in tables, details, the letter and exports.
- **Journal Type** (Published Journals): Scopus, Web of Science, CHED Accredited Journals, Pantas or Others (with a text box to specify). Required on the form, with a column and a filter in the list.
- **Research Agenda tagging:** every paper is tagged automatically from its title, abstract and keywords with a simple keyword rule (no AI service), plus a Yes/No **Sustainability** flag. Shown in lists, filters, record pages and Reports & Analytics (a dedicated report plus builder columns). The administrator can correct a tag by hand; corrections are audited.
- **Administrator leave delegation:** the administrator picks a delegate and a start and end date (**Administration → Leave Delegation**). While it is active the delegate has administrator rights and sees an "Acting as delegate" banner; access ends automatically after the end date and can be revoked at any time. Assignments, revocations and every action a delegate takes are in the Audit Log.
- **Courses (admin):** deactivate a course, then **merge** all its papers into one active course or **split** them across several, with a preview and confirmation. Moved papers keep a "Moved from … on …" note, and counts and reports follow.
- **Reports:** standard reports (including Research Agenda & Sustainability) plus a custom report builder. Export to Excel (.xlsx) or PDF (use the print dialog and choose "Save as PDF").
- **Repository search:** keyword search with filters, results grouped by type.
- **Maintenance:** manage colleges, courses (programs), faculty, students, employees, offices, semesters, academic years, journal types and funding agencies.
- **Administration:** user accounts, leave delegation, email log, keyword library (merge duplicates, fix or remove keywords), read-only audit log, system settings, and a "Reset demo data" button.
- **Works on phones and desktops.**

## Tech stack

Vite, React 18, React Router (hash routing), Chart.js, write-excel-file. No backend: data is saved in the browser's `localStorage`.

## Run it locally

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev        # open http://localhost:5173
```

To test the production build: `npm run build && npm run preview`.

## Demo logins

Demo data only. These are also shown on the login screen.

| Role | Email | Password |
|---|---|---|
| Research Office Administrator | admin@plm.edu.ph | Admin@123 |
| College Coordinator (one per college: ca, casbe, cba, ced, ce, chass, cistm, cl, cm, cn, cpt, cpa, cs, cthm, gsl) | `<college-id>.research@plm.edu.ph` (e.g. ce.research@plm.edu.ph) | Coord@123 |
| Faculty Research Contributor (Dr. Maria Santos, CE) | msantos@plm.edu.ph | Faculty@123 |
| Faculty Research Contributor (Dr. Jose Reyes, CS) | jreyes@plm.edu.ph | Faculty@123 |
| Research Office Staff (a viewer/auditor who is **currently the administrator's delegate**) | staff@plm.edu.ph | Staff@123 |
| Student (Aira Valdez, CISTM) | avaldez@plm.edu.ph | Student@123 |
| Student (Andrei Reyes, CE) | areyes@plm.edu.ph | Student@123 |
| Employee (Accounting Office) | mdelacruz@plm.edu.ph | Employee@123 |
| Employee (Security Office) | esantos@plm.edu.ph | Employee@123 |
| Viewer / Auditor | audit@plm.edu.ph | Audit@123 |

`former.faculty@plm.edu.ph` / `Faculty@123` is a deactivated account, used to show that sign-in is blocked.

The sample delegation (staff@plm.edu.ph acting for the administrator) runs from two days before you first open the app to four weeks after, so the banner is visible straight away. Reset demo data restarts it. **CIT (College of Industrial Technology, legacy)** is a deactivated course that still owns six sample papers, so the Courses screen has something to merge or split.

## Project structure

```
index.html            page shell
public/               seal image
src/
  main.jsx, App.jsx   start-up and routes
  schema.js           record types, master-data lists, roles
  seed.js             demo data
  samples/            sample abstracts (250 to 300 words) and keywords, keyed by record title
  store.js            data storage, sign-in, audit log
  perm.js             who can see and do what
  index.css           responsive styles
  components/         shared UI, layout, record form, export menu
  pages/              Login, Dashboard, MySubmissions, Records, RecordDetail,
                      Reports, Repository, Maintenance, Courses, Admin
  lib/                data helpers, validation, column definitions, export, agenda tagging,
                      Acknowledgement Letter, delegation dates, saved keyword library
scripts/check.mjs     data and rule checks (npm run check)
deploy.sh             publishes the built site to the gh-pages branch
```

## Deploy it (free)

**GitHub Pages (recommended):**

1. Run `bash deploy.sh` (builds the site and pushes it to the `gh-pages` branch).
2. On GitHub open **Settings → Pages**, set **Source** to **Deploy from a branch**, choose **gh-pages** and **/ (root)**, then **Save**.
3. After a minute the site is live at the link at the top of this README.

**Netlify or Vercel:** import this repository, use build command `npm run build` and publish folder `dist`. No environment variables are needed.

## Notes and limits

- Each visitor's changes stay in their own browser and are not shared. Use **Administration → System Settings → Reset demo data** to start over.
- Passwords are stored in plain text in the browser. This is acceptable for a demo only; a real system needs a secure backend.
- The sample data has 113 demo research entries across all roles, all with status Uploaded. Sample emails use the reserved `example.com` domain.
- **Email:** there is no email server and nothing is delivered. A "sent" email is a row in the email log with a full preview, and the letter has an **Open in email app** button (a free `mailto:` link). To send real email later, a free plan such as [EmailJS](https://www.emailjs.com) (about 200 emails a month) could be called from `saveRecord` in `src/store.js`; it needs a public key and template ID, which are deliberately not included here.
- Research Agenda types (our assumption; no list was provided): Education and Learning; Health and Wellness; Information Technology, AI and Data; Engineering and Built Environment; Environment and Energy; Business, Finance and Economy; Governance, Law and Public Policy; Culture, Language and Society; Natural and Applied Sciences; Tourism, Hospitality and Heritage; General / Unclassified (no keyword match). Edit the keyword lists in `src/lib/agenda.js`.
- `npm run check` runs asserts over the sample data and the rules above.
- Not built yet: file attachments.
