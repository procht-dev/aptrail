# Aptrail — Technical & Product Blueprint

> **Document Status:** Locked Architecture Blueprint (`v1.1` — Ready for Phase 1 Scaffolding)  
> **Product Name:** **Aptrail** (*Aptitude* + *Trail*)  
> **Product Archetype:** Local-First Spatial Goal Tracker & Playable DAG Skill-Tree  
> **Design Benchmark:** Obsidian Canvas × Linear × Subtle RPG Progression  

---

## Executive Summary

Most goal trackers fail long-horizon ambitions (mastering calisthenics, learning Japanese, transitioning into staff engineering) because flat checklists destroy **dependency context**—showing 60 tasks at once creates overwhelm rather than momentum. Conversely, visual whiteboard tools (Miro, Obsidian Canvas) lack **stateful progression and daily actionability**, turning goal maps into static drawings that rot after week one.

**Aptrail** is a **60fps, local-first Directed Acyclic Graph (DAG) goal tracker** built on two tightly coupled surfaces:
1. **The Skill Trail / Canvas (Architect View):** An infinite, tactile canvas where prerequisites visually wire into downstream skills and completing a node illuminates unlocking pathways.
2. **Active Quests (Execution View):** A zero-clutter, mobile-first daily action list dynamically computed from the DAG that surfaces *only* nodes whose prerequisites are currently satisfied.

### Locked Pre-Scaffolding Decisions
- **Progress Mechanics:** Strictly **finite milestones** (boolean check-off, numeric `current / target` counters, and sub-milestone checklists)—explicitly omitting recurring daily streak timers so parallel skill branches never create maintenance guilt.
- **Hierarchy Model:** **Styled parent nodes** (`root` and `domain` node variants wired directly in the DAG) rather than resizable bounding-box frames, preserving crisp `elkjs` auto-layout and mobile ergonomics.
- **Visual Palette:** **Precision Cartography** dark-mode palette (Obsidian-Slate surfaces with Cobalt, Amber, Emerald, and Burnished Gold state semantics).
- **Package Manager & Runtime:** **`pnpm`** on Node.js LTS.

---

## 1. Tech Stack & Commercial Fit

Every layer below is selected for **locked 60fps rendering on 200–800 node graphs**, **near-zero idle infrastructure cost**, and **solo-developer velocity**.

### 1.1 Recommended Stack Matrix

| Layer | Selection | Why It Wins for This Product |
| :--- | :--- | :--- |
| **App Framework** | **Next.js 15+ (App Router, TypeScript strict)** | Co-locates SSR/SEO surfaces (`/`, `/templates/[slug]`, dynamic OG graph cards) with a purely client-rendered workspace (`/app/*`) in a single codebase. |
| **Graph Engine** | **`@xyflow/react` (React Flow v12)** | Viewport culling (`onlyRenderVisibleElements`), crisp accessible HTML/SVG custom nodes, port snapping, box selection, and controlled hooks out of the box—saving 3+ months vs. raw WebGL/PixiJS while maintaining 60fps up to ~1,000 nodes. |
| **Auto-Layout** | **`elkjs` (inside a Web Worker)** | Industry-standard Sugiyama layered DAG algorithm (`layered`). Unlike unmaintained `dagre`, handles multi-parent DAG merges, directional switching (`TB`/`LR`), and port spacing off the main UI thread with zero frame drops. |
| **UI & Styling** | **Tailwind CSS v4 + Radix Primitives + Motion** | Zero-runtime CSS tokens, accessible keyboard-first primitives (Command Palette, Slide-over Inspector, Dialogs), and GPU-composited micro-interactions. |
| **Client State** | **Zustand + `immer` + `zundo`** | Selector-scoped subscriptions prevent full-canvas React re-renders during drag/zoom; `zundo` provides instant temporal Undo/Redo middleware over graph topology edits. |
| **Local Storage** | **Dexie.js (IndexedDB)** | 0ms local reads/writes, full offline PWA operation (e.g., basement gym check-offs), and zero database spend for anonymous/Free tier users. |
| **Cloud DB & ORM** | **Neon Serverless Postgres + Drizzle ORM** | Zero cold-start binary overhead, strict TypeScript SQL types, fast batch upserts for sync deltas, and branch-per-PR database previews. |
| **Validation** | **Zod** | Single source of truth for API payloads, portable `.aptrail.json` files, and AI structured output schemas. |
| **Auth** | **Better Auth (Drizzle adapter)** | Self-hosted in our own Postgres tables—no `\$0.02`/MAU pricing cliffs when free template users spike, native Polar.sh plugin, Magic Link + Google/GitHub OAuth. |
| **Payments (MoR)** | **Polar.sh** | Merchant of Record handles global EU/UK VAT, US sales tax nexus, invoicing, subscriptions, and one-time Lifetime passes without Stripe Tax overhead. |

### 1.2 Architectural Decision: Why "Local-First + Outbox Sync" Beats Full CRDTs

**Recommendation:** Adopt a **Local-First IndexedDB architecture with an Asynchronous Outbox Cloud Sync** for Pro users—explicitly **avoiding multi-peer CRDTs** (Yjs / Automerge) in v1.

