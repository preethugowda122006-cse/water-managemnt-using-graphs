(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function createGraphRenderer(opts) {
    const svg = document.getElementById(opts.svgId);
    const viewport = document.getElementById(opts.viewportId);
    const edgesLayer = document.getElementById(opts.edgesLayerId);
    const particlesLayer = document.getElementById(opts.particlesLayerId);
    const nodesLayer = document.getElementById(opts.nodesLayerId);
    const zoomReadout = opts.zoomReadoutId ? document.getElementById(opts.zoomReadoutId) : null;

    if (!svg || !viewport || !edgesLayer || !nodesLayer) return null;

    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let flowPlaying = true;
    let selected = null;
    let traversalState = null; // { visited: Set, activeNode: string|null, activeEdge: string|null }
    let latestNetwork = null;
    let latestAnalysis = null;

    let draggingNodeId = null;
    let dragOffset = { x: 0, y: 0 };
    let dragMoved = false;
    let panning = false;
    let panStart = { x: 0, y: 0, panX: 0, panY: 0 };

    function applyTransform() {
      viewport.setAttribute('transform', `translate(${panX}, ${panY}) scale(${zoom})`);
      if (zoomReadout) {
        zoomReadout.textContent = `${Math.round(zoom * 100)}%`;
      }
    }

    function clientToSvg(clientX, clientY) {
      const rect = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      const sx = ((clientX - rect.left) / rect.width) * vb.width;
      const sy = ((clientY - rect.top) / rect.height) * vb.height;
      return { x: (sx - panX) / zoom, y: (sy - panY) / zoom };
    }

    function setZoom(nextZoom) {
      zoom = Math.min(2.2, Math.max(0.55, Number(nextZoom.toFixed(2))));
      applyTransform();
    }

    function setFlowPlaying(playing) {
      flowPlaying = Boolean(playing);
      if (flowPlaying) {
        svg.classList.remove('aq-flow-paused');
      } else {
        svg.classList.add('aq-flow-paused');
      }
    }

    function setTraversalState(state) {
      traversalState = state;
      if (latestNetwork && latestAnalysis) {
        render(latestNetwork, latestAnalysis);
      }
    }

    function setSelected(sel) {
      selected = sel;
      if (latestNetwork && latestAnalysis) {
        render(latestNetwork, latestAnalysis);
      }
    }

    function computeLineEndpoints(fromNode, toNode) {
      const dx = toNode.x - fromNode.x;
      const dy = toNode.y - fromNode.y;
      const len = Math.hypot(dx, dy) || 1;
      const rStart = 24;
      const rEnd = 28;
      return {
        x1: fromNode.x + (dx / len) * rStart,
        y1: fromNode.y + (dy / len) * rStart,
        x2: toNode.x - (dx / len) * rEnd,
        y2: toNode.y - (dy / len) * rEnd,
        mx: (fromNode.x + toNode.x) / 2,
        my: (fromNode.y + toNode.y) / 2,
      };
    }

    function render(network, analysis) {
      latestNetwork = network;
      latestAnalysis = analysis;

      edgesLayer.innerHTML = '';
      if (particlesLayer) particlesLayer.innerHTML = '';
      nodesLayer.innerHTML = '';

      const nodeMap = analysis.nodeMap;

      // Render edges
      for (const edge of network.edges) {
        const fromNode = nodeMap[edge.from];
        const toNode = nodeMap[edge.to];
        if (!fromNode || !toNode) continue;

        const pts = computeLineEndpoints(fromNode, toNode);
        const isAlt = analysis.altEdgeIds.has(edge.id) && edge.status === 'active';
        const isSourceReachable = analysis.bfs.visited.has(edge.from);
        const isTravActive = traversalState && traversalState.activeEdge === edge.id;

        let stroke = '#38BDF8';
        let marker = 'url(#arrow-active)';
        let strokeWidth = 3;
        let dashClass = 'aq-edge-flow';
        let opacity = 0.92;

        if (edge.status === 'blocked') {
          stroke = '#EF4444';
          marker = 'url(#arrow-blocked)';
          dashClass = '';
          strokeWidth = 3;
        } else if (edge.status === 'leaking') {
          stroke = '#F59E0B';
          marker = 'url(#arrow-leak)';
          dashClass = '';
          strokeWidth = 3;
        } else if (edge.status === 'maintenance') {
          stroke = '#94A3B8';
          marker = 'url(#arrow-maint)';
          dashClass = '';
          strokeWidth = 2.5;
          opacity = 0.75;
        } else if (!isSourceReachable) {
          stroke = '#3B526B';
          marker = 'url(#arrow-dry)';
          dashClass = '';
          strokeWidth = 2.5;
          opacity = 0.65;
        } else if (isAlt) {
          stroke = '#22C55E';
          marker = 'url(#arrow-alt)';
          dashClass = 'aq-edge-flow-alt';
          strokeWidth = 4;
        }

        if (isTravActive) {
          stroke = '#FDE047';
          strokeWidth = 4.5;
        }

        const isSel = selected && selected.kind === 'edge' && selected.id === edge.id;

        const g = svgEl('g', { 'data-edge-id': edge.id });

        // Base dim line under flow dash
        g.appendChild(
          svgEl('line', {
            x1: pts.x1,
            y1: pts.y1,
            x2: pts.x2,
            y2: pts.y2,
            stroke,
            'stroke-width': isSel ? strokeWidth + 2 : strokeWidth,
            'stroke-opacity': edge.status === 'active' && isSourceReachable ? 0.35 : opacity,
            'stroke-dasharray': edge.status === 'maintenance' ? '5 5' : edge.status === 'blocked' ? '3 4' : 'none',
            'marker-end': marker,
            class: 'aq-edge-line',
          })
        );

        // Animated flow overlay for operational edges
        if (edge.status === 'active' && isSourceReachable) {
          g.appendChild(
            svgEl('line', {
              x1: pts.x1,
              y1: pts.y1,
              x2: pts.x2,
              y2: pts.y2,
              stroke,
              'stroke-width': isSel ? strokeWidth + 1.5 : strokeWidth,
              'stroke-linecap': 'round',
              class: `aq-edge-line ${dashClass}`,
            })
          );
        }

        // Invisible wide hit target
        const hit = svgEl('line', {
          x1: pts.x1,
          y1: pts.y1,
          x2: pts.x2,
          y2: pts.y2,
          stroke: 'transparent',
          'stroke-width': 16,
          class: 'aq-edge-hit',
        });
        hit.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (typeof opts.onSelect === 'function') {
            opts.onSelect({ kind: 'edge', id: edge.id });
          }
        });
        g.appendChild(hit);

        // Edge ID pill label
        const labelBg = svgEl('rect', {
          x: pts.mx - 15,
          y: pts.my - 9,
          width: 30,
          height: 18,
          rx: 4,
          fill: isSel ? '#1E3A5F' : '#0F172A',
          stroke: isSel ? '#7DD3FC' : stroke,
          'stroke-width': 1,
        });
        const labelText = svgEl('text', {
          x: pts.mx,
          y: pts.my + 4,
          'text-anchor': 'middle',
          fill: '#E2E8F0',
          'font-family': '"Source Code Pro", monospace',
          'font-size': 10,
          'font-weight': 600,
          'pointer-events': 'none',
        });
        labelText.textContent = edge.id;
        g.appendChild(labelBg);
        g.appendChild(labelText);

        edgesLayer.appendChild(g);
      }

      // Render nodes
      for (const node of network.nodes) {
        const meta = global.AquaGridData.NODE_TYPE_META[node.type] || global.AquaGridData.NODE_TYPE_META.residential;
        const isReachable = analysis.bfs.visited.has(node.id);
        const isSel = selected && selected.kind === 'node' && selected.id === node.id;
        const isTravVisited = traversalState && traversalState.visited.has(node.id);
        const isTravCurrent = traversalState && traversalState.activeNode === node.id;

        const g = svgEl('g', {
          transform: `translate(${node.x}, ${node.y})`,
          class: 'aq-node-group',
          'data-node-id': node.id,
        });

        if (isTravCurrent || isSel) {
          g.appendChild(
            svgEl('circle', {
              r: 30,
              fill: 'none',
              stroke: isTravCurrent ? '#FDE047' : '#7DD3FC',
              'stroke-width': 2.5,
              'stroke-dasharray': isTravCurrent ? '5 3' : 'none',
              class: isTravCurrent ? 'aq-node-ring-trav' : '',
            })
          );
        }

        const fill = !isReachable ? '#3B1820' : isTravVisited ? '#134E4A' : '#141E33';
        const stroke = !isReachable ? '#EF4444' : isTravCurrent ? '#FDE047' : isTravVisited ? '#2DD4BF' : meta.color;

        g.appendChild(
          svgEl('circle', {
            r: 23,
            fill,
            stroke,
            'stroke-width': node.id === network.rootId ? 3.5 : 2.5,
          })
        );

        const idLabel = svgEl('text', {
          y: 4,
          'text-anchor': 'middle',
          fill: !isReachable ? '#FECACA' : '#F8FAFC',
          'font-family': '"Source Code Pro", monospace',
          'font-size': 10.5,
          'font-weight': 700,
          'pointer-events': 'none',
        });
        idLabel.textContent = node.id;
        g.appendChild(idLabel);

        const nameBg = svgEl('rect', {
          x: -56,
          y: 28,
          width: 112,
          height: 18,
          rx: 4,
          fill: 'rgba(11, 18, 32, 0.88)',
          stroke: !isReachable ? '#7F1D1D' : '#27354F',
          'stroke-width': 1,
        });
        g.appendChild(nameBg);

        const nameText = svgEl('text', {
          y: 40,
          'text-anchor': 'middle',
          fill: !isReachable ? '#FCA5A5' : '#E2E8F0',
          'font-family': '"Instrument Sans", sans-serif',
          'font-size': 10.5,
          'font-weight': 600,
          'pointer-events': 'none',
        });
        nameText.textContent = node.name.length > 18 ? node.name.slice(0, 17) + '…' : node.name;
        g.appendChild(nameText);

        g.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          draggingNodeId = node.id;
          dragMoved = false;
          const pt = clientToSvg(ev.clientX, ev.clientY);
          dragOffset = { x: node.x - pt.x, y: node.y - pt.y };
        });

        g.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (dragMoved) return;
          if (typeof opts.onSelect === 'function') {
            opts.onSelect({ kind: 'node', id: node.id });
          }
        });

        nodesLayer.appendChild(g);
      }

      applyTransform();
    }

    svg.addEventListener('pointerdown', (ev) => {
      if (draggingNodeId) return;
      panning = true;
      panStart = { x: ev.clientX, y: ev.clientY, panX, panY };
    });

    window.addEventListener('pointermove', (ev) => {
      if (draggingNodeId && latestNetwork) {
        dragMoved = true;
        const pt = clientToSvg(ev.clientX, ev.clientY);
        const node = latestNetwork.nodes.find((n) => n.id === draggingNodeId);
        if (node) {
          node.x = Math.max(36, Math.min(824, pt.x + dragOffset.x));
          node.y = Math.max(36, Math.min(450, pt.y + dragOffset.y));
          render(latestNetwork, latestAnalysis);
        }
      } else if (panning) {
        const rect = svg.getBoundingClientRect();
        const vb = svg.viewBox.baseVal;
        const scaleX = vb.width / (rect.width || 1);
        const scaleY = vb.height / (rect.height || 1);
        panX = panStart.panX + (ev.clientX - panStart.x) * scaleX;
        panY = panStart.panY + (ev.clientY - panStart.y) * scaleY;
        applyTransform();
      }
    });

    window.addEventListener('pointerup', () => {
      if (draggingNodeId && dragMoved && latestNetwork) {
        const node = latestNetwork.nodes.find((n) => n.id === draggingNodeId);
        if (node) {
          global.AquaGridStorage.updateNodePosition(node.id, node.x, node.y);
        }
      }
      draggingNodeId = null;
      panning = false;
    });

    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const delta = ev.deltaY < 0 ? 0.1 : -0.1;
      setZoom(zoom + delta);
    }, { passive: false });

    return {
      render,
      setZoom,
      getZoom: () => zoom,
      setFlowPlaying,
      setTraversalState,
      setSelected,
    };
  }

  global.AquaGridSvgRenderer = {
    createGraphRenderer,
  };
})(window);
