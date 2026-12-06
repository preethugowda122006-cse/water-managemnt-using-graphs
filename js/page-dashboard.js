(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const Storage = global.AquaGridStorage;
    const Graph = global.AquaGridGraph;
    const UI = global.AquaGridUI;

    let selectedEntity = null;
    let travTimer = null;
    let travMode = null;
    let travSteps = [];
    let travIndex = 0;

    const renderer = global.AquaGridSvgRenderer.createGraphRenderer({
      svgId: 'network-svg',
      viewportId: 'graph-viewport',
      edgesLayerId: 'edges-layer',
      particlesLayerId: 'particles-layer',
      nodesLayerId: 'nodes-layer',
      zoomReadoutId: 'zoom-readout',
      onSelect: (sel) => {
        selectedEntity = sel;
        renderer.setSelected(sel);
        renderInspector();
      },
    });

    const el = {
      statusPill: document.getElementById('global-status-pill'),
      statusText: document.getElementById('global-status-text'),
      statNodes: document.getElementById('stat-nodes'),
      statEdges: document.getElementById('stat-edges'),
      statActivePipes: document.getElementById('stat-active-pipes'),
      statFailedPipes: document.getElementById('stat-failed-pipes'),
      statConnected: document.getElementById('stat-connected'),
      statAffected: document.getElementById('stat-affected'),
      statAltRoutes: document.getElementById('stat-alt-routes'),
      bfsSummary: document.getElementById('bfs-summary-badge'),
      simEdgeSelect: document.getElementById('sim-edge-select'),
      btnQuickRestore: document.getElementById('btn-quick-restore'),
      edgeStatusList: document.getElementById('edge-status-list'),
      affectedBanner: document.getElementById('affected-status-banner'),
      affectedList: document.getElementById('affected-list'),
      dfsOrderText: document.getElementById('dfs-order-text'),
      altRoutesList: document.getElementById('alt-routes-list'),
      newEdgeFrom: document.getElementById('new-edge-from'),
      newEdgeTo: document.getElementById('new-edge-to'),
      delNodeSelect: document.getElementById('del-node-select'),
      delEdgeSelect: document.getElementById('del-edge-select'),
      inspector: document.getElementById('selection-inspector'),
      inspType: document.getElementById('insp-type'),
      inspTitle: document.getElementById('insp-title'),
      inspDesc: document.getElementById('insp-desc'),
      inspActions: document.getElementById('insp-actions'),
      travBanner: document.getElementById('traversal-banner'),
      travBannerText: document.getElementById('traversal-banner-text'),
      travBannerStep: document.getElementById('traversal-banner-step'),
      btnVisClear: document.getElementById('btn-vis-clear'),
      speedSelect: document.getElementById('sim-speed-select'),
    };

    function renderInspector() {
      if (!selectedEntity) {
        el.inspector.classList.add('hidden');
        return;
      }
      const net = Storage.loadState();
      const analysis = Graph.analyzeNetwork(net);

      if (selectedEntity.kind === 'node') {
        const node = analysis.nodeMap[selectedEntity.id];
        if (!node) {
          el.inspector.classList.add('hidden');
          return;
        }
        const reachable = analysis.bfs.visited.has(node.id);
        const hop = analysis.bfs.distance[node.id];
        const path = Graph.reconstructPath(analysis.bfs, node.id);
        el.inspType.textContent = `${node.type.toUpperCase()} • ${node.id}`;
        el.inspTitle.textContent = node.name;
        el.inspDesc.textContent = reachable
          ? `${node.description || ''} Reachable in ${hop} hop(s): ${path.nodes.join(' → ')}.`
          : `${node.description || ''} Currently DISCONNECTED from Central Reservoir.`;
        el.inspActions.innerHTML = '';
        el.inspector.classList.remove('hidden');
      } else if (selectedEntity.kind === 'edge') {
        const edge = net.edges.find((e) => e.id === selectedEntity.id);
        if (!edge) {
          el.inspector.classList.add('hidden');
          return;
        }
        const fromName = analysis.nodeMap[edge.from]?.name || edge.from;
        const toName = analysis.nodeMap[edge.to]?.name || edge.to;
        el.inspType.textContent = `PIPELINE • ${edge.id} (${edge.status.toUpperCase()})`;
        el.inspTitle.textContent = `${fromName} → ${toName}`;
        el.inspDesc.textContent = `Capacity: ${edge.capacity} ML/d • Length: ${edge.distance} km`;
        el.inspActions.innerHTML = ['active', 'leaking', 'blocked', 'maintenance']
          .map((st) => `<button type="button" data-insp-st="${st}" class="px-2 py-1 rounded text-label-sm font-label border border-dark-outline-variant bg-dark-surface-container hover:bg-dark-surface-bright text-dark-on-surface capitalize">${st}</button>`)
          .join('');
        el.inspActions.querySelectorAll('[data-insp-st]').forEach((btn) => {
          btn.addEventListener('click', () => {
            Storage.setEdgeStatus(edge.id, btn.getAttribute('data-insp-st'));
            renderAll();
          });
        });
        el.inspector.classList.remove('hidden');
      }
    }

    function stopTraversal() {
      if (travTimer) {
        clearInterval(travTimer);
        travTimer = null;
      }
      travMode = null;
      travSteps = [];
      travIndex = 0;
      el.travBanner.classList.add('hidden');
      el.btnVisClear.classList.add('hidden');
      renderer.setTraversalState(null);
    }

    function applyTraversalStep(idx) {
      if (!travSteps.length) return;
      const clamped = Math.min(idx, travSteps.length - 1);
      const visited = new Set();
      let activeNode = null;
      let activeEdge = null;
      for (let i = 0; i <= clamped; i += 1) {
        const s = travSteps[i];
        if (s.type === 'visit') {
          visited.add(s.nodeId);
          activeNode = s.nodeId;
          activeEdge = s.edgeId || null;
        } else if (s.type === 'discover') {
          activeEdge = s.edgeId || null;
        }
      }
      const cur = travSteps[clamped];
      el.travBanner.classList.remove('hidden');
      el.btnVisClear.classList.remove('hidden');
      el.travBannerText.textContent =
        cur.type === 'visit'
          ? `${travMode.toUpperCase()}: Visiting ${cur.nodeId}`
          : `${travMode.toUpperCase()}: Traversing ${cur.edgeId} (${cur.from} → ${cur.to})`;
      el.travBannerStep.textContent = `Step ${clamped + 1} / ${travSteps.length}`;
      renderer.setTraversalState({ visited, activeNode, activeEdge });
    }

    function startTraversal(mode, autoplay = true) {
      stopTraversal();
      const net = Storage.loadState();
      const res = mode === 'dfs' ? Graph.runDFS(net, net.rootId) : Graph.runBFS(net, net.rootId);
      travMode = mode;
      travSteps = res.steps;
      travIndex = 0;
      if (!travSteps.length) return;
      applyTraversalStep(0);
      if (autoplay) {
        const speed = Number(el.speedSelect.value) || 1;
        travTimer = setInterval(() => {
          if (travIndex + 1 < travSteps.length) {
            travIndex += 1;
            applyTraversalStep(travIndex);
          } else {
            clearInterval(travTimer);
            travTimer = null;
          }
        }, Math.round(650 / speed));
      }
    }

    function renderAll() {
      const net = Storage.loadState();
      const analysis = Graph.analyzeNetwork(net);

      UI.updateStatusPill(el.statusPill, el.statusText, analysis);

      // 7 KPIs
      el.statNodes.textContent = String(net.nodes.length);
      el.statEdges.textContent = String(net.edges.length);
      el.statActivePipes.textContent = String(analysis.activeEdges.length);
      el.statFailedPipes.textContent = String(analysis.failedEdges.length);
      el.statFailedPipes.className = `font-headline text-headline-lg tabular-nums ${analysis.failedEdges.length > 0 ? 'text-warning' : 'text-dark-on-surface'}`;
      el.statConnected.textContent = String(analysis.connectedNodes.length);
      el.statAffected.textContent = String(analysis.affectedNodes.length);
      el.statAffected.className = `font-headline text-headline-lg tabular-nums ${analysis.affectedNodes.length > 0 ? 'text-danger' : 'text-dark-on-surface'}`;
      el.statAltRoutes.textContent = String(analysis.alternativeRoutes.length);

      el.bfsSummary.textContent = `BFS Root: ${net.rootId} (${analysis.connectedNodes.length}/${net.nodes.length} Reachable)`;

      // Graph SVG
      renderer.render(net, analysis);

      // Selects
      const prevEdgeVal = el.simEdgeSelect.value;
      const edgeOpts = net.edges
        .map((e) => `<option value="${UI.escapeHtml(e.id)}">${UI.escapeHtml(e.id)}: ${UI.escapeHtml(e.from)} → ${UI.escapeHtml(e.to)} (${e.status})</option>`)
        .join('');
      el.simEdgeSelect.innerHTML = edgeOpts;
      if (prevEdgeVal && net.edges.some((e) => e.id === prevEdgeVal)) {
        el.simEdgeSelect.value = prevEdgeVal;
      }

      const nodeOpts = net.nodes
        .map((n) => `<option value="${UI.escapeHtml(n.id)}">${UI.escapeHtml(n.name)} (${UI.escapeHtml(n.id)})</option>`)
        .join('');
      el.newEdgeFrom.innerHTML = nodeOpts;
      el.newEdgeTo.innerHTML = nodeOpts;
      if (net.nodes.length > 1) el.newEdgeTo.selectedIndex = 1;

      el.delNodeSelect.innerHTML = net.nodes
        .filter((n) => n.id !== net.rootId)
        .map((n) => `<option value="${UI.escapeHtml(n.id)}">${UI.escapeHtml(n.name)} (${UI.escapeHtml(n.id)})</option>`)
        .join('');
      el.delEdgeSelect.innerHTML = edgeOpts;

      // Quick restore visibility
      el.btnQuickRestore.classList.toggle('hidden', analysis.failedEdges.length === 0);

      // Pipeline Inventory list
      el.edgeStatusList.innerHTML = net.edges
        .map((e) => {
          const fromName = analysis.nodeMap[e.from]?.name || e.from;
          const toName = analysis.nodeMap[e.to]?.name || e.to;
          return `
            <div class="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-dark-surface-container-low border border-dark-outline-variant">
              <div class="min-w-0">
                <span class="font-mono text-mono-sm text-dark-primary">${UI.escapeHtml(e.id)}</span>
                <span class="font-body text-body-sm text-dark-on-surface block truncate">${UI.escapeHtml(fromName)} → ${UI.escapeHtml(toName)}</span>
              </div>
              <button type="button" data-cycle-edge="${UI.escapeHtml(e.id)}" title="Click to cycle status" class="shrink-0">
                ${UI.statusBadgeHtml(e.status)}
              </button>
            </div>
          `;
        })
        .join('');

      el.edgeStatusList.querySelectorAll('[data-cycle-edge]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-cycle-edge');
          const edge = net.edges.find((item) => item.id === id);
          const order = ['active', 'leaking', 'blocked', 'maintenance'];
          const next = order[(order.indexOf(edge.status) + 1) % order.length];
          Storage.setEdgeStatus(id, next);
          renderAll();
        });
      });

      // Tab 2: Affected Area Detection
      if (analysis.affectedNodes.length === 0) {
        el.affectedBanner.className = 'p-2.5 rounded border font-label text-label-sm bg-success-container text-on-success-container border-success';
        el.affectedBanner.textContent = `All ${net.nodes.length} locations reachable from ${net.rootId}.`;
        el.affectedList.innerHTML = '<p class="font-body text-body-sm text-dark-on-surface-variant">No disconnected zones detected by BFS.</p>';
      } else {
        el.affectedBanner.className = 'p-2.5 rounded border font-label text-label-sm bg-danger-container text-on-danger-container border-danger';
        el.affectedBanner.textContent = `${analysis.affectedNodes.length} location(s) isolated from water supply!`;
        el.affectedList.innerHTML = analysis.affectedNodes
          .map(
            (n) => `
            <div class="p-2.5 rounded bg-danger-container/40 border border-danger flex items-center justify-between">
              <div>
                <p class="font-title text-title-sm text-dark-on-surface">${UI.escapeHtml(n.name)}</p>
                <p class="font-mono text-mono-sm text-on-danger-container">${UI.escapeHtml(n.id)} • ${UI.escapeHtml(n.type)}</p>
              </div>
              <span class="font-label text-label-sm text-danger">ISOLATED</span>
            </div>`
          )
          .join('');
      }
      el.dfsOrderText.textContent = analysis.dfs.order.join(' → ');

      // Tab 3: Alternative Routes
      if (analysis.alternativeRoutes.length === 0) {
        el.altRoutesList.innerHTML =
          analysis.failedEdges.length > 0
            ? '<p class="font-body text-body-sm text-dark-on-surface-variant">No alternative paths needed or available for remaining nodes.</p>'
            : '<p class="font-body text-body-sm text-dark-on-surface-variant">Network is operating on primary routes. Inject a failure (e.g. Tank A Feed Failure) to observe BFS rerouting.</p>';
      } else {
        el.altRoutesList.innerHTML = analysis.alternativeRoutes
          .map(
            (r) => `
            <div class="p-3 rounded bg-success-container/25 border border-success flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <span class="font-title text-title-sm text-dark-on-surface">${UI.escapeHtml(r.targetName)}</span>
                <span class="font-mono text-mono-sm text-success">${r.hops} hops</span>
              </div>
              <p class="font-mono text-mono-sm text-dark-primary break-words">${UI.escapeHtml(r.nodeIds.join(' → '))}</p>
              <p class="font-body text-body-sm text-dark-on-surface-variant">Pipes: ${UI.escapeHtml(r.edgeIds.join(', '))}</p>
            </div>`
          )
          .join('');
      }

      renderInspector();
    }

    // Tab switching
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-selected', String(active));
          b.className = active
            ? 'tab-btn px-2 py-3 font-label text-label-sm text-dark-primary border-b-2 border-water bg-dark-surface-container'
            : 'tab-btn px-2 py-3 font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface';
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
          panel.classList.toggle('hidden', panel.id !== `tab-${target}`);
        });
      });
    });

    // Edge status trigger buttons
    document.querySelectorAll('.status-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const edgeId = el.simEdgeSelect.value;
        const status = btn.getAttribute('data-set-status');
        if (edgeId) {
          Storage.setEdgeStatus(edgeId, status);
          renderAll();
        }
      });
    });

    // Demo & header buttons
    document.getElementById('btn-demo-alt').addEventListener('click', () => {
      stopTraversal();
      Storage.applyDemoTankAFailure();
      renderAll();
      UI.showToast('Demo active: Tank A primary feed blocked — BFS rerouted via Tank B.', 'warning');
    });

    document.getElementById('btn-demo-disconnect').addEventListener('click', () => {
      stopTraversal();
      Storage.applyDemoAreaDIsolation();
      renderAll();
      UI.showToast('Demo active: Residential Area D spur blocked — Area D isolated.', 'danger');
    });

    document.getElementById('btn-open-configs').addEventListener('click', () => {
      UI.openConfigsModal(() => renderAll());
    });

    function handleReset() {
      stopTraversal();
      selectedEntity = null;
      renderer.setSelected(null);
      Storage.resetState();
      renderAll();
      UI.showToast('Network reset to default topology.', 'info');
    }

    function handleRestore() {
      stopTraversal();
      Storage.restoreAllPipelines();
      renderAll();
      UI.showToast('All pipelines restored to Active.', 'success');
    }

    document.getElementById('btn-reset-all').addEventListener('click', handleReset);
    document.getElementById('btn-reset-graph').addEventListener('click', handleReset);
    el.btnQuickRestore.addEventListener('click', handleRestore);
    document.getElementById('btn-restore-pipes').addEventListener('click', handleRestore);

    // Graph toolbar controls
    document.getElementById('btn-zoom-in').addEventListener('click', () => renderer.setZoom(renderer.getZoom() + 0.15));
    document.getElementById('btn-zoom-out').addEventListener('click', () => renderer.setZoom(renderer.getZoom() - 0.15));
    document.getElementById('btn-sim-play').addEventListener('click', () => {
      renderer.setFlowPlaying(true);
      if (travMode && travSteps.length) {
        if (travTimer) clearInterval(travTimer);
        const speed = Number(el.speedSelect.value) || 1;
        travTimer = setInterval(() => {
          if (travIndex + 1 < travSteps.length) {
            travIndex += 1;
            applyTraversalStep(travIndex);
          } else {
            clearInterval(travTimer);
            travTimer = null;
          }
        }, Math.round(650 / speed));
      }
    });
    document.getElementById('btn-sim-pause').addEventListener('click', () => {
      renderer.setFlowPlaying(false);
      if (travTimer) {
        clearInterval(travTimer);
        travTimer = null;
      }
    });
    document.getElementById('btn-sim-step').addEventListener('click', () => {
      if (!travMode) {
        startTraversal('bfs', false);
      } else {
        if (travTimer) {
          clearInterval(travTimer);
          travTimer = null;
        }
        if (travIndex + 1 < travSteps.length) {
          travIndex += 1;
          applyTraversalStep(travIndex);
        }
      }
    });
    document.getElementById('btn-vis-bfs').addEventListener('click', () => startTraversal('bfs', true));
    document.getElementById('btn-vis-dfs').addEventListener('click', () => startTraversal('dfs', true));
    el.btnVisClear.addEventListener('click', stopTraversal);
    document.getElementById('insp-close').addEventListener('click', () => {
      selectedEntity = null;
      renderer.setSelected(null);
      renderInspector();
    });

    // Dynamic topology forms
    document.getElementById('form-add-node').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const nameInput = document.getElementById('new-node-name');
      const typeSelect = document.getElementById('new-node-type');
      const res = Storage.addNode(nameInput.value, typeSelect.value);
      if (res.error) {
        UI.showToast(res.error, 'danger');
      } else {
        nameInput.value = '';
        renderAll();
        UI.showToast(`Added location ${res.nodeId}.`, 'success');
      }
    });

    document.getElementById('form-add-edge').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const cap = document.getElementById('new-edge-capacity').value;
      const dist = document.getElementById('new-edge-distance').value;
      const res = Storage.addEdge(el.newEdgeFrom.value, el.newEdgeTo.value, cap, dist);
      if (res.error) {
        UI.showToast(res.error, 'danger');
      } else {
        renderAll();
        UI.showToast(`Connected pipeline ${res.edgeId}.`, 'success');
      }
    });

    document.getElementById('btn-del-node').addEventListener('click', () => {
      if (!el.delNodeSelect.value) return;
      const res = Storage.removeNode(el.delNodeSelect.value);
      if (res.error) UI.showToast(res.error, 'danger');
      else {
        selectedEntity = null;
        renderAll();
        UI.showToast('Location removed.', 'info');
      }
    });

    document.getElementById('btn-del-edge').addEventListener('click', () => {
      if (!el.delEdgeSelect.value) return;
      Storage.removeEdge(el.delEdgeSelect.value);
      selectedEntity = null;
      renderAll();
      UI.showToast('Pipeline removed.', 'info');
    });

    Storage.subscribe(() => renderAll());
    renderAll();
  });
})(window);
