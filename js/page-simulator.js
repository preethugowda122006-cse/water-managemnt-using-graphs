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
      svgId: 'sim-svg',
      viewportId: 'sim-viewport',
      edgesLayerId: 'sim-edges',
      particlesLayerId: 'sim-particles',
      nodesLayerId: 'sim-nodes',
      zoomReadoutId: 'sim-zoom-readout',
      onSelect: (sel) => {
        selectedEntity = sel;
        renderer.setSelected(sel);
        renderInspector();
      },
    });

    const el = {
      statusPill: document.getElementById('sim-status-pill'),
      statusText: document.getElementById('sim-status-text'),
      edgeButtons: document.getElementById('sim-edge-buttons'),
      edgeFrom: document.getElementById('sim-edge-from'),
      edgeTo: document.getElementById('sim-edge-to'),
      adjPreview: document.getElementById('adj-list-preview'),
      affected: document.getElementById('sim-affected'),
      altRoutes: document.getElementById('sim-alt-routes'),
      dfsOrder: document.getElementById('sim-dfs-order'),
      inspector: document.getElementById('sim-inspector'),
      inspType: document.getElementById('sim-insp-type'),
      inspTitle: document.getElementById('sim-insp-title'),
      inspDesc: document.getElementById('sim-insp-desc'),
      inspActions: document.getElementById('sim-insp-actions'),
      travBanner: document.getElementById('sim-trav-banner'),
      travText: document.getElementById('sim-trav-text'),
      speedSelect: document.getElementById('sim-speed'),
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
        if (!node) return el.inspector.classList.add('hidden');
        const path = Graph.reconstructPath(analysis.bfs, node.id);
        el.inspType.textContent = `${node.type.toUpperCase()} • ${node.id}`;
        el.inspTitle.textContent = node.name;
        el.inspDesc.textContent = path
          ? `Reachable (${path.hops} hops): ${path.nodes.join(' → ')}`
          : 'Disconnected from Central Reservoir.';
        el.inspActions.innerHTML = '';
        el.inspector.classList.remove('hidden');
      } else {
        const edge = net.edges.find((e) => e.id === selectedEntity.id);
        if (!edge) return el.inspector.classList.add('hidden');
        el.inspType.textContent = `PIPELINE • ${edge.id} (${edge.status.toUpperCase()})`;
        el.inspTitle.textContent = `${edge.from} → ${edge.to}`;
        el.inspDesc.textContent = `Capacity: ${edge.capacity} ML/d • Distance: ${edge.distance} km`;
        el.inspActions.innerHTML = ['active', 'leaking', 'blocked', 'maintenance']
          .map((st) => `<button type="button" data-sim-insp="${st}" class="px-2 py-1 rounded text-label-sm font-label border border-dark-outline-variant bg-dark-surface-container hover:bg-dark-surface-bright text-dark-on-surface capitalize">${st}</button>`)
          .join('');
        el.inspActions.querySelectorAll('[data-sim-insp]').forEach((btn) => {
          btn.addEventListener('click', () => {
            Storage.setEdgeStatus(edge.id, btn.getAttribute('data-sim-insp'));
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
      el.travText.textContent = `${travMode.toUpperCase()} Step ${clamped + 1}/${travSteps.length}: ${
        cur.type === 'visit' ? `Visit ${cur.nodeId}` : `Explore ${cur.edgeId} (${cur.from} → ${cur.to})`
      }`;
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
      renderer.render(net, analysis);

      const nodeOpts = net.nodes
        .map((n) => `<option value="${UI.escapeHtml(n.id)}">${UI.escapeHtml(n.id)} — ${UI.escapeHtml(n.name)}</option>`)
        .join('');
      el.edgeFrom.innerHTML = nodeOpts;
      el.edgeTo.innerHTML = nodeOpts;
      if (net.nodes.length > 1) el.edgeTo.selectedIndex = 1;

      el.edgeButtons.innerHTML = net.edges
        .map((e) => {
          const fromName = analysis.nodeMap[e.from]?.name || e.from;
          const toName = analysis.nodeMap[e.to]?.name || e.to;
          return `
            <button type="button" data-toggle-edge="${UI.escapeHtml(e.id)}" class="w-full text-left p-2.5 rounded bg-dark-surface-container-low border border-dark-outline-variant hover:border-water flex items-center justify-between gap-2 transition-colors">
              <div class="min-w-0">
                <span class="font-mono text-mono-sm text-dark-primary">${UI.escapeHtml(e.id)}</span>
                <span class="font-body text-body-sm text-dark-on-surface block truncate">${UI.escapeHtml(fromName)} → ${UI.escapeHtml(toName)}</span>
              </div>
              ${UI.statusBadgeHtml(e.status)}
            </button>
          `;
        })
        .join('');

      el.edgeButtons.querySelectorAll('[data-toggle-edge]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-toggle-edge');
          const edge = net.edges.find((item) => item.id === id);
          const order = ['active', 'leaking', 'blocked', 'maintenance'];
          const next = order[(order.indexOf(edge.status) + 1) % order.length];
          Storage.setEdgeStatus(id, next);
          renderAll();
        });
      });

      el.adjPreview.textContent = Graph.formatAdjacencyList(net);

      if (analysis.affectedNodes.length === 0) {
        el.affected.innerHTML = '<p class="font-body text-body-sm text-success">All locations reachable via operational edges.</p>';
      } else {
        el.affected.innerHTML = analysis.affectedNodes
          .map(
            (n) => `
            <div class="p-2.5 rounded bg-danger-container/35 border border-danger">
              <p class="font-title text-title-sm text-dark-on-surface">${UI.escapeHtml(n.name)}</p>
              <p class="font-mono text-mono-sm text-on-danger-container">${UI.escapeHtml(n.id)} • Isolated</p>
            </div>`
          )
          .join('');
      }

      if (analysis.alternativeRoutes.length === 0) {
        el.altRoutes.innerHTML = '<p class="font-body text-body-sm text-dark-on-surface-variant">No reroutes active. Click a pipeline on the left to simulate a failure.</p>';
      } else {
        el.altRoutes.innerHTML = analysis.alternativeRoutes
          .map(
            (r) => `
            <div class="p-2.5 rounded bg-success-container/25 border border-success">
              <div class="flex items-center justify-between">
                <span class="font-title text-title-sm text-dark-on-surface">${UI.escapeHtml(r.targetName)}</span>
                <span class="font-mono text-mono-sm text-success">${r.hops} hops</span>
              </div>
              <p class="font-mono text-mono-sm text-dark-primary mt-1">${UI.escapeHtml(r.nodeIds.join(' → '))}</p>
            </div>`
          )
          .join('');
      }

      el.dfsOrder.textContent = analysis.dfs.order.join(' → ');
      renderInspector();
    }

    document.getElementById('sim-vis-bfs').addEventListener('click', () => startTraversal('bfs', true));
    document.getElementById('sim-vis-dfs').addEventListener('click', () => startTraversal('dfs', true));
    document.getElementById('sim-trav-stop').addEventListener('click', stopTraversal);
    document.getElementById('sim-configs').addEventListener('click', () => UI.openConfigsModal(() => renderAll()));
    document.getElementById('sim-restore').addEventListener('click', () => {
      stopTraversal();
      Storage.restoreAllPipelines();
      renderAll();
      UI.showToast('All pipelines restored.', 'success');
    });
    document.getElementById('sim-reset').addEventListener('click', () => {
      stopTraversal();
      selectedEntity = null;
      renderer.setSelected(null);
      Storage.resetState();
      renderAll();
      UI.showToast('Simulator reset to default network.', 'info');
    });

    document.getElementById('sim-play').addEventListener('click', () => {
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
    document.getElementById('sim-pause').addEventListener('click', () => {
      renderer.setFlowPlaying(false);
      if (travTimer) {
        clearInterval(travTimer);
        travTimer = null;
      }
    });
    document.getElementById('sim-step').addEventListener('click', () => {
      if (!travMode) startTraversal('bfs', false);
      else if (travIndex + 1 < travSteps.length) {
        if (travTimer) {
          clearInterval(travTimer);
          travTimer = null;
        }
        travIndex += 1;
        applyTraversalStep(travIndex);
      }
    });

    document.getElementById('sim-zoom-in').addEventListener('click', () => renderer.setZoom(renderer.getZoom() + 0.15));
    document.getElementById('sim-zoom-out').addEventListener('click', () => renderer.setZoom(renderer.getZoom() - 0.15));
    document.getElementById('sim-insp-close').addEventListener('click', () => {
      selectedEntity = null;
      renderer.setSelected(null);
      renderInspector();
    });

    document.getElementById('sim-add-node-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const nameEl = document.getElementById('sim-node-name');
      const typeEl = document.getElementById('sim-node-type');
      const res = Storage.addNode(nameEl.value, typeEl.value);
      if (res.error) UI.showToast(res.error, 'danger');
      else {
        nameEl.value = '';
        renderAll();
        UI.showToast(`Added ${res.nodeId}.`, 'success');
      }
    });

    document.getElementById('sim-add-edge-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const res = Storage.addEdge(el.edgeFrom.value, el.edgeTo.value);
      if (res.error) UI.showToast(res.error, 'danger');
      else {
        renderAll();
        UI.showToast(`Added pipeline ${res.edgeId}.`, 'success');
      }
    });

    Storage.subscribe(() => renderAll());
    renderAll();
  });
})(window);