- **Why Local-First is essential:** Canvas interactions (dragging nodes, checking sub-tasks, toggling states) must feel instantaneous (`< 16ms`) and work offline on mobile PWAs. Furthermore, letting visitors build their first tree immediately with **zero sign-up wall** dramatically increases activation while keeping Free-tier server costs at `\$0.00`.
- **Why CRDTs are the wrong tool here:** Goal tracking is **single-player across multiple devices** (desktop planning + phone execution), not simultaneous 10-cursor multiplayer editing. Merging concurrent offline CRDT graph edits can silently violate **DAG acyclicity** (Device A adds `X -> Y` offline while Device B adds `Y -> X`). An append-only **Outbox Mutation Queue** synced to Postgres—where server-side cycle validation acts as final authority—delivers 95% of the UX benefit at 20% of the engineering complexity.

### 1.3 Monetization & Feature Boundary (Free vs. Pro)

The paywall is placed at **scale, cross-device convenience, and AI acceleration**, never crippling the core graph engine or holding user data hostage.

| Capability | Free ("Pathfinder") | Pro ("Architect" — \$7/mo · \$60/yr · \$119 Lifetime) |
| :--- | :--- | :--- |
| **Active Skill Trees** | Up to **3 trees** (unlimited nodes per tree) | **Unlimited** trees & archives |
| **Storage & Sync** | Local-only (IndexedDB + manual JSON backup) | **Instant Cloud Sync** across Desktop & Mobile PWA + cloud version snapshots |
| **DAG Engine & Views** | Full `AND`/`OR` logic, Canvas + Active Quests | Full `AND`/`OR`/`K-of-N` logic + **Unified Cross-Tree Active Quests** |
| **Templates** | Clone free official & community templates | Publish unlisted/private share links + custom public author profile |
| **AI Skill Tree Architect** | 2 lifetime trial generations (post-signup) | **30 AI generations / branch expansions per month** |
| **Analytics** | Trail completion % & milestone log | **Milestone velocity trends**, activity history, domain balance radar |

> **Indie Commercial Note:** Including a **\$119 Lifetime "Founder Pass"** alongside the \$7/mo subscription via Polar.sh aligns strongly with the Obsidian/PKM audience (who actively resist subscription fatigue) and front-loads early runway cashflow.

---

## 2. Application Architecture & Data Model

### 2.1 Core Database Schema (PostgreSQL / Drizzle + Dexie Parity)

All primary keys use **ULIDs** (client-generatable offline, lexicographically time-sortable, URL-safe). Deletions on synced entities (`boards`, `nodes`, `edges`) use `deleted_at` soft-delete tombstones so offline devices reconcile removals cleanly.

```mermaid
erDiagram
    USERS ||--o{ BOARDS : owns
    USERS ||--o{ PROGRESS_LOGS : records
    USERS ||--o{ TEMPLATES : publishes
    BOARDS ||--o{ NODES : contains
    BOARDS ||--o{ EDGES : wires
    BOARDS ||--o{ PROGRESS_LOGS : tracks
    TEMPLATES ||--o{ BOARDS : "forked into"
    NODES ||--o{ EDGES : "source_node_id"
    NODES ||--o{ EDGES : "target_node_id"
    NODES ||--o{ PROGRESS_LOGS : logs

    USERS {
        text id PK "ULID"
        text email UK
        text name
        text plan_tier "free | pro | lifetime"
        text polar_customer_id
        int ai_credits_remaining
        timestamptz created_at
    }

    BOARDS {
        text id PK "ULID"
        text user_id FK
        text forked_from_template_id FK "nullable"
        text title
        text icon
        text layout_direction "TB | LR"
        jsonb viewport_state "{x, y, zoom}"
        bigint sync_revision
        timestamptz updated_at
        timestamptz deleted_at "nullable tombstone"
    }

    NODES {
        text id PK "ULID"
        text board_id FK
        text type "root | domain | skill | milestone"
        text title
        text summary
        text notes_md
        real position_x
        real position_y
        text unlock_mode "ALL | ANY | THRESHOLD"
        smallint unlock_threshold "default 1"
        text manual_status "idle | in_progress | completed | mastered"
        boolean force_unlocked "default false"
        jsonb metric_config "{kind, current, target, unit, checklist[]}"
        jsonb resources "[{title, url, kind}]"
        smallint xp_weight "default 10"
        timestamptz completed_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    EDGES {
        text id PK "ULID"
        text board_id FK
        text source_node_id FK
        text target_node_id FK
        text edge_kind "prerequisite | synergy"
        text label "nullable"
        timestamptz updated_at
        timestamptz deleted_at
    }

    PROGRESS_LOGS {
        text id PK "ULID"
        text board_id FK
        text node_id FK
        text user_id FK
        text action "status_change | metric_delta | checklist_toggle"
        real delta_value "nullable"
        text note "optional session note"
        timestamptz logged_at
    }

    TEMPLATES {
        text id PK "ULID"
        text author_id FK
        text slug UK "SEO indexed"
        text title
        text category
        text difficulty "beginner | intermediate | advanced"
        int node_count
        int clone_count
        boolean is_official
        jsonb graph_snapshot "Versioned portable DAG payload"
        timestamptz published_at
    }
```

