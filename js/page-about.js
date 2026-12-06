(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const Storage = global.AquaGridStorage;
    const Graph = global.AquaGridGraph;
    const UI = global.AquaGridUI;

    const pill = document.getElementById('about-status-pill');
    const pillText = document.getElementById('about-status-text');
    const summary = document.getElementById('about-graph-summary');
    const adjList = document.getElementById('about-adj-list');

    function render() {
      const net = Storage.loadState();
      const analysis = Graph.analyzeNetwork(net);
      UI.updateStatusPill(pill, pillText, analysis, 'Architecture Docs');
      if (summary) {
        summary.textContent = `${net.nodes.length} Vertices • ${net.edges.length} Edges`;
      }
      if (adjList) {
        adjList.textContent = Graph.formatAdjacencyList(net);
      }
    }

    Storage.subscribe(() => render());
    render();
  });
})(window);
