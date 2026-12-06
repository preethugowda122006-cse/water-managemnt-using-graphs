(function (global) {
  'use strict';

  const STATE_KEY = 'aquagrid_network_state_v2';
  const SNAPSHOTS_KEY = 'aquagrid_saved_configs_v1';
  const subscribers = new Set();

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges) && parsed.nodes.length > 0) {
          return parsed;
        }
      }
    } catch (_) {
      // ignore malformed storage
    }
    return global.AquaGridData.createDefaultNetwork();
  }

  function saveState(network, notify = true) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(network));
    } catch (_) {
      // ignore storage quota errors
    }
    if (notify) {
      subscribers.forEach((fn) => fn(network));
    }
    return network;
  }

  function resetState() {
    const fresh = global.AquaGridData.createDefaultNetwork();
    return saveState(fresh, true);
  }

  function restoreAllPipelines() {
    const net = loadState();
    net.edges.forEach((e) => {
      e.status = 'active';
    });
    return saveState(net, true);
  }

  function setEdgeStatus(edgeId, status) {
    const net = loadState();
    const edge = net.edges.find((e) => e.id === edgeId);
    if (!edge) return net;
    edge.status = status;
    return saveState(net, true);
  }

  function applyDemoTankAFailure() {
    const fresh = global.AquaGridData.createDefaultNetwork();
    const target = fresh.edges.find((e) => e.id === 'P03') || fresh.edges.find((e) => e.to === 'TNK_A');
    if (target) target.status = 'blocked';
    return saveState(fresh, true);
  }

  function applyDemoAreaDIsolation() {
    const fresh = global.AquaGridData.createDefaultNetwork();
    fresh.edges.forEach((e) => {
      if (e.to === 'AREA_D') e.status = 'blocked';
    });
    return saveState(fresh, true);
  }

  function addNode(name, type) {
    const net = loadState();
    const clean = String(name || '').trim();
    if (!clean) return { network: net, error: 'Location name is required.' };

    const prefix = type === 'reservoir' ? 'RES' : type === 'treatment' ? 'TP' : type === 'tank' ? 'TNK' : 'AREA';
    let idx = net.nodes.length + 1;
    let id = `${prefix}_${idx}`;
    while (net.nodes.some((n) => n.id === id)) {
      idx += 1;
      id = `${prefix}_${idx}`;
    }

    const sameColCount = net.nodes.filter((n) => n.type === type).length;
    const xByType = { reservoir: 110, treatment: 290, tank: 485, residential: 735 };
    const x = xByType[type] || 560;
    const y = Math.min(450, Math.max(60, 95 + sameColCount * 90));

    const lat = Number((12.96 + (Math.random() - 0.5) * 0.035).toFixed(4));
    const lng = Number((77.60 + (Math.random() - 0.5) * 0.05).toFixed(4));

    net.nodes.push({
      id,
      name: clean,
      type: type || 'residential',
      x,
      y,
      lat,
      lng,
      demand: type === 'residential' ? 35 : 0,
      description: `User-added ${type || 'residential'} node.`,
    });

    return { network: saveState(net, true), nodeId: id };
  }

  function removeNode(nodeId) {
    const net = loadState();
    if (nodeId === net.rootId) {
      return { network: net, error: 'Cannot remove Central Reservoir root node.' };
    }
    net.nodes = net.nodes.filter((n) => n.id !== nodeId);
    net.edges = net.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
    return { network: saveState(net, true) };
  }

  function addEdge(from, to, capacity = 40, distance = 1.6) {
    const net = loadState();
    if (!from || !to || from === to) {
      return { network: net, error: 'Select two distinct locations.' };
    }
    if (net.edges.some((e) => e.from === from && e.to === to)) {
      return { network: net, error: `Pipeline ${from} → ${to} already exists.` };
    }
    let idx = net.edges.length + 1;
    let id = `P${String(idx).padStart(2, '0')}`;
    while (net.edges.some((e) => e.id === id)) {
      idx += 1;
      id = `P${String(idx).padStart(2, '0')}`;
    }
    net.edges.push({
      id,
      from,
      to,
      capacity: Number(capacity) || 40,
      distance: Number(distance) || 1.6,
      status: 'active',
    });
    return { network: saveState(net, true), edgeId: id };
  }

  function removeEdge(edgeId) {
    const net = loadState();
    net.edges = net.edges.filter((e) => e.id !== edgeId);
    return { network: saveState(net, true) };
  }

  function updateNodePosition(nodeId, x, y) {
    const net = loadState();
    const node = net.nodes.find((n) => n.id === nodeId);
    if (!node) return net;
    node.x = Math.round(x);
    node.y = Math.round(y);
    return saveState(net, false);
  }

  function updateNodeCoords(nodeId, lat, lng) {
    const net = loadState();
    const node = net.nodes.find((n) => n.id === nodeId);
    if (!node) return net;
    node.lat = Number(lat);
    node.lng = Number(lng);
    return saveState(net, true);
  }

  function listSnapshots() {
    try {
      const raw = localStorage.getItem(SNAPSHOTS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveSnapshot(name) {
    const snaps = listSnapshots();
    const entry = {
      id: `cfg_${Date.now()}`,
      name: String(name || 'Saved Network').trim() || 'Saved Network',
      savedAt: new Date().toISOString(),
      network: clone(loadState()),
    };
    snaps.unshift(entry);
    localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snaps.slice(0, 12)));
    return snaps;
  }

  function loadSnapshot(id) {
    const snaps = listSnapshots();
    const found = snaps.find((s) => s.id === id);
    if (!found) return null;
    return saveState(clone(found.network), true);
  }

  function deleteSnapshot(id) {
    const snaps = listSnapshots().filter((s) => s.id !== id);
    localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snaps));
    return snaps;
  }

  function subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  global.addEventListener('storage', (ev) => {
    if (ev.key === STATE_KEY) {
      const net = loadState();
      subscribers.forEach((fn) => fn(net));
    }
  });

  global.AquaGridStorage = {
    loadState,
    saveState,
    resetState,
    restoreAllPipelines,
    setEdgeStatus,
    applyDemoTankAFailure,
    applyDemoAreaDIsolation,
    addNode,
    removeNode,
    addEdge,
    removeEdge,
    updateNodePosition,
    updateNodeCoords,
    listSnapshots,
    saveSnapshot,
    loadSnapshot,
    deleteSnapshot,
    subscribe,
  };
})(window);