#### Critical Data-Modeling Invariant: Separating `manual_status` from `computed_state`
Never store `locked` or `available` as a destructive overwrite of the user's progress column. Instead:
- **`manual_status` (Persisted User Intent):** `'idle' | 'in_progress' | 'completed' | 'mastered'`.
- **`computed_state` (Derived Deterministic State):** `'locked' | 'available' | 'in_progress' | 'completed' | 'mastered'`.

*Why this matters:* Suppose a user logs `6/10` pull-up sessions (`manual_status = 'in_progress'`) on Node B, and later inserts a new upstream warm-up prerequisite Node X (`X -> B`) or temporarily unchecks Parent A. Node B transitions to `computed_state = 'locked'` (visually dimmed with a *"Paused — prerequisite incomplete"* badge) **without erasing its `6/10` progress or Markdown notes**. Once X or A is completed, Node B immediately resumes `'in_progress'` at `6/10`!

#### Key Database Indexes
- `nodes (board_id) WHERE deleted_at IS NULL` — Fast full-board hydration (`< 5ms` for 500 rows).
- `edges (board_id, source_node_id, target_node_id) UNIQUE WHERE deleted_at IS NULL` — Prevents duplicate edges at the DB level.
- `progress_logs (user_id, logged_at DESC)` — Powers fast milestone session history and completion velocity charts.
- `templates (category, clone_count DESC)` & `templates (slug) UNIQUE` — Fast public template browsing and SEO lookups.

---

### 2.2 DAG & Unlock Engine Specification

All graph mechanics reside in a **100% pure, zero-dependency TypeScript domain module (`src/core/dag`)** shared identically by client UI, Web Workers, and server API validation.

#### Node State Machine

```mermaid
stateDiagram-v2
    [*] --> Locked : Unmet prerequisites
    [*] --> Available : Root node (0 prereqs)
    Locked --> Available : Prereq rule satisfied (AND / OR / K-of-N)
    Available --> InProgress : User starts node or increments metric > 0
    InProgress --> Available : Reset metric to 0 / set Idle
    Available --> Completed : Check off / metric reaches target
    InProgress --> Completed : Check off / metric reaches target
    Completed --> Mastered : Promote to Mastered tier
    Mastered --> Completed : Demote from Mastered
    Completed --> InProgress : Uncheck / reopen
    Available --> Locked : Upstream prereq unchecked or new prereq wired
    InProgress --> Locked : Upstream prereq unchecked (progress preserved)
    Completed --> Locked : Upstream prereq unchecked (completion preserved, stops propagating)
```

> **Transitive Gating Rule:** A node only satisfies its outgoing `prerequisite` edges when its **`computed_state`** (not merely `manual_status`) is `Completed` or `Mastered`. Thus, unchecking a root node cleanly cascades lock state down dependent branches in a single topological pass without deleting downstream user data. An explicit `force_unlocked: boolean` escape hatch in the Node Inspector lets experienced users bypass prerequisites for skills they already possess (e.g., skipping *"Incline Push-ups"* when starting mid-tree).

#### Unified Prerequisite Evaluator (`ALL` / `ANY` / `THRESHOLD`)
Let $P(v)$ be the set of active upstream nodes connected to $v$ via `edge_kind = 'prerequisite'` (`synergy` edges are visual reference links only and never gate unlocks). Let $S(v) = \{ u \in P(v) \mid \text{computedState}(u) \in \{\text{Completed}, \text{Mastered}\} \}$.

Node $v$ is **topologically unlocked** if `v.forceUnlocked === true` OR $|P(v)| = 0$ OR:
- **`ALL` (`AND`, default):** $|S(v)| = |P(v)|$
- **`ANY` (`OR`):** $|S(v)| \ge 1$
- **`THRESHOLD` ($K$-of-$N$):** $|S(v)| \ge \min(\text{v.unlockThreshold}, |P(v)|)$ *(e.g., "Complete any 2 of 3 Core foundations to unlock Front Lever Prep")*

#### Cycle Detection & Topological Propagation Algorithms
1. **Interactive Edge Validation (`canCreateEdge(adj, sourceId, targetId)` — `O(V + E)`):**
   - Triggered on port hover/drop in React Flow and inside `POST /api/sync` before DB commit.
   - Rejects immediately if `sourceId === targetId` (self-loop) or duplicate edge exists.
   - Runs **BFS reachability** starting from `targetId` following existing `prerequisite` edges. If `sourceId` is visited, adding `sourceId -> targetId` would close a cycle. Returns `{ valid: false, cyclePath: [targetId, ..., sourceId, targetId] }` so the UI flashes the offending loop briefly in crimson and explains *why* the wire was rejected.
2. **Batch Validation & State Propagation (`evaluateGraph(nodes, edges)` — `O(V + E)`):**
   - Runs **Kahn's Algorithm** (in-degree queue) over active `prerequisite` edges.
   - If `visitedCount < activeNodes.length`, isolates the strongly connected/cyclic nodes and rejects malformed JSON imports or AI outputs.
   - Evaluates `computed_state` strictly in topological order from roots to leaves in **one linear pass** (`< 0.4ms` for 500 nodes in V8).
   - Diffs against previous `computed_state` map to emit `{ statesById, newlyUnlockedIds, newlyUnlockedEdgeIds, activeQuestIds }`—driving deterministic unlock animations and the Active Quests view.

