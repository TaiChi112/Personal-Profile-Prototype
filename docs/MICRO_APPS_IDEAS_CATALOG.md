# Micro-Apps Ideas & Prototypes Archive Catalog

Permanent catalog of all **62** archived micro-app prototypes preserved prior to the PR 3B Personal Hub pruning of `taichi112.works`.

## Permanent Git Archive & Recovery

- **Archive Branch:** `archive/micro-apps-prototypes`
- **Annotated Tag:** `archive-micro-apps-v1`
- **Archive Commit SHA:** `34db9c5e23943219e4aadb27bdceac7c5984b01e`

### Restore a Single Prototype

```bash
# Restore a micro-app from the annotated tag
git checkout archive-micro-apps-v1 -- "app/projects/(micro-apps)/<slug>"

# Restore agent-mesh-orchestrator
git checkout archive-micro-apps-v1 -- app/projects/agent-mesh-orchestrator

# Restore its matching MDX doc if present
git checkout archive-micro-apps-v1 -- content/projects/<slug>.mdx
```

### Browse the Full Archived Tree

```bash
git show archive-micro-apps-v1:app/projects/\(micro-apps\)
```

## Summary by Category

| Category | Count |
| :--- | ---: |
| AI & Agentic Systems | 17 |
| Developer Tools & Architecture | 9 |
| Finance & Wealth | 10 |
| Health, Habit & Wellness | 12 |
| Productivity & Lifestyle | 14 |
| **Total** | **62** |

## Full Prototype Catalog

### AI & Agentic Systems (17)

| Slug | Concept / Idea Summary | Category | Original Route | Key Tech / Storage Notes |
| :--- | :--- | :--- | :--- | :--- |
| `agent-mesh-orchestrator` | Interactive architecture case study and replay simulator for a multi-account AI agent mesh with SQLite WAL fencing tokens, AST blast-radius gatekeeping, and OWASP ASI01-ASI10 HITL controls. | AI & Agentic Systems | `/projects/agent-mesh-orchestrator` | Client-side React/TS |
| `agentic-testing` | Model-based testing (MBT) graph topology studio for synthesizing high-leverage workflow edge cases and Playwright QA plans. | AI & Agentic Systems | `/projects/agentic-testing` | API routes, ReactFlow, Framer Motion, LLM/AI |
| `ai-bridge-health` | Resilient LLM gateway telemetry console monitoring circuit breakers, daily FinOps token/micro-USD budgets, PII redaction, and audit archives. | AI & Agentic Systems | `/projects/ai-bridge-health` | API routes, Prisma/Repo, LLM/AI |
| `ai-copywriter` | Ai Copywriter interactive prototype | AI & Agentic Systems | `/projects/ai-copywriter` | Client-side React/TS |
| `ai-interviewer` | Ai Interviewer interactive prototype | AI & Agentic Systems | `/projects/ai-interviewer` | Client-side React/TS |
| `course-generator` | Course Generator interactive prototype | AI & Agentic Systems | `/projects/course-generator` | Client-side React/TS |
| `legal-scanner` | Legal Scanner interactive prototype | AI & Agentic Systems | `/projects/legal-scanner` | Client-side React/TS |
| `omni-qa` | Omni Qa interactive prototype | AI & Agentic Systems | `/projects/omni-qa` | Framer Motion, ReactFlow |
| `omni-qa-executive` | Omni Qa Executive interactive prototype | AI & Agentic Systems | `/projects/omni-qa-executive` | ReactFlow, Recharts, Framer Motion |
| `omni-qa-godmode` | Omni Qa Godmode interactive prototype | AI & Agentic Systems | `/projects/omni-qa-godmode` | ReactFlow, Framer Motion |
| `omni-qa-premium` | Omni Qa Premium interactive prototype | AI & Agentic Systems | `/projects/omni-qa-premium` | ReactFlow, Framer Motion |
| `omni-qa-quantum` | Omni Qa Quantum interactive prototype | AI & Agentic Systems | `/projects/omni-qa-quantum` | ReactFlow, Framer Motion |
| `omni-qa-sentient` | Omni Qa Sentient interactive prototype | AI & Agentic Systems | `/projects/omni-qa-sentient` | ReactFlow, Framer Motion |
| `pms-agent` | Performance Management System workbench featuring SMART goal synthesis, in-cycle drift evidence tracking, and executive curve calibration. | AI & Agentic Systems | `/projects/pms-agent` | LLM/AI, Zustand, localStorage, API routes |
| `proposal-writer` | Proposal Writer interactive prototype | AI & Agentic Systems | `/projects/proposal-writer` | Client-side React/TS |
| `receipt-extractor` | Receipt Extractor interactive prototype | AI & Agentic Systems | `/projects/receipt-extractor` | Client-side React/TS |
| `stateflow-ai` | Executable SSOT state-machine workbench with cyclomatic complexity costing, SOW baseline diffing, client approval portal, and compliance evidence packs. | AI & Agentic Systems | `/projects/stateflow-ai` | API routes, LLM/AI, localStorage, Prisma/Repo, Zustand |

