# SHADOW IQ

**Advanced Examination Performance Intelligence & Improvement System**

> *Know Your Performance. Master Your Progress.*

SHADOW IQ is a **mobile-first, offline-first Progressive Web Application (PWA)** built for competitive examination preparation — pre-configured for **Maharashtra Police Bharti** (9 default subjects with starter topics) while supporting custom examinations, marking rules, and isolated preparation profiles.

---

## Key Modules

1. **Command Center** — Live database-driven KPIs: total exams, attempted questions, overall accuracy (`Correct ÷ Attempted`), average/median/best/latest score (`Net Marks ÷ Max Marks`), recent improvement (percentage points & relative %), study activity, readiness indicator, subject overview, priority weaknesses, and recent history.
2. **Examination Engine** — Full CRUD for exams with custom positive/negative marking rules, optional subject-wise and topic-wise breakdowns, strict mathematical validation (`Correct + Incorrect + Unattempted = Total Questions`), audit history log, and confirmation dialogs.
3. **Central Analytical Engine (`src/analytics/`)** — Single deterministic calculation library computing all 20 required metrics safely with zero-denominator protection, negative-score support, floating-point precision rounding, and rolling averages.
4. **Statistical Intelligence Lab** — Rolling performance trend, score & accuracy distributions, subject comparison & mastery index, topic table, speed-vs-accuracy scatter plot, consistency index, retention analysis, study efficiency correlation (noting correlation ≠ causation), and plain-language explanations below every chart.
5. **Weakness Detection Engine** — Threshold-gated detection distinguishing *Low Accuracy*, *Low Attempt Rate*, *Slow Solving Speed*, *Inconsistent Performance*, and *Repeated Conceptual Mistakes*, with confidence ratings and insufficient-data warnings.
6. **Mistake Intelligence** — 8 categorized error types (`Conceptual`, `Calculation`, `Memory`, `Misreading`, `Careless`, `Time Pressure`, `Guessing`, `Knowledge Gap`), recurrence tracking, filtering, and resolution status workflow.
7. **Progress Prediction Engine** — Explainable blended OLS linear regression + 3-exam rolling average forecast with residual variability bounds, data-sufficiency gating (`n >= 3`), and clear **estimate-only** disclosures.
8. **Adaptive Study Planner** — Editable daily/weekly targets, subject time allocations, priority topics, revision checkpoints, and explicit study session logging (never assumes unrecorded hours).
9. **AI Performance Coach** — Provider-independent architecture defaulting to a **100% offline Local Analytical Engine** grounded solely in verified database records. Optional authenticated backend proxy configuration stores **zero API keys** in frontend source code.
10. **Historical Intelligence** — Daily, weekly (ISO), monthly, and custom date-range summaries and period comparisons.
11. **Profile Management** — Strictly isolated workspaces plus an optional, clearly-badged **`[DEMO]`** sample environment so production profiles never contain fabricated records.
12. **Data Management** — Versioned JSON backup/restore with **SHA-256 checksum verification**, import preview, duplicate detection, merge/replace modes, formula-injection-safe CSV export, integrity checker, and typed confirmation for full data clearing.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4
- **Visualization:** Recharts 3
- **Database:** IndexedDB via Dexie.js 4 (normalized v1 schema, atomic transactions)
- **State:** Zustand 5
- **Validation:** Zod 4
- **PWA:** `vite-plugin-pwa` + Workbox Service Worker + Web App Manifest
- **Testing:** Vitest, React Testing Library, `fake-indexeddb`, Playwright (Chrome)

---

## Getting Started

```bash
npm install
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server |
| `npm run typecheck` | Run TypeScript project check (`tsc -b`) |
| `npm run build` | Typecheck and build production bundle + PWA Service Worker |
| `npm run preview` | Preview built production bundle locally |
| `npm run test:run` | Run Vitest unit & integration test suite |
| `npm run test:coverage` | Run Vitest with coverage report |
| `npm run test:e2e` | Run Playwright E2E suite on mobile Android & desktop viewports |

---

## Database & Security Notes

- **Raw Records vs Derived Metrics:** Only verified raw entities are stored (`profiles`, `subjects`, `topics`, `exams`, `examResults`, `examHistoryLog`, `mistakes`, `studySessions`, `studyPlans`, `revisions`, `preferences`, `appMeta`). All scores, percentages, trends, weaknesses, and forecasts are recalculated live through `src/analytics/`.
- **No Fake Data:** Production profiles start with `0` examination records. Demo records exist strictly inside an explicit user-triggered `[DEMO]` profile (`isDemo: true`).
- **Local-First Honesty:** All core features work 100% offline. Cloud synchronization is **not** enabled in this build; use JSON backups to transfer data between devices.
- **No Exposed Secrets:** Zero API keys or tokens exist in the codebase. External AI coaching requires a user-supplied authenticated backend proxy endpoint.

---

## Known Limitations

- Cloud sync across devices is not included (manual JSON backup/restore is supported).
- Remote LLM coaching requires deploying your own authenticated backend proxy (local offline coach works out of the box).
- Forecasts and readiness indicators are statistical estimates based on recorded history and do not guarantee future exam outcomes.