---

### 2.3 Solving the "Blank Canvas" Problem

A graph tool lives or dies in the **first 45 seconds**. Asking new users to manually wire 40 nodes from an empty screen guarantees high bounce rates.

1. **Zero-Blank-Screen Onboarding & Flagship Templates:**
   - First launch opens a compact **"Choose Your First Questline"** launcher offering 6 curated, domain-accurate starter DAGs (*Bodyweight Calisthenics*, *Full-Stack Engineer Roadmap*, *Language Fluency N5->N2*, *5K to Marathon*, *Music Production*, *Indie SaaS Launch*) alongside *"Generate with AI"* and *"Start from Minimal 4-Node Seed"*.
   - Selecting a template clones `templates.graph_snapshot`, remaps all IDs to fresh ULIDs in `< 20ms`, and highlights the unlocked root node with a subtle onboarding pulse (*Time-to-First-Unlock `< 20s`*).
2. **Portable Versioned JSON (`*.aptrail.json`):**
   - Standardized Zod schema (`schemaVersion: 1`) supporting export **as clean template** (strips personal logs/timestamps) or **full backup** (includes progress logs).
   - Coordinate-optional import: if an imported JSON omits `(position_x, position_y)` (e.g., crafted by hand or external script), the importer automatically runs `elkjs` to lay out the graph cleanly upon import.
3. **AI-Assisted Skill Tree Architect (Full Tree & Branch Expansion):**
   - **Pipeline Architecture:** LLMs excel at curriculum decomposition but fail at pixel geometry and occasionally emit cycles. Our pipeline separates semantics from geometry:
     ```mermaid
     flowchart LR
         A["User Goal + Current Level"] --> B["Server API (Rate Limited)"]
         B --> C["Gemini Structured Output (JSON Schema)"]
         C --> D["Zod Parse + Cycle Sanitizer (Back-Edge Pruner)"]
         D --> E["Client Web Worker: elkjs Layered Layout"]
         E --> F["Interactive Ghost Preview on Canvas"]
         F --> G["Accept / Regenerate / Tweak"]
     ```
   - **Two High-Value AI Modes:**
     1. *Full Tree Seed:* Generates a balanced 18–35 node DAG across 3–5 progressive tiers with concrete metrics (e.g., `"3x8 Strict Pull-ups"` instead of vague `"Get stronger"`).
     2. *Contextual Node Expansion ("Break This Down"):* Right-click any daunting leaf node on an existing tree and generate 4–6 progressive sub-prerequisite steps wired cleanly into it.

---

## 3. UI/UX & Design System (Obsidian / Linear Grade)

### 3.1 Aesthetic Direction: "Precision Cartography"

Rather than cartoonish RPG parchment, pixel swords, or generic SaaS neon gradients, the visual language behaves like a **precision dark-mode instrument**—quiet graphite surfaces where **light and color strictly encode topological progress**.

#### Core Design Tokens (Dark-Mode Default)

| Token | Hex | Role & Rationale |
| :--- | :--- | :--- |
| `surface.canvas` | `#0B0D10` | Deep neutral obsidian canvas background; subtle `#1B1F27` dot grid (`20px` minor) that smoothly fades out below `0.45x` zoom to avoid moiré noise. |
| `surface.node` | `#13161C` | Default card surface; elevated by luminance + `1px` crisp hairline border (`#232834`) rather than muddy drop shadows. |
| `surface.elevated` | `#191D26` | Inspector drawer, `Cmd+K` palette, and floating canvas dock. |
| `text.primary` | `#ECEFF4` | High-legibility off-white (`14.5:1` contrast on canvas) avoiding pure `#FFFFFF` halation in dark rooms. |
| `text.secondary` | `#8E96A4` | Summaries, upstream breadcrumbs, secondary labels. |
| `text.muted` | `#525A68` | Locked node labels and keyboard shortcut hints. |

#### Node State Visual Semantics

| State | Border & Surface Treatment | Edge Output Wire | Psychological / UX Signal |
| :--- | :--- | :--- | :--- |
| **Locked** | `#0F1116` fill · `1px dashed #222733` · text at `60%` opacity · micro lock icon | `1.5px` muted `#202530` | Quietly recedes into the background—shows future horizon without causing overwhelm. |
| **Available** | `#141923` fill · `1px solid #3B82F6` (Cobalt) · subtle top inner highlight | `1.5px` `#2A3242` | Crisp "ready to pull" affordance; immediately scannable across zoomed-out trees. |
| **In Progress** | `#181612` fill · `1.5px solid #F59E0B` (Amber) · radial/bar progress fill | `1.5px` `#2A3242` | Warm focal anchor—your eye instantly finds active commitments when opening a board. |
| **Completed** | `#111A17` fill · `1px solid #10B98166` (Emerald) · solid `#10B981` check badge · slightly softened title | **`2px` solid `#10B981` illuminated path** | Satisfying permanent circuit illumination without visually outshouting active work. |
| **Mastered** | `#181610` fill · `1px solid #EAB30899` (Burnished Gold) · diamond crest badge | **`2px` solid `#EAB308` path** | Quiet prestige marker reserved for true automaticity / gold-standard benchmarks. |

