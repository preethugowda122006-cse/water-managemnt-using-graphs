(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function updateStatusPill(pillEl, textEl, analysis, defaultNominalText) {
    if (!pillEl || !textEl) return;
    const base = 'inline-flex items-center gap-2 px-3 py-1 rounded-full font-label text-label-sm ';
    const dot = pillEl.querySelector('span:first-child');

    if (analysis.affectedNodes.length > 0) {
      pillEl.className = base + 'bg-danger-container text-on-danger-container';
      if (dot) dot.className = 'w-2 h-2 rounded-full bg-danger aq-beacon';
      textEl.textContent = `Supply Disrupted (${analysis.affectedNodes.length} Affected)`;
    } else if (analysis.failedEdges.length > 0) {
      pillEl.className = base + 'bg-warning-container text-on-warning-container';
      if (dot) dot.className = 'w-2 h-2 rounded-full bg-warning aq-beacon';
      textEl.textContent = `Rerouted (${analysis.failedEdges.length} Fault${analysis.failedEdges.length > 1 ? 's' : ''})`;
    } else {
      pillEl.className = base + 'bg-success-container text-on-success-container';
      if (dot) dot.className = 'w-2 h-2 rounded-full bg-success';
      textEl.textContent = defaultNominalText || 'Network Nominal';
    }
  }

  function statusBadgeHtml(status) {
    const map = {
      active: { label: 'Active', cls: 'bg-success-container text-on-success-container border-success' },
      leaking: { label: 'Leaking', cls: 'bg-warning-container text-on-warning-container border-warning' },
      blocked: { label: 'Blocked', cls: 'bg-danger-container text-on-danger-container border-danger' },
      maintenance: { label: 'Maintenance', cls: 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline' },
    };
    const item = map[status] || map.active;
    return `<span class="inline-flex items-center px-2 py-0.5 rounded border font-label text-label-sm ${item.cls}">${item.label}</span>`;
  }

  function showToast(message, tone = 'info') {
    let container = document.getElementById('aq-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'aq-toast-container';
      container.className = 'fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none';
      document.body.appendChild(container);
    }

    const toneCls = {
      info: 'bg-dark-surface-container-high border-water text-dark-on-surface',
      success: 'bg-success-container border-success text-on-success-container',
      warning: 'bg-warning-container border-warning text-on-warning-container',
      danger: 'bg-danger-container border-danger text-on-danger-container',
    }[tone] || 'bg-dark-surface-container-high border-dark-outline-variant text-dark-on-surface';

    const el = document.createElement('div');
    el.className = `pointer-events-auto px-4 py-2.5 rounded-md border shadow-xl font-body text-body-sm ${toneCls}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 200ms ease';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  function openConfigsModal(onApplied) {
    let backdrop = document.getElementById('aq-configs-modal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'aq-configs-modal';
      backdrop.className = 'fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4';
      backdrop.innerHTML = `
        <div class="w-full max-w-lg bg-dark-surface-container border border-dark-outline-variant rounded-lg shadow-2xl overflow-hidden flex flex-col">
          <div class="px-5 py-3.5 border-b border-dark-outline-variant bg-dark-surface-container-low flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-water">save</span>
              <h2 class="font-title text-title-md text-dark-on-surface">Save &amp; Load Network Configurations</h2>
            </div>
            <button id="aq-cfg-close" type="button" class="text-dark-on-surface-variant hover:text-dark-on-surface">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <div class="p-5 flex flex-col gap-4">
            <form id="aq-cfg-save-form" class="flex gap-2">
              <input id="aq-cfg-name" type="text" required placeholder="Configuration name (e.g. Peak Demand Test)" class="flex-1 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface text-body-sm px-3 py-2">
              <button type="submit" class="px-4 py-2 rounded bg-water text-on-water font-label text-label-sm hover:bg-dark-primary">Save Current</button>
            </form>
            <div>
              <h3 class="font-label text-label-sm text-dark-on-surface-variant uppercase mb-2">Saved Snapshots</h3>
              <div id="aq-cfg-list" class="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1"></div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
      backdrop.querySelector('#aq-cfg-close').addEventListener('click', () => {
        backdrop.classList.add('hidden');
      });
      backdrop.querySelector('#aq-cfg-save-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const input = backdrop.querySelector('#aq-cfg-name');
        global.AquaGridStorage.saveSnapshot(input.value);
        input.value = '';
        renderList();
        showToast('Configuration snapshot saved.', 'success');
      });
    }

    function renderList() {
      const listEl = backdrop.querySelector('#aq-cfg-list');
      const snaps = global.AquaGridStorage.listSnapshots();
      if (!snaps.length) {
        listEl.innerHTML = '<p class="font-body text-body-sm text-dark-on-surface-variant">No saved configurations yet.</p>';
        return;
      }
      listEl.innerHTML = snaps
        .map((s) => {
          const dt = new Date(s.savedAt).toLocaleString();
          return `
            <div class="p-3 rounded bg-dark-surface-container-low border border-dark-outline-variant flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="font-title text-title-sm text-dark-on-surface truncate">${escapeHtml(s.name)}</p>
                <p class="font-mono text-mono-sm text-dark-on-surface-variant">${s.network.nodes.length} nodes • ${s.network.edges.length} pipes • ${escapeHtml(dt)}</p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-load-cfg="${escapeHtml(s.id)}" class="px-2.5 py-1 rounded bg-water text-on-water font-label text-label-sm hover:bg-dark-primary">Load</button>
                <button type="button" data-del-cfg="${escapeHtml(s.id)}" class="px-2.5 py-1 rounded bg-danger-container text-on-danger-container border border-danger font-label text-label-sm">Delete</button>
              </div>
            </div>
          `;
        })
        .join('');

      listEl.querySelectorAll('[data-load-cfg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const net = global.AquaGridStorage.loadSnapshot(btn.getAttribute('data-load-cfg'));
          if (net) {
            backdrop.classList.add('hidden');
            if (typeof onApplied === 'function') onApplied(net);
            showToast('Configuration loaded.', 'success');
          }
        });
      });

      listEl.querySelectorAll('[data-del-cfg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          global.AquaGridStorage.deleteSnapshot(btn.getAttribute('data-del-cfg'));
          renderList();
        });
      });
    }

    renderList();
    backdrop.classList.remove('hidden');
  }

  global.AquaGridUI = {
    escapeHtml,
    updateStatusPill,
    statusBadgeHtml,
    showToast,
    openConfigsModal,
  };
})(window);