### Developer Tools & Architecture (9)

| Slug | Concept / Idea Summary | Category | Original Route | Key Tech / Storage Notes |
| :--- | :--- | :--- | :--- | :--- |
| `architecture-diagram` | Architecture Diagram interactive prototype | Developer Tools & Architecture | `/projects/architecture-diagram` | Client-side React/TS |
| `component-marketplace` | Component Marketplace interactive prototype | Developer Tools & Architecture | `/projects/component-marketplace` | Client-side React/TS |
| `db-schema-converter` | Db Schema Converter interactive prototype | Developer Tools & Architecture | `/projects/db-schema-converter` | Client-side React/TS |
| `github` | Explore GitHub data using 3 dynamic layouts. | Developer Tools & Architecture | `/projects/github` | Prisma/Repo, Recharts, API routes, Zustand, localStorage |
| `glass-dash` | A beautiful glassmorphism dashboard. | Developer Tools & Architecture | `/projects/glass-dash` | Prisma/Repo, Zustand |
| `os-impact-score` | Os Impact Score interactive prototype | Developer Tools & Architecture | `/projects/os-impact-score` | Client-side React/TS |
| `regex-lab` | A real-time Regular Expression tester and visualizer. | Developer Tools & Architecture | `/projects/regex-lab` | Zustand |
| `sort-viz` | Interactive visualizations of sorting algorithms. | Developer Tools & Architecture | `/projects/sort-viz` | Zustand |
| `type-trainer` | Developer typing speed and accuracy trainer. | Developer Tools & Architecture | `/projects/type-trainer` | Zustand |

### Finance & Wealth (10)

| Slug | Concept / Idea Summary | Category | Original Route | Key Tech / Storage Notes |
| :--- | :--- | :--- | :--- | :--- |
| `bill-splitter` | Split bills and generate PromptPay QR codes. | Finance & Wealth | `/projects/bill-splitter` | Zustand |
| `cash-flow` | Visualize where your money goes. | Finance & Wealth | `/projects/cash-flow` | Zustand |
| `crypto` | A real-time cryptocurrency dashboard tracking live prices via Server-Sent Events (SSE) and full DB integration. | Finance & Wealth | `/projects/crypto` | Recharts, API routes |
| `finance-flow` | Minimalist income and expense tracker. | Finance & Wealth | `/projects/finance-flow` | Prisma/Repo, API routes, Zustand |
| `lend-ledger` | Keep track of items and money you lent to friends. | Finance & Wealth | `/projects/lend-ledger` | Prisma/Repo, API routes |
| `salary-estimator` | Salary Estimator interactive prototype | Finance & Wealth | `/projects/salary-estimator` | Client-side React/TS |
| `smart-deal` | Compare prices and find the best value for money. | Finance & Wealth | `/projects/smart-deal` | Zustand |
| `sub-auditor` | Manage your monthly subscriptions and find hidden costs. | Finance & Wealth | `/projects/sub-auditor` | Zustand |
| `thai-tax` | Step-by-step Thai income tax calculator. | Finance & Wealth | `/projects/thai-tax` | Zustand |
| `wealth-viz` | Visual Net Worth and Asset Dashboard. | Finance & Wealth | `/projects/wealth-viz` | Zustand |