- **Gate Affordances (`AND` vs. `OR`):** Nodes with `unlock_mode = 'ANY'` or `'THRESHOLD'` render a compact `10px` pill badge (`ANY` or `2/3`) directly on their input port collar, and incoming optional branches use a tight `4 3` dash pattern so prerequisite rules are legible without opening the Inspector.
- **Typography:**
  - **Sans (`Geist Sans`):** UI chrome, node titles (`14px`, `500` weight, `-0.01em` tracking, max 2 lines clamped on canvas), Markdown prose (`14px`, `1.6` line-height, `< 68ch` measure).
  - **Mono (`Geist Mono` with `font-variant-numeric: tabular-nums`):** Metric counters (`8 / 12 reps`), completion percentages, unlock leverage badges, and shortcut keycaps—ensuring zero layout jitter when numbers increment.

---

### 3.2 Dual-View Paradigm

```
+-----------------------------------------------------------------------------------+
| [Tree Switcher v]  Calisthenics Mastery   [Canvas (1) | Active Quests (2)]  [64%] |
+----------------------------------------------------+------------------------------+
|                                                    | Calisthenics > Pull     [X]  |
|            [ Calisthenics (Done) ]                 |                              |
|               /        |        \                  | Strict Pull-ups              |
|     (emerald)/         |         \                 | [In Progress v]  [ALL Prereq]|
|             v          v          v                |                              |
|      [Push (Done)] [Pull (InPrg)] [Legs (Avail)]   | Progress: 3 / 8 clean reps   |
|          |             |                           | [=========-------]  [-1][+1] |
|          v             v                           |                              |
|    [Diamond PU]   [Strict Pull-up] <--(Selected)   | Sub-Milestones               |
|    (Available)     (3/8 reps)                      | [x] Dead hang 60s            |
|                        : (locked wire)             | [x] Scapular pulls 3x10      |
|                        v                           | [ ] Chest-to-bar 3x5         |
|                  [Muscle-up Prep]                  |                              |
|                     (Locked)                       | Notes (Markdown) & Resources |
|                                                    | > Keep hollow body tension...|
|  +----------------------------------------------+  |                              |
|  | [Auto-Layout] [Fit] [+ Node] [AI] [Undo/Redo]|  | Recent Logs: +1 rep (2d ago) |
|  +----------------------------------------------+  +------------------------------+
```

#### 1. Skill Tree / Canvas View (`1` Key — Desktop Primary)
- **3-Tier Semantic Zoom (LOD):** Subscribes to a quantized zoom-tier selector (`'macro' | 'standard' | 'detail'`) so zooming never triggers per-frame React re-renders:
  - *Macro (`< 0.45x`):* Renders sleek color-coded compact pills + high-contrast Domain labels (constellation overview for 300+ node maps).
  - *Standard (`0.45x – 1.15x`):* Title, interactive status ring/checkbox, compact progress bar/counter, and gate pill.
  - *Detail (`> 1.15x`):* Reveals next unchecked sub-milestone preview, resource count badge, and hover quick-branch (`+`) handles on cardinal edges.
- **Signature Unlock Micro-Interaction:** Completing a node fires a single orchestrated **380ms SVG `stroke-dashoffset` light pulse** along its outgoing prerequisite wires. Any child node transitioning from `Locked -> Available` responds with a crisp spring scale settle (`0.97 -> 1.015 -> 1.0`) and cobalt border fade-in (automatically simplified to instant opacity transitions when `prefers-reduced-motion: reduce` is active).

#### 2. Active Quests / Action View (`2` Key — Mobile Default `< 768px`)
- Surfaces **only actionable nodes** (`computed_state IN ('in_progress', 'available')`), eliminating locked future noise and completed clutter.
- Organized into three scannable groups:
  1. **Active Focus (`In Progress`):** One-tap `+1` metric steppers and inline sub-milestone checkboxes directly on the card.
  2. **Unlocked & Ready (`Available`):** Sorted by **Downstream Leverage** (e.g., subtle badge: *"Unlocks 3 skills"*), helping users pick high-impact bottlenecks.
  3. **Completed Today:** Collapsible daily win log with one-click Undo and optional quick session note.
- Includes a **"Locate in Tree"** icon button on every row that switches to Canvas View and smoothly pans/centers onto that node.

---

### 3.3 Node Inspector & Keyboard Ergonomics

- **Slide-Over Node Inspector (`380px` non-modal right drawer on desktop; swipeable Vaul bottom sheet on mobile):**
  - Keeps the canvas live and clickable so clicking another node smoothly cross-fades inspector content without modal backdrop fatigue.
  - Sections: **Status & Gate Rule** (`ALL` / `ANY` / `K-of-N` + Force Unlock toggle) -> **Progress Tracker** (Boolean, Numeric Counter with quick steppers, or Sub-Checklist) -> **Markdown Notes** (lightweight CodeMirror 6 / TipTap Markdown with code & task support) -> **Attached Resources** (clean title + domain favicon links) -> **Activity Log** (timestamped metric increments & notes).
