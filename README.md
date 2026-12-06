# AquaGrid — Smart Water Distribution Network Simulator

**Live Deployed Site:** https://preethugowda122006-cse.github.io/water-managemnt-using-graphs/

AquaGrid is an interactive, graph-based municipal water distribution network simulator built with a directed adjacency-list graph engine (`G = (V, E)`), real-time Breadth-First Search (BFS) reachability and shortest-path recovery, Depth-First Search (DFS) branch auditing, live hydraulic analytics, and Google Maps spatial synchronization.

---

## Key Features

- **Main Dashboard (`index.html`)**
  - 7 live KPI telemetry cards (Locations, Pipelines, Active Pipes, Failed Pipes, Connected, Affected, Alt Routes).
  - Interactive SVG distribution graph with draggable nodes, zoom/pan controls, animated flow indicators, and a floating entity inspector.
  - Step-by-step visual **BFS** and **DFS** traversal playback with Play, Pause, Step, and speed (`0.5x`, `1x`, `2x`) controls.
  - Built-in failure scenarios (**Demo: Tank A Feed Failure** for automatic BFS rerouting and **Demo: Area D Isolation** for single-feed disconnection detection).
  - Save / Load named network snapshots persisted in `localStorage`.
  - Dynamic topology management to add or remove locations and pipelines on the fly.

- **Network Simulator & Route Lab (`simulator.html`)**
  - 3-column workbench with one-click pipeline state cycling (`Active`, `Leaking`, `Blocked`, `Maintenance`), live operational adjacency-list readout, affected-zone detection, alternative BFS routes, and DFS traversal order.

- **Geographical Network Map (`map.html`)**
  - Synchronized Google Maps spatial telemetry (Map/Satellite toggle, draggable markers, editable coordinates, animated flow arrows, and pipeline fault controls).
  - Works with `server.py` (`/api/maps-config` via `GOOGLE_MAPS_API_KEY`) or via an optional session-only API key on static hosting such as GitHub Pages.

- **Analytics Dashboard (`analytics.html`)**
  - Connected vs. disconnected location ratios, active vs. failed pipeline breakdown, multi-feed zone redundancy analysis, zone flow allocation (`172 ML/d` total demand), and an interactive pipeline fault matrix.

- **About Project (`about.html`)**
  - Overview of the $O(V + E)$ adjacency-list representation, BFS shortest-path recovery, DFS branch traversal, node classifications, and live operational adjacency list.

---

## Graph Architecture & Default Topology

- **Nodes (`V = 8`):**
  - `RES` — Central Reservoir *(BFS Root)*
  - `TP1` — Treatment Plant
  - `TNK_A` — Overhead Tank A
  - `TNK_B` — Overhead Tank B
  - `AREA_A` — Residential Area A (`48 ML/d`)
  - `AREA_B` — Residential Area B (`44 ML/d`)
  - `AREA_C` — Residential Area C (`42 ML/d`)
  - `AREA_D` — Residential Area D (`38 ML/d`)
- **Directed Pipelines (`E = 11`):** `P01`–`P11` modeling primary feeds, cross-ties (`TNK_B -> TNK_A`, `AREA_C -> AREA_A`), and terminal spurs (`TNK_B -> AREA_D`).
- **Algorithms (`js/graph.js`):**
  - `buildAdjacencyList(network, activeOnly)` — builds directed adjacency lists in $O(V + E)$ space.
  - `runBFS(network, startId)` — computes reachability, hop counts, and minimum-hop alternative routes over `active` edges in $O(V + E)$ time.
  - `runDFS(network, startId)` — computes downstream branch traversal order in $O(V + E)$ time.

---

## Project Structure

```text
.
├── index.html               # Main Dashboard
├── simulator.html           # Interactive Network Simulator & Route Lab
├── map.html                 # Geographical Network Map
├── analytics.html           # Network Analytics & Resilience Summary
├── about.html               # Graph Architecture & Algorithms Docs
├── server.py                # Local Python HTTP server + /api/maps-config
├── .env.example             # Environment variable template (GOOGLE_MAPS_API_KEY)
├── .gitignore               # Git ignore rules
├── .nojekyll                # Disables Jekyll processing on GitHub Pages
├── css/
│   └── styles.css           # Custom theme, grid background, flow & beacon animations
└── js/
    ├── tailwind-config.js   # Tailwind dark-mode color & typography tokens
    ├── network-data.js      # Default 8-node, 11-edge municipal water network
    ├── graph.js             # Adjacency list, BFS, DFS, and network resilience analyzer
    ├── storage.js           # localStorage state persistence & snapshot management
    ├── svg-renderer.js      # Interactive SVG graph renderer (drag, zoom/pan, flow, traversal)
    ├── ui-common.js         # Shared status pills, badges, toasts, and snapshot modal
    ├── page-dashboard.js    # Controller for index.html
    ├── page-simulator.js    # Controller for simulator.html
    ├── page-map.js          # Controller for map.html
    ├── page-analytics.js    # Controller for analytics.html
    └── page-about.js        # Controller for about.html
```

---

## Running Locally

1. **Optional Google Maps API Setup** (for `map.html`):
   ```bash
   cp .env.example .env
   # Edit .env and set GOOGLE_MAPS_API_KEY=your_api_key
   ```
2. **Start the local server:**
   ```bash
   python server.py
   ```
3. Open **http://127.0.0.1:8090/** in your browser.

---

## Deployment

This project is deployed as a static site on **GitHub Pages** from the `main` branch (`/`):

* **Live URL:** https://preethugowda122006-cse.github.io/water-managemnt-using-graphs/
* **Repository:** https://github.com/preethugowda122006-cse/water-managemnt-using-graphs