### Health, Habit & Wellness (12)

| Slug | Concept / Idea Summary | Category | Original Route | Key Tech / Storage Notes |
| :--- | :--- | :--- | :--- | :--- |
| `body-metrics` | Calculate your BMI and BMR easily. | Health, Habit & Wellness | `/projects/body-metrics` | Zustand |
| `focus-flow` | A productivity application designed for deep work. | Health, Habit & Wellness | `/projects/focus-flow` | Zustand |
| `focus-idle` | Pomodoro timer meets idle building game. | Health, Habit & Wellness | `/projects/focus-idle` | Zustand |
| `fridge-tracker` | Track grocery expiry dates to reduce food waste. | Health, Habit & Wellness | `/projects/fridge-tracker` | Zustand |
| `habit-rpg` | Level up your life with this gamified habit tracker. | Health, Habit & Wellness | `/projects/habit-rpg` | Prisma/Repo, API routes |
| `hydrate` | Visually track your daily water intake. | Health, Habit & Wellness | `/projects/hydrate` | Zustand |
| `life-heatmap` | GitHub-style 365 days activity tracker. | Health, Habit & Wellness | `/projects/life-heatmap` | Zustand |
| `macro-calc` | Calculate calories from Protein, Carbs, and Fat. | Health, Habit & Wellness | `/projects/macro-calc` | Zustand |
| `med-tracker` | Daily checklist for medications and supplements. | Health, Habit & Wellness | `/projects/med-tracker` | Zustand |
| `sleep-sync` | Calculate optimal sleep cycles to wake up refreshed. | Health, Habit & Wellness | `/projects/sleep-sync` | Zustand |
| `tabata-timer` | Interval timer for HIIT workouts. | Health, Habit & Wellness | `/projects/tabata-timer` | Zustand |
| `zen-mood` | Simple daily mood and energy tracker. | Health, Habit & Wellness | `/projects/zen-mood` | Zustand |

### Productivity & Lifestyle (14)

| Slug | Concept / Idea Summary | Category | Original Route | Key Tech / Storage Notes |
| :--- | :--- | :--- | :--- | :--- |
| `chore-divider` | Fairly distribute household chores among roommates. | Productivity & Lifestyle | `/projects/chore-divider` | Zustand |
| `decision-wheel` | Random choice generator for daily decisions. | Productivity & Lifestyle | `/projects/decision-wheel` | Zustand |
| `flashcards` | Spaced repetition memory cards for developers. | Productivity & Lifestyle | `/projects/flashcards` | Zustand |
| `google-books` | A hybrid-layout library explorer powered by Google Books API. | Productivity & Lifestyle | `/projects/google-books` | Recharts, API routes, Zustand |
| `kanban` | A drag-and-drop Kanban board for task management. | Productivity & Lifestyle | `/projects/kanban` | Prisma/Repo, API routes, Zustand |
| `noteflow` | A dual-pane markdown editor with local persistence. | Productivity & Lifestyle | `/projects/noteflow` | Prisma/Repo, API routes |
| `pack-mate` | Smart travel checklist generator based on trip type. | Productivity & Lifestyle | `/projects/pack-mate` | Zustand |
| `park-pin` | Never forget where you parked your car in a mall. | Productivity & Lifestyle | `/projects/park-pin` | Zustand |
| `recipe-scaler` | Easily scale recipe ingredients up or down. | Productivity & Lifestyle | `/projects/recipe-scaler` | Zustand |
| `skill-radar` | Spider chart for analyzing personal skills. | Productivity & Lifestyle | `/projects/skill-radar` | Zustand |
| `smart-timetable` | Visual weekly schedule planner. | Productivity & Lifestyle | `/projects/smart-timetable` | Zustand |
| `time-block` | Visualize your 24-hour time allocation. | Productivity & Lifestyle | `/projects/time-block` | Prisma/Repo, API routes |
| `todo` | A local-first interactive Todo mini-app built into the portfolio. | Productivity & Lifestyle | `/projects/todo` | Client-side React/TS |
| `trip-planner` | Calculate fuel, resting points, and trip risks. | Productivity & Lifestyle | `/projects/trip-planner` | Prisma/Repo |