- **Keyboard-First Speed (Linear-Grade Shortcuts):**
  - `Cmd/Ctrl + K`: Global Command Palette — fuzzy search any node by title across boards, jump & zoom to node, toggle views, trigger ELK auto-layout, export JSON, or run AI breakdown.
  - `1` / `2`: Switch between **Skill Tree Canvas** and **Active Quests**.
  - `Arrow Keys`: Topological focus navigation—jumps focus to visually nearest upstream/downstream/sibling connected node!
  - `C` (or `Tab` when a node is selected): Spawn a connected child node (`selected -> new node`), run local collision-free placement, and focus inline title input immediately.
  - `Enter`: Rename selected node inline or open Inspector (`I`).
  - `X` or `Cmd/Ctrl + Enter`: Mark focused node `Completed` (triggers unlock cascade directly from keyboard).
  - `L`: Run animated `elkjs` auto-layout; `F`: Fit graph to viewport; `Cmd/Ctrl + Z` / `Shift + Z`: Undo / Redo.

---

## 4. Folder Structure & System Boundaries

A **single Next.js TypeScript repository with strict, lint-enforced module boundaries** gives solo/indie speed (zero monorepo build caching headaches) while guaranteeing clean separation between pure graph algorithms, React Flow UI, and storage/sync adapters.

```text
project-node/
├── drizzle.config.ts
├── next.config.ts
├── biome.json                        # Fast unified linter + formatter + import boundary rules
├── playwright.config.ts
├── vitest.config.ts
├── public/
│   └── manifest.webmanifest          # Installable mobile PWA config
└── src/
    ├── core/                         # PURE DOMAIN LAYER (Zero React, Zero DOM, Zero DB imports!)
    │   ├── dag/
    │   │   ├── types.ts              # Canonical Node, Edge, UnlockMode, ComputedState types
    │   │   ├── cycle-detection.ts    # BFS canCreateEdge() + Kahn's topological sort
    │   │   ├── unlock-engine.ts      # Single-pass state evaluator + diff emitter (newlyUnlocked)
    │   │   ├── graph-queries.ts      # Downstream leverage count, ancestor path, active quests filter
    │   │   └── __tests__/            # Exhaustive unit & property-based DAG fuzz tests
    │   └── portable/
    │       ├── schema.ts             # Versioned *.aptrail.json Zod schemas + migrations
    │       └── sanitizer.ts          # ID remapping (ULIDs) + back-edge cycle pruner for AI/imports
    │
    ├── workers/
    │   └── elk-layout.worker.ts      # Off-main-thread elkjs layered auto-layout computation
    │
    ├── local-db/                     # CLIENT PERSISTENCE & OUTBOX SYNC LAYER
    │   ├── dexie.ts                  # IndexedDB tables: boards, nodes, edges, logs, syncOutbox
    │   ├── repository.ts             # Local CRUD transactions + automatic outbox enqueueing
    │   └── sync-engine.ts            # Debounced batch push/pull with /api/sync + offline retry
    │
    ├── store/                        # CLIENT REACTIVE STATE (Zustand)
    │   ├── board-store.ts            # Active graph state, zundo Undo/Redo, optimistic actions
    │   └── ui-store.ts               # Active view (canvas|quests), selectedNodeId, zoomTier LOD
    │
    ├── features/                     # UI FEATURE MODULES
    │   ├── canvas/
    │   │   ├── SkillTreeCanvas.tsx   # @xyflow/react root, viewport culling, keyboard bindings
    │   │   ├── nodes/                # SkillNodeCard.tsx (3-tier LOD), DomainRootNode.tsx
    │   │   ├── edges/                # PrerequisiteEdge.tsx (animated SVG unlock pulse + gate pills)
    │   │   └── CanvasDock.tsx        # Floating bottom toolbar (Auto-Layout, Fit, +Node, AI)
    │   ├── quests/
    │   │   ├── ActiveQuestsView.tsx  # Mobile-friendly grouped action list + +1 quick steppers
    │   │   └── QuestRow.tsx
    │   ├── inspector/
    │   │   ├── NodeInspector.tsx     # Responsive desktop drawer / mobile Vaul sheet
    │   │   ├── MetricTracker.tsx     # Boolean / Numeric / Checklist progress controls
    │   │   └── MarkdownNotes.tsx     # Lightweight Markdown editor + session logs
    │   ├── command-palette/
    │   │   └── CommandMenu.tsx       # Cmd+K node search, view jump, & graph actions
    │   ├── ai-architect/
    │   │   └── AiTreeDialog.tsx      # Prompt -> Ghost Preview -> Accept/Regenerate flow
    │   └── templates/
    │       └── starter-seeds.ts      # Built-in offline flagship starter skill trees
    │
    ├── server/                       # BACKEND / CLOUD PERSISTENCE LAYER
    │   ├── db/
    │   │   ├── schema.ts             # Drizzle PostgreSQL schema (users, boards, nodes, edges...)
    │   │   ├── index.ts              # Neon serverless client
    │   │   └── migrations/           # Committed SQL migrations
    │   ├── auth/
    │   │   └── auth.ts               # Better Auth + Polar.sh entitlement plugin
    │   └── services/
    │       ├── sync-service.ts       # Transactional delta upsert + server-side cycle guard
    │       └── ai-generator.ts       # @google/genai structured output + Upstash rate limiter
    │
    └── app/                          # NEXT.JS APP ROUTER ENTRYPOINTS
        ├── (marketing)/              # Static/ISR SEO pages: /, /pricing, /templates/[slug]
        ├── app/                      # Client-only workspace shell (/app, /app/[boardId])
        └── api/                      # /api/auth/[...all], /api/sync, /api/ai/generate, /api/webhooks/polar
```

