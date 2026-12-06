(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const Storage = global.AquaGridStorage;
    const Graph = global.AquaGridGraph;
    const UI = global.AquaGridUI;

    const el = {
      statusPill: document.getElementById('analytics-status-pill'),
      statusText: document.getElementById('analytics-status-text'),
      connected: document.getElementById('ana-connected'),
      disconnected: document.getElementById('ana-disconnected'),
      connectedBar: document.getElementById('ana-connected-bar'),
      activePipes: document.getElementById('ana-active-pipes'),
      failedPipes: document.getElementById('ana-failed-pipes'),
      pipesBar: document.getElementById('ana-pipes-bar'),
      redundancyCount: document.getElementById('ana-redundancy-count'),
      redundancyLabel: document.getElementById('ana-redundancy-label'),
      redundancyDetail: document.getElementById('ana-redundancy-detail'),
      totalFlow: document.getElementById('ana-total-flow'),
      zoneBars: document.getElementById('ana-zone-bars'),
      zonesOnline: document.getElementById('ana-zones-online'),
      zoneTable: document.getElementById('ana-zone-table'),
      pipeBreakdown: document.getElementById('ana-pipe-breakdown'),
      pipeTable: document.getElementById('ana-pipe-table'),
    };

    function renderAll() {
      const net = Storage.loadState();
      const analysis = Graph.analyzeNetwork(net);

      UI.updateStatusPill(el.statusPill, el.statusText, analysis);

      const totalNodes = net.nodes.length || 1;
      const connPct = Math.round((analysis.connectedNodes.length / totalNodes) * 100);
      el.connected.textContent = String(analysis.connectedNodes.length);
      el.disconnected.textContent = String(analysis.affectedNodes.length);
      el.connectedBar.style.width = `${connPct}%`;

      const totalEdges = net.edges.length || 1;
      const pipePct = Math.round((analysis.activeEdges.length / totalEdges) * 100);
      el.activePipes.textContent = String(analysis.activeEdges.length);
      el.failedPipes.textContent = String(analysis.failedEdges.length);
      el.pipesBar.style.width = `${pipePct}%`;

      el.redundancyCount.textContent = String(analysis.redundantZones.length);
      el.redundancyLabel.textContent = `of ${analysis.residentialNodes.length} zones have multi-feed redundancy`;
      const singleFeed = analysis.residentialNodes
        .filter((z) => !analysis.redundantZones.includes(z.id))
        .map((z) => z.name);
      el.redundancyDetail.textContent = singleFeed.length
        ? `Single-feed vulnerability: ${singleFeed.join(', ')}.`
        : 'All residential zones have multiple incoming feeds.';

      el.totalFlow.textContent = `Total: ${analysis.deliveredFlow} / ${analysis.totalDemand} ML/d`;

      const onlineZones = analysis.residentialNodes.filter((z) => analysis.bfs.visited.has(z.id)).length;
      el.zonesOnline.textContent = `${onlineZones}/${analysis.residentialNodes.length} Online`;
      el.zonesOnline.className = `font-mono text-mono-sm ${onlineZones === analysis.residentialNodes.length ? 'text-success' : 'text-danger'}`;

      const maxZoneDemand = Math.max(1, ...analysis.residentialNodes.map((z) => Number(z.demand) || 0));
      el.zoneBars.innerHTML = analysis.residentialNodes
        .map((z) => {
          const online = analysis.bfs.visited.has(z.id);
          const demand = Number(z.demand) || 0;
          const delivered = online ? demand : 0;
          const pct = Math.round((delivered / maxZoneDemand) * 100);
          return `
            <div class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-body-sm">
                <span class="font-title text-dark-on-surface">${UI.escapeHtml(z.name)}</span>
                <span class="font-mono text-mono-sm ${online ? 'text-dark-primary' : 'text-danger'} tabular-nums">${delivered} / ${demand} ML/d</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-dark-surface-container-highest overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300 ${online ? 'bg-water' : 'bg-danger'}" style="width: ${online ? pct : 100}%; opacity: ${online ? 1 : 0.35};"></div>
              </div>
            </div>
          `;
        })
        .join('');

      el.zoneTable.innerHTML = analysis.residentialNodes
        .map((z) => {
          const online = analysis.bfs.visited.has(z.id);
          const hops = online ? analysis.bfs.distance[z.id] : '—';
          return `
            <tr>
              <td class="px-4 py-2.5 font-body text-body-sm text-dark-on-surface">${UI.escapeHtml(z.name)}</td>
              <td class="px-4 py-2.5 font-mono text-mono-sm text-dark-primary tabular-nums">${hops}</td>
              <td class="px-4 py-2.5">
                <span class="inline-flex px-2 py-0.5 rounded border font-label text-label-sm ${
                  online ? 'bg-success-container text-on-success-container border-success' : 'bg-danger-container text-on-danger-container border-danger'
                }">${online ? 'Supplied' : 'Isolated'}</span>
              </td>
            </tr>
          `;
        })
        .join('');

      const sb = analysis.statusBreakdown;
      el.pipeBreakdown.textContent = `Active: ${sb.active} • Leaking: ${sb.leaking} • Blocked: ${sb.blocked} • Maint: ${sb.maintenance}`;

      el.pipeTable.innerHTML = net.edges
        .map((e) => {
          const fromName = analysis.nodeMap[e.from]?.name || e.from;
          const toName = analysis.nodeMap[e.to]?.name || e.to;
          return `
            <tr>
              <td class="px-4 py-3 font-mono text-mono-sm text-dark-primary">${UI.escapeHtml(e.id)}</td>
              <td class="px-4 py-3 font-body text-body-sm text-dark-on-surface">${UI.escapeHtml(fromName)} → ${UI.escapeHtml(toName)}</td>
              <td class="px-4 py-3 font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">${e.capacity} ML/d</td>
              <td class="px-4 py-3 font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">${e.distance} km</td>
              <td class="px-4 py-3">${UI.statusBadgeHtml(e.status)}</td>
              <td class="px-4 py-3">
                <select data-ana-edge="${UI.escapeHtml(e.id)}" aria-label="Change status for ${UI.escapeHtml(e.id)}" class="rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface text-body-sm px-2 py-1">
                  <option value="active" ${e.status === 'active' ? 'selected' : ''}>Active</option>
                  <option value="leaking" ${e.status === 'leaking' ? 'selected' : ''}>Leaking</option>
                  <option value="blocked" ${e.status === 'blocked' ? 'selected' : ''}>Blocked</option>
                  <option value="maintenance" ${e.status === 'maintenance' ? 'selected' : ''}>Maintenance</option>
                </select>
              </td>
            </tr>
          `;
        })
        .join('');

      el.pipeTable.querySelectorAll('[data-ana-edge]').forEach((sel) => {
        sel.addEventListener('change', () => {
          Storage.setEdgeStatus(sel.getAttribute('data-ana-edge'), sel.value);
          renderAll();
        });
      });
    }

    document.getElementById('ana-restore').addEventListener('click', () => {
      Storage.restoreAllPipelines();
      renderAll();
      UI.showToast('All pipelines restored.', 'success');
    });

    Storage.subscribe(() => renderAll());
    renderAll();
  });
})(window);
