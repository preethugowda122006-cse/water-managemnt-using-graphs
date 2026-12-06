(function (global) {
  'use strict';

  /**
   * Builds a directed adjacency list from the network graph.
   * When activeOnly is true, excludes leaking, blocked, and maintenance pipelines.
   */
  function buildAdjacencyList(network, activeOnly = false) {
    const adj = {};
    for (const node of network.nodes) {
      adj[node.id] = [];
    }
    for (const edge of network.edges) {
      if (activeOnly && edge.status !== 'active') continue;
      if (adj[edge.from] && adj[edge.to]) {
        adj[edge.from].push(edge);
      }
    }
    return adj;
  }

  /**
   * Breadth-First Search from rootId over operational edges.
   * Returns reachable set, parent map, distance/hop counts, and traversal steps.
   */
  function runBFS(network, startId) {
    const root = startId || network.rootId || 'RES';
    const adj = buildAdjacencyList(network, true);
    const visited = new Set();
    const parentEdge = {};
    const parentNode = {};
    const distance = {};
    const order = [];
    const steps = [];

    if (!adj[root]) {
      return { root, adj, visited, parentEdge, parentNode, distance, order, steps };
    }

    const queue = [root];
    visited.add(root);
    distance[root] = 0;

    while (queue.length > 0) {
      const current = queue.shift();
      order.push(current);
      steps.push({ type: 'visit', nodeId: current, edgeId: parentEdge[current] || null, hop: distance[current] });

      for (const edge of adj[current]) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          parentNode[edge.to] = current;
          parentEdge[edge.to] = edge.id;
          distance[edge.to] = distance[current] + 1;
          queue.push(edge.to);
          steps.push({ type: 'discover', from: current, to: edge.to, edgeId: edge.id, hop: distance[edge.to] });
        }
      }
    }

    return { root, adj, visited, parentEdge, parentNode, distance, order, steps };
  }

  /**
   * Depth-First Search from rootId over operational edges.
   */
  function runDFS(network, startId) {
    const root = startId || network.rootId || 'RES';
    const adj = buildAdjacencyList(network, true);
    const visited = new Set();
    const order = [];
    const steps = [];

    if (!adj[root]) {
      return { root, visited, order, steps };
    }

    function dfs(nodeId, viaEdgeId, depth) {
      visited.add(nodeId);
      order.push(nodeId);
      steps.push({ type: 'visit', nodeId, edgeId: viaEdgeId, depth });
      for (const edge of adj[nodeId]) {
        if (!visited.has(edge.to)) {
          steps.push({ type: 'discover', from: nodeId, to: edge.to, edgeId: edge.id, depth: depth + 1 });
          dfs(edge.to, edge.id, depth + 1);
        }
      }
    }

    dfs(root, null, 0);
    return { root, visited, order, steps };
  }

  function reconstructPath(bfsResult, targetId) {
    if (!bfsResult.visited.has(targetId)) return null;
    const nodes = [];
    const edges = [];
    let cur = targetId;
    while (cur) {
      nodes.unshift(cur);
      const pe = bfsResult.parentEdge[cur];
      if (pe) edges.unshift(pe);
      cur = bfsResult.parentNode[cur];
    }
    return { nodes, edges, hops: nodes.length - 1 };
  }

  /**
   * Compares current operational BFS against an ideal (all-active) baseline
   * to identify affected nodes, alternative routes, and redundant feed zones.
   */
  function analyzeNetwork(network) {
    const baselineNetwork = {
      ...network,
      edges: network.edges.map((e) => ({ ...e, status: 'active' })),
    };

    const baselineBfs = runBFS(baselineNetwork, network.rootId);
    const currentBfs = runBFS(network, network.rootId);
    const currentDfs = runDFS(network, network.rootId);
    const activeAdj = buildAdjacencyList(network, true);

    const nodeMap = Object.fromEntries(network.nodes.map((n) => [n.id, n]));
    const failedEdges = network.edges.filter((e) => e.status !== 'active');
    const activeEdges = network.edges.filter((e) => e.status === 'active');

    const affectedNodes = network.nodes.filter((n) => !currentBfs.visited.has(n.id));
    const connectedNodes = network.nodes.filter((n) => currentBfs.visited.has(n.id));

    const alternativeRoutes = [];
    const altEdgeIds = new Set();

    if (failedEdges.length > 0) {
      for (const node of network.nodes) {
        if (node.id === network.rootId) continue;
        const basePath = reconstructPath(baselineBfs, node.id);
        const curPath = reconstructPath(currentBfs, node.id);
        if (basePath && curPath) {
          const changed =
            basePath.edges.length !== curPath.edges.length ||
            basePath.edges.some((eid, idx) => eid !== curPath.edges[idx]);
          if (changed) {
            alternativeRoutes.push({
              targetId: node.id,
              targetName: node.name,
              targetType: node.type,
              nodeIds: curPath.nodes,
              nodeNames: curPath.nodes.map((id) => nodeMap[id]?.name || id),
              edgeIds: curPath.edges,
              hops: curPath.hops,
              baselineHops: basePath.hops,
            });
            for (const eid of curPath.edges) {
              altEdgeIds.add(eid);
            }
          }
        }
      }
    }

    // Check which residential zones survive at least 1 incoming-edge failure (redundancy)
    const residentialNodes = network.nodes.filter((n) => n.type === 'residential');
    const redundantZones = [];
    for (const zone of residentialNodes) {
      const incoming = network.edges.filter((e) => e.to === zone.id);
      if (incoming.length >= 2) {
        redundantZones.push(zone.id);
      } else if (incoming.length === 1) {
        // Check if parent has multiple feeds (not single-point-of-failure at zone entrance though)
        // Only count zones that remain reachable if any single edge in the entire graph fails? No, standard incoming feed redundancy:
      }
    }

    const totalDemand = residentialNodes.reduce((sum, z) => sum + (Number(z.demand) || 0), 0);
    const deliveredFlow = residentialNodes
      .filter((z) => currentBfs.visited.has(z.id))
      .reduce((sum, z) => sum + (Number(z.demand) || 0), 0);

    const statusBreakdown = {
      active: network.edges.filter((e) => e.status === 'active').length,
      leaking: network.edges.filter((e) => e.status === 'leaking').length,
      blocked: network.edges.filter((e) => e.status === 'blocked').length,
      maintenance: network.edges.filter((e) => e.status === 'maintenance').length,
    };

    let overallHealth = 'nominal';
    if (affectedNodes.length > 0) {
      overallHealth = 'critical';
    } else if (failedEdges.length > 0) {
      overallHealth = 'degraded';
    }

    return {
      rootId: network.rootId,
      nodeMap,
      activeAdj,
      bfs: currentBfs,
      dfs: currentDfs,
      connectedNodes,
      affectedNodes,
      activeEdges,
      failedEdges,
      altEdgeIds,
      alternativeRoutes,
      residentialNodes,
      redundantZones,
      totalDemand,
      deliveredFlow,
      statusBreakdown,
      overallHealth,
    };
  }

  function formatAdjacencyList(network) {
    const adj = buildAdjacencyList(network, true);
    return network.nodes
      .map((n) => {
        const targets = (adj[n.id] || []).map((e) => `${e.to}[${e.id}]`);
        return `${n.id} -> ${targets.length ? targets.join(', ') : '∅'}`;
      })
      .join(' | ');
  }

  global.AquaGridGraph = {
    buildAdjacencyList,
    runBFS,
    runDFS,
    reconstructPath,
    analyzeNetwork,
    formatAdjacencyList,
  };
})(window);