### Unidirectional Architectural Boundary Flow

```mermaid
flowchart TD
    UI["Features UI (Canvas, Quests, Inspector)"] --> Store["Zustand Board Store"]
    Store --> Core["src/core/dag (Pure Unlock & Cycle Engine)"]
    Store --> Worker["Web Worker (elkjs Auto-Layout)"]
    Store --> LocalDB["Dexie.js (IndexedDB + Sync Outbox)"]
    LocalDB <-->|"Debounced Delta Batch (Pro)"| API["Next.js /api/sync"]
    API --> Core
    API --> PG[("Neon PostgreSQL (Drizzle)")]
```

**Enforced Rule:** `src/core/**` cannot import from `react`, `@xyflow/react`, `dexie`, `drizzle-orm`, or `next/*` (enforced via Biome linter rules). Any bug in prerequisite unlocking can be reproduced and fixed in a 5-millisecond pure TypeScript unit test.

---

## 5. Phased Development Roadmap

Each phase ends with a shippable artifact and hard **Exit Criteria** before advancing.

### Phase 1 — Core MVP: The Playable Skill Tree (Weeks 1–3)
**Goal:** Nail the core spatial-to-action loop locally at 60fps.
- **Deliverables:**
  - `src/core/dag` complete with `ALL` (`AND`), `ANY` (`OR`), and `THRESHOLD` (`K-of-N`) evaluators, BFS cycle prevention, and topological propagation + unit test suite.
  - `@xyflow/react` canvas with custom dark-mode `SkillNodeCard`, semantic zoom LOD (`macro` / `standard` / `detail`), animated `PrerequisiteEdge` unlock pulse, and node/edge CRUD.
  - Dexie.js local persistence + 3 built-in starter templates (including *Calisthenics Progression*).
  - **Active Quests View** surfacing unlocked/in-progress nodes with completion toggles.
  - Slide-over Node Inspector with status selector, gate rule toggle, and sub-milestone checklist.
- **Exit Criteria:**
  1. Synthetic 250-node / 350-edge DAG pans, zooms, and drags at `>= 58fps` on mid-tier hardware with zero unnecessary node re-renders.
  2. Attempting to wire any direct or multi-hop cycle is 100% blocked with visual feedback.
  3. Checking off a node in **Active Quests** immediately unlocks downstream nodes in both views and persists across browser restarts offline.

### Phase 2 — Craft, Ergonomics & Daily Usability (Weeks 4–6)
**Goal:** Elevate from cool prototype to daily-driver Obsidian/Linear craft on desktop and mobile.
- **Deliverables:**
  - Off-thread `elkjs` auto-layout (`TB` and `LR`) with smooth `280ms` position interpolation.
  - `zundo` Undo/Redo stack covering node/edge creation, deletion, layout, and batch drags.
  - Numeric/counter metrics (`current / target` + unit), attached resource links, Markdown notes, and `progress_logs` milestone timeline.
  - `Cmd/Ctrl + K` Command Palette + full keyboard DAG navigation (`Arrow` keys, `C` child creation, `X` complete).
  - Mobile PWA manifest, responsive bottom-sheet Inspector, touch-friendly Active Quests steppers, and portable `*.aptrail.json` import/export.
- **Exit Criteria:**
  1. Power user can build, wire, tidy, and complete a 15-node skill tree using **only the keyboard**.
  2. Mobile viewport (`390x844`) defaults cleanly to Active Quests, installs as a standalone PWA, and logs progress offline.
  3. Exporting any board to `.aptrail.json` and re-importing produces an identical topological state.

### Phase 3 — Growth, Cloud Sync & Monetization (Weeks 7–9)
**Goal:** Turn the local tool into a self-sustaining SaaS with viral template loops.
- **Deliverables:**
  - Neon Postgres + Drizzle migrations + Better Auth (Magic Link, Google, GitHub).
  - Seamless **"Claim Local Trees"** flow on first login + background Outbox delta sync (`/api/sync`) across devices.
  - AI Skill Tree Architect (full-tree prompt + right-click *"Break Node into Sub-Quests"*) using `@google/genai` structured outputs + Upstash rate limiting.
  - Public SEO Template Gallery (`/templates`, `/templates/[slug]`), read-only shareable board URLs, and dynamic `next/og` social preview cards.
  - Polar.sh integration (Pro Monthly/Annual + Lifetime Founder Pass), webhook entitlement sync, and non-destructive Pro feature gates.
