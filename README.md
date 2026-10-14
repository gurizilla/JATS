# JATS — Job Application Tracking System

A job-search tracker for people who want to treat their search like a product funnel: log every application, see where the pipeline leaks, and keep follow-ups from slipping.

Built as a [Claude](https://claude.ai) artifact: a single HTML page that uses Claude's runtime for storage and sign-in. Each signed-in person gets their own private tracker.

## Features

- **Pipeline by stage:** Saved → Applied → Screening → Interviewing → Offer, plus Blocked, Rejected and Withdrawn. Filter by stage and search by company, role, contact or notes.
- **Weekly targets:** applications are counted automatically from the pipeline; outreach, conversations, interview practice and portfolio work have +/− counters. Targets reset every Monday, and each person sets their own weekly application goal.
- **Follow-ups due:** anything with a next-action date in the next three days, with overdue items flagged.
- **Spreadsheet import (.xlsx / .csv):** columns are matched by name (English or Portuguese), approximate dates like `~2026-10-08` are handled, statuses map to stages, and duplicates are matched by posting link or company + role. Existing entries are never overwritten: the sheet only fills empty fields, and a stage only moves forward.
- **CSV export.**
- **Multi-user and private:** each person's data lives under their own path and is unreadable by anyone else, including the owner.
- Light and dark themes; works at phone width.

## How it runs

`index.html` is self-contained. Inside Claude it uses three runtime capabilities, declared in [`claude-artifact.json`](claude-artifact.json):

| Capability | Used for |
|---|---|
| `db` | Storage. Per-user data at `data/users/<id>/profile`, with `applications` and `weeks` collections under it. |
| `user` | The viewer's identity (id, name and avatar for the header). |
| `downloads` | CSV export. |

Access rules: only the owner can touch shared paths; each signed-in person reads and writes only their own `data/users/{self}` subtree.

The spreadsheet reader ([SheetJS](https://sheetjs.com) 0.18.5) is loaded from cdnjs on demand.

**Outside Claude** (for example, opened from GitHub Pages) the page still renders and works, but nothing is saved and there is no sign-in. It shows a notice saying so.

## Data model

```
data/users/<id>/profile            { headline, appsGoal, createdAt }
data/users/<id>/profile/applications/<docId>
  { company, role, stage, model, location, appliedBy, applied, source, link,
    contact, nextAction, nextDate, salary, notes, history[], createdAt, updatedAt }
data/users/<id>/profile/weeks/<YYYY-MM-DD of Monday>
  { outreach, conversations, practice, portfolio, week }
```

## Roadmap

- Standalone version for GitHub Pages with Firebase (Google sign-in + Firestore).
- Funnel view: conversion rate per stage and per source.
