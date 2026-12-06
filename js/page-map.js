(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const Storage = global.AquaGridStorage;
    const Graph = global.AquaGridGraph;
    const UI = global.AquaGridUI;

    let googleMap = null;
    let mapMarkers = {};
    let mapPolylines = [];
    let flowTickTimer = null;
    let flowEnabled = true;
    let flowOffset = 0;

    const el = {
      statusPill: document.getElementById('map-status-pill'),
      statusText: document.getElementById('map-status-text'),
      apiBadge: document.getElementById('map-api-badge'),
      setupPanel: document.getElementById('gmap-setup-panel'),
      setupTitle: document.getElementById('gmap-setup-title'),
      setupReason: document.getElementById('gmap-setup-reason'),
      sessionForm: document.getElementById('gmap-session-key-form'),
      sessionInput: document.getElementById('gmap-session-key-input'),
      canvas: document.getElementById('gmap-canvas'),
      syncBadge: document.getElementById('map-sync-badge'),
      edgeSelect: document.getElementById('map-edge-select'),
      edgeList: document.getElementById('map-edge-list'),
      altRoutes: document.getElementById('map-alt-routes'),
      affectedZones: document.getElementById('map-affected-zones'),
      locationsList: document.getElementById('map-locations-list'),
      btnRoadmap: document.getElementById('btn-view-roadmap'),
      btnSatellite: document.getElementById('btn-view-satellite'),
      btnFlowToggle: document.getElementById('btn-map-flow-toggle'),
    };

    function clearMapOverlays() {
      Object.values(mapMarkers).forEach((m) => m.setMap(null));
      mapMarkers = {};
      mapPolylines.forEach((p) => p.setMap(null));
      mapPolylines = [];
    }

    function fitMapBounds(network) {
      if (!googleMap || !global.google?.maps) return;
      const bounds = new global.google.maps.LatLngBounds();
      network.nodes.forEach((n) => bounds.extend({ lat: Number(n.lat), lng: Number(n.lng) }));
      googleMap.fitBounds(bounds, 48);
    }

    function syncGoogleMap(network, analysis) {
      if (!googleMap || !global.google?.maps) return;
      clearMapOverlays();

      const gmaps = global.google.maps;
      const colorMap = {
        active: '#38BDF8',
        alt: '#22C55E',
        leaking: '#F59E0B',
        blocked: '#EF4444',
        maintenance: '#EAB308',
      };

      for (const edge of network.edges) {
        const fromNode = analysis.nodeMap[edge.from];
        const toNode = analysis.nodeMap[edge.to];
        if (!fromNode || !toNode) continue;

        const isAlt = edge.status === 'active' && analysis.altEdgeIds.has(edge.id);
        const color = isAlt ? colorMap.alt : colorMap[edge.status] || colorMap.active;

        const line = new gmaps.Polyline({
          path: [
            { lat: Number(fromNode.lat), lng: Number(fromNode.lng) },
            { lat: Number(toNode.lat), lng: Number(toNode.lng) },
          ],
          geodesic: true,
          strokeColor: color,
          strokeOpacity: edge.status === 'maintenance' ? 0.55 : 0.9,
          strokeWeight: isAlt ? 5 : 4,
          icons:
            edge.status === 'active'
              ? [
                  {
                    icon: {
                      path: gmaps.SymbolPath.FORWARD_CLOSED_ARROW,
                      scale: 2.6,
                      strokeColor: '#FFFFFF',
                    },
                    offset: `${flowOffset}%`,
                    repeat: '70px',
                  },
                ]
              : [],
          map: googleMap,
        });

        line.addListener('click', () => {
          el.edgeSelect.value = edge.id;
        });

        mapPolylines.push(line);
      }

      for (const node of network.nodes) {
        const reachable = analysis.bfs.visited.has(node.id);
        const marker = new gmaps.Marker({
          position: { lat: Number(node.lat), lng: Number(node.lng) },
          map: googleMap,
          title: `${node.name} (${node.id})`,
          draggable: true,
          label: {
            text: node.id,
            color: '#0B1220',
            fontSize: '10px',
            fontWeight: '700',
          },
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 13,
            fillColor: reachable ? '#38BDF8' : '#EF4444',
            fillOpacity: 1,
            strokeColor: '#0B1220',
            strokeWeight: 2,
          },
        });

        marker.addListener('dragend', (ev) => {
          Storage.updateNodeCoords(node.id, ev.latLng.lat().toFixed(4), ev.latLng.lng().toFixed(4));
          renderAll();
        });

        mapMarkers[node.id] = marker;
      }
    }

    function startFlowAnimation() {
      if (flowTickTimer) clearInterval(flowTickTimer);
      flowTickTimer = setInterval(() => {
        if (!flowEnabled || !googleMap) return;
        flowOffset = (flowOffset + 4) % 100;
        mapPolylines.forEach((line) => {
          const icons = line.get('icons');
          if (icons && icons.length > 0) {
            icons[0].offset = `${flowOffset}%`;
            line.set('icons', icons);
          }
        });
      }, 120);
    }

    function loadGoogleMapsScript(apiKey) {
      if (!apiKey) return;
      el.apiBadge.textContent = 'Loading Maps API...';
      global.gm_authFailure = function () {
        el.apiBadge.textContent = 'Auth Failed';
        el.setupTitle.textContent = 'Google Maps Key Rejected';
        el.setupReason.textContent = 'The provided Google Maps API key failed authentication or lacks Maps JavaScript API permissions.';
        el.setupPanel.classList.remove('hidden');
      };

      const existing = document.getElementById('aq-gmaps-script');
      if (existing) existing.remove();

      global.__aquaGridInitMap = () => {
        const net = Storage.loadState();
        googleMap = new global.google.maps.Map(el.canvas, {
          center: { lat: 12.976, lng: 77.598 },
          zoom: 13,
          mapTypeId: 'roadmap',
          styles: [
            { elementType: 'geometry', stylers: [{ color: '#0f172a' }] },
            { elementType: 'labels.text.stroke', stylers: [{ color: '#0b1220' }] },
            { elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
            { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#082f49' }] },
            { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1e293b' }] },
          ],
        });
        el.setupPanel.classList.add('hidden');
        el.apiBadge.textContent = 'Maps JS API Active';
        el.apiBadge.className = 'font-mono text-mono-sm px-2 py-0.5 rounded bg-success-container text-on-success-container';
        fitMapBounds(net);
        renderAll();
        startFlowAnimation();
      };

      const script = document.createElement('script');
      script.id = 'aq-gmaps-script';
      script.async = true;
      script.defer = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=__aquaGridInitMap`;
      script.onerror = () => {
        el.apiBadge.textContent = 'Maps Load Error';
        el.setupPanel.classList.remove('hidden');
      };
      document.head.appendChild(script);
    }

    async function initMapsConfig() {
      try {
        const resp = await fetch('/api/maps-config', { cache: 'no-store' });
        const ct = resp.headers.get('content-type') || '';
        if (resp.ok && ct.includes('application/json')) {
          const data = await resp.json();
          if (data.configured && data.apiKey) {
            loadGoogleMapsScript(data.apiKey);
            return;
          }
        }
        el.apiBadge.textContent = 'API Key Required';
        el.setupPanel.classList.remove('hidden');
      } catch (_) {
        el.apiBadge.textContent = 'Static Host Mode';
        el.setupReason.textContent =
          'Running on static hosting (no local server.py /api/maps-config endpoint). Paste a Google Maps JavaScript API key below for session-only spatial rendering, or continue using the synchronized pipeline & BFS controls.';
        el.setupPanel.classList.remove('hidden');
      }
    }

    function renderAll() {
      const net = Storage.loadState();
      const analysis = Graph.analyzeNetwork(net);

      UI.updateStatusPill(el.statusPill, el.statusText, analysis);
      el.syncBadge.textContent = `Synced • ${net.nodes.length} Nodes • ${net.edges.length} Pipes`;

      const prevVal = el.edgeSelect.value;
      el.edgeSelect.innerHTML = net.edges
        .map((e) => `<option value="${UI.escapeHtml(e.id)}">${UI.escapeHtml(e.id)}: ${UI.escapeHtml(e.from)} → ${UI.escapeHtml(e.to)} (${e.status})</option>`)
        .join('');
      if (prevVal && net.edges.some((e) => e.id === prevVal)) {
        el.edgeSelect.value = prevVal;
      }

      el.edgeList.innerHTML = net.edges
        .map((e) => {
          const fromName = analysis.nodeMap[e.from]?.name || e.from;
          const toName = analysis.nodeMap[e.to]?.name || e.to;
          return `
            <div class="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-dark-surface-container-low border border-dark-outline-variant">
              <div class="min-w-0">
                <span class="font-mono text-mono-sm text-dark-primary">${UI.escapeHtml(e.id)}</span>
                <span class="font-body text-body-sm text-dark-on-surface block truncate">${UI.escapeHtml(fromName)} → ${UI.escapeHtml(toName)}</span>
              </div>
              <button type="button" data-map-cycle="${UI.escapeHtml(e.id)}" class="shrink-0">${UI.statusBadgeHtml(e.status)}</button>
            </div>
          `;
        })
        .join('');

      el.edgeList.querySelectorAll('[data-map-cycle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-map-cycle');
          const edge = net.edges.find((item) => item.id === id);
          const order = ['active', 'leaking', 'blocked', 'maintenance'];
          const next = order[(order.indexOf(edge.status) + 1) % order.length];
          Storage.setEdgeStatus(id, next);
          renderAll();
        });
      });

      // Tab 2: Alt routes & residential zones
      if (analysis.alternativeRoutes.length === 0) {
        el.altRoutes.innerHTML = '<p class="font-body text-body-sm text-dark-on-surface-variant">All routes nominal. Trigger a failure demo to view green BFS reroutes.</p>';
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

      el.affectedZones.innerHTML = analysis.residentialNodes
        .map((z) => {
          const ok = analysis.bfs.visited.has(z.id);
          return `
            <div class="px-2.5 py-2 rounded border flex items-center justify-between ${
              ok ? 'bg-dark-surface-container-low border-dark-outline-variant' : 'bg-danger-container/35 border-danger'
            }">
              <span class="font-body text-body-sm text-dark-on-surface">${UI.escapeHtml(z.name)}</span>
              <span class="font-label text-label-sm ${ok ? 'text-success' : 'text-danger'}">${ok ? 'Online' : 'Isolated'}</span>
            </div>
          `;
        })
        .join('');

      // Tab 3: Locations & editable coordinates
      el.locationsList.innerHTML = net.nodes
        .map(
          (n) => `
          <div class="p-2.5 rounded bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-1.5">
            <div class="flex items-center justify-between">
              <span class="font-title text-title-sm text-dark-on-surface">${UI.escapeHtml(n.name)}</span>
              <span class="font-mono text-mono-sm text-dark-primary">${UI.escapeHtml(n.id)}</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <input type="number" step="0.0001" value="${Number(n.lat).toFixed(4)}" data-coord-lat="${UI.escapeHtml(n.id)}" aria-label="${UI.escapeHtml(n.name)} latitude" class="rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-mono text-mono-sm px-2 py-1">
              <input type="number" step="0.0001" value="${Number(n.lng).toFixed(4)}" data-coord-lng="${UI.escapeHtml(n.id)}" aria-label="${UI.escapeHtml(n.name)} longitude" class="rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-mono text-mono-sm px-2 py-1">
            </div>
          </div>`
        )
        .join('');

      el.locationsList.querySelectorAll('[data-coord-lat]').forEach((input) => {
        input.addEventListener('change', () => {
          const id = input.getAttribute('data-coord-lat');
          const lngEl = el.locationsList.querySelector(`[data-coord-lng="${id}"]`);
          Storage.updateNodeCoords(id, input.value, lngEl.value);
          renderAll();
        });
      });

      el.locationsList.querySelectorAll('[data-coord-lng]').forEach((input) => {
        input.addEventListener('change', () => {
          const id = input.getAttribute('data-coord-lng');
          const latEl = el.locationsList.querySelector(`[data-coord-lat="${id}"]`);
          Storage.updateNodeCoords(id, latEl.value, input.value);
          renderAll();
        });
      });

      syncGoogleMap(net, analysis);
    }

    // Tabs
    document.querySelectorAll('.map-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-map-tab');
        document.querySelectorAll('.map-tab-btn').forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-selected', String(active));
          b.className = active
            ? 'map-tab-btn px-2 py-3 font-label text-label-sm text-dark-primary border-b-2 border-water bg-dark-surface-container'
            : 'map-tab-btn px-2 py-3 font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface';
        });
        document.querySelectorAll('.map-tab-panel').forEach((panel) => {
          panel.classList.toggle('hidden', panel.id !== `map-tab-${target}`);
        });
      });
    });

    document.querySelectorAll('.map-status-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = el.edgeSelect.value;
        const st = btn.getAttribute('data-map-status');
        if (id) {
          Storage.setEdgeStatus(id, st);
          renderAll();
        }
      });
    });

    document.getElementById('map-demo-alt').addEventListener('click', () => {
      Storage.applyDemoTankAFailure();
      renderAll();
      UI.showToast('Demo active: Tank A feed failure.', 'warning');
    });

    document.getElementById('map-demo-iso').addEventListener('click', () => {
      Storage.applyDemoAreaDIsolation();
      renderAll();
      UI.showToast('Demo active: Area D isolation.', 'danger');
    });

    document.getElementById('map-restore').addEventListener('click', () => {
      Storage.restoreAllPipelines();
      renderAll();
      UI.showToast('All pipelines restored.', 'success');
    });

    document.getElementById('map-reset').addEventListener('click', () => {
      Storage.resetState();
      renderAll();
      UI.showToast('Network reset.', 'info');
    });

    el.sessionForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const key = el.sessionInput.value.trim();
      if (key) loadGoogleMapsScript(key);
    });

    el.btnRoadmap.addEventListener('click', () => {
      if (googleMap) googleMap.setMapTypeId('roadmap');
      el.btnRoadmap.className = 'px-2.5 py-1 bg-water text-on-water font-label text-label-sm';
      el.btnSatellite.className = 'px-2.5 py-1 bg-dark-surface-container-high text-dark-on-surface-variant font-label text-label-sm hover:text-dark-on-surface';
    });

    el.btnSatellite.addEventListener('click', () => {
      if (googleMap) googleMap.setMapTypeId('satellite');
      el.btnSatellite.className = 'px-2.5 py-1 bg-water text-on-water font-label text-label-sm';
      el.btnRoadmap.className = 'px-2.5 py-1 bg-dark-surface-container-high text-dark-on-surface-variant font-label text-label-sm hover:text-dark-on-surface';
    });

    document.getElementById('btn-fit-network').addEventListener('click', () => fitMapBounds(Storage.loadState()));
    document.getElementById('btn-show-all-locations').addEventListener('click', () => {
      const locBtn = document.querySelector('[data-map-tab="locations"]');
      if (locBtn) locBtn.click();
      fitMapBounds(Storage.loadState());
    });

    el.btnFlowToggle.addEventListener('click', () => {
      flowEnabled = !flowEnabled;
      const icon = el.btnFlowToggle.querySelector('.material-symbols-outlined');
      const label = el.btnFlowToggle.querySelector('span:last-child');
      if (icon) icon.textContent = flowEnabled ? 'pause' : 'play_arrow';
      if (label) label.textContent = flowEnabled ? 'Flow On' : 'Flow Off';
    });

    document.getElementById('map-zoom-in').addEventListener('click', () => {
      if (googleMap) googleMap.setZoom((googleMap.getZoom() || 13) + 1);
    });
    document.getElementById('map-zoom-out').addEventListener('click', () => {
      if (googleMap) googleMap.setZoom((googleMap.getZoom() || 13) - 1);
    });

    Storage.subscribe(() => renderAll());
    renderAll();
    initMapsConfig();
  });
})(window);