- **Exit Criteria:**
  1. Offline progress logged on mobile syncs cleanly to an open desktop session within 3 seconds of reconnecting.
  2. Anonymous user with 3 local trees signs up and sees 100% of nodes, notes, and logs synced to Postgres without data loss.
  3. Polar.sh sandbox checkout upgrades `plan_tier`, unlocks unlimited boards + AI credits via webhook in `< 2s`, and handles subscription cancellation gracefully (existing synced boards remain readable/exportable, never locked away).

---

## 6. Deployment & Launch Roadmap

### 6.1 Hosting & Environment Strategy

| Environment | Compute / Frontend | Database | Auth & Payments | Trigger |
| :--- | :--- | :--- | :--- | :--- |
| **Local Dev** | `next dev --turbopack` | Local Docker Postgres (or Neon dev branch) | Better Auth local + Polar Sandbox | Local CLI |
| **PR Preview** | Vercel Preview URL | **Ephemeral Neon DB Branch** (auto-forked per PR) | Preview Auth callback + Polar Sandbox | Pull Request opened/updated |
| **Staging** | `staging.<domain>` | Persistent Neon `staging` branch | Sandbox OAuth + Polar Sandbox | Merge to `develop` / RC tag |
| **Production** | `<domain>` (Vercel Edge/Node) | Neon `main` branch (autoscaling + point-in-time restore) | Production OAuth + Polar Live MoR | Merge to `main` after CI green |

### 6.2 CI/CD Pipeline, Testing Priorities & Safe Migrations

Every PR runs a fast (`< 2.5 min`) GitHub Actions workflow before merge is permitted:
1. **Static Gates:** `biome ci .` (lint, format, and `src/core` import boundary enforcement) + `tsc --noEmit`.
2. **P0 Unit & Property Tests (Vitest):**
   - `100%` branch coverage required on `src/core/dag/*` and `src/core/portable/*`.
   - **Property-Based Fuzzing (`fast-check`):** Generates 500 random DAG topologies (diamond merges, deep chains, mixed `ALL`/`ANY`/`THRESHOLD` gates, random toggle sequences) verifying two invariants: *(a)* `evaluateGraph` never hangs or throws, and *(b)* `computed_state` is strictly deterministic regardless of mutation history order.
3. **Sync & Migration Integration Tests:** Applies pending Drizzle SQL migrations against a clean Postgres container, testing idempotent `/api/sync` replay (sending the same outbox batch twice yields identical DB state) and server-side cycle rejection.
4. **Golden-Path E2E (Playwright):** Automated browser test verifying: *First visit -> Select Calisthenics template -> Complete root node -> Verify downstream domain nodes unlock -> Switch to Active Quests -> Check off sub-milestone -> Reload offline -> State intact.*

#### Zero-Downtime Database Migration Workflow (Crucial for Offline Clients)
Because PWA clients may sync stale outbox queues hours after a deployment, **all schema changes follow Expand-and-Contract**:
- Never rename or drop columns in a single deploy; add nullable/defaulted columns first (`drizzle-kit generate` -> committed SQL reviewed in PR -> `drizzle-kit migrate` executed in CI pre-deploy hook), and keep `/api/sync` backward-compatible with `schemaVersion - 1` payloads.

### 6.3 Observability & Privacy-Respecting Telemetry

- **Error Monitoring (Sentry):** Captures unhandled client boundary errors, Web Worker layout failures, and API 500s. Custom context tags attach `node_count_bucket`, `zoom_tier`, and `sync_outbox_size`—explicitly scrubbing `notes_md` and node titles from payloads to protect user privacy.
- **Product Analytics (PostHog via Next.js `/ingest` reverse proxy):** Tracks core funnel & retention health without third-party cookie bloat:
  - *Activation:* `template_cloned` -> `first_node_completed` -> `custom_node_created` (Target: `> 45%` of visitors trigger an unlock within 60 seconds).
  - *Habit Loop (North Star):* **Weekly Active Quest Completions per User** & `D7 / D30` return rate on mobile vs. desktop.
  - *Monetization:* `paywall_viewed` (by trigger: `4th_board`, `cloud_sync`, `ai_architect`) -> `polar_checkout_completed`.

### 6.4 Pre-Launch Checklist

- [ ] **Interactive "Playable Hero" Landing Page:** Embed a live, sandboxed 10-node mini skill tree directly above the fold on `/` so visitors click 2 nodes and experience the animated edge-lighting unlock cascade *before* clicking "Start Building Free".
- [ ] **6 High-Craft Flagship Templates** seeded for **Programmatic SEO** (`/templates/calisthenics-skill-tree`, `/templates/frontend-engineer-roadmap`, etc.) with `sitemap.xml`, `JSON-LD` structured data, and dynamic `next/og` graph preview cards for Reddit, Hacker News, and X embeds.
- [ ] **"Zero Lock-In" Data Pledge Badge:** Prominent one-click `.aptrail.json` + Markdown export documented on the landing page—a major trust accelerator for Obsidian/Notion power users.
- [ ] **Transactional & Billing Plumbing Verified:** Polar.sh webhook signature verification, customer billing portal deep-link in settings, Upstash Redis rate limits active on `/api/ai/generate`, and automated Neon Point-in-Time Restore (PITR) set to 7 days.
