(function (global) {
  'use strict';

  const ROOT_NODE_ID = 'RES';

  const NODE_TYPE_META = {
    reservoir: { label: 'Reservoir', color: '#38BDF8', stroke: '#7DD3FC', icon: 'water' },
    treatment: { label: 'Treatment Plant', color: '#818CF8', stroke: '#A5B4FC', icon: 'science' },
    tank: { label: 'Overhead Tank', color: '#2DD4BF', stroke: '#5EEAD4', icon: 'water_damage' },
    residential: { label: 'Residential Area', color: '#22C55E', stroke: '#86EFAC', icon: 'home' },
  };

  const EDGE_STATUS_META = {
    active: { label: 'Active', color: '#38BDF8', badgeClass: 'bg-success-container text-on-success-container border-success' },
    leaking: { label: 'Leaking', color: '#F59E0B', badgeClass: 'bg-warning-container text-on-warning-container border-warning' },
    blocked: { label: 'Blocked', color: '#EF4444', badgeClass: 'bg-danger-container text-on-danger-container border-danger' },
    maintenance: { label: 'Maintenance', color: '#94A3B8', badgeClass: 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline' },
  };

  function createDefaultNetwork() {
    return {
      rootId: ROOT_NODE_ID,
      nodes: [
        {
          id: 'RES',
          name: 'Central Reservoir',
          type: 'reservoir',
          x: 95,
          y: 250,
          lat: 12.9785,
          lng: 77.5620,
          demand: 0,
          description: 'Primary municipal surface reservoir & BFS traversal root.',
        },
        {
          id: 'TP1',
          name: 'Treatment Plant',
          type: 'treatment',
          x: 280,
          y: 165,
          lat: 12.9840,
          lng: 77.5815,
          demand: 0,
          description: 'Main filtration, chlorination, and high-lift pumping station.',
        },
        {
          id: 'TNK_A',
          name: 'Overhead Tank A',
          type: 'tank',
          x: 490,
          y: 130,
          lat: 12.9892,
          lng: 77.6035,
          demand: 0,
          description: 'North-sector elevated storage serving Areas A and B.',
        },
        {
          id: 'TNK_B',
          name: 'Overhead Tank B',
          type: 'tank',
          x: 470,
          y: 345,
          lat: 12.9668,
          lng: 77.5990,
          demand: 0,
          description: 'South-sector balancing tank with cross-tie redundancy.',
        },
        {
          id: 'AREA_A',
          name: 'Residential Area A',
          type: 'residential',
          x: 735,
          y: 90,
          lat: 12.9935,
          lng: 77.6240,
          demand: 48,
          description: 'High-density north residential district (48 ML/d demand).',
        },
        {
          id: 'AREA_B',
          name: 'Residential Area B',
          type: 'residential',
          x: 735,
          y: 215,
          lat: 12.9805,
          lng: 77.6280,
          demand: 44,
          description: 'Central residential & commercial corridor (44 ML/d demand).',
        },
        {
          id: 'AREA_C',
          name: 'Residential Area C',
          type: 'residential',
          x: 735,
          y: 335,
          lat: 12.9685,
          lng: 77.6235,
          demand: 42,
          description: 'East-south residential zone with cross-link to Area A (42 ML/d).',
        },
        {
          id: 'AREA_D',
          name: 'Residential Area D',
          type: 'residential',
          x: 735,
          y: 440,
          lat: 12.9555,
          lng: 77.6195,
          demand: 38,
          description: 'Terminal south-east suburb fed via Tank B spur (38 ML/d).',
        },
      ],
      edges: [
        { id: 'P01', from: 'RES', to: 'TP1', capacity: 180, distance: 1.4, status: 'active' },
        { id: 'P02', from: 'RES', to: 'TNK_B', capacity: 90, distance: 2.3, status: 'active' },
        { id: 'P03', from: 'TP1', to: 'TNK_A', capacity: 100, distance: 1.8, status: 'active' },
        { id: 'P04', from: 'TP1', to: 'TNK_B', capacity: 95, distance: 1.6, status: 'active' },
        { id: 'P05', from: 'TNK_B', to: 'TNK_A', capacity: 75, distance: 1.2, status: 'active' },
        { id: 'P06', from: 'TNK_A', to: 'AREA_A', capacity: 48, distance: 1.1, status: 'active' },
        { id: 'P07', from: 'TNK_A', to: 'AREA_B', capacity: 44, distance: 1.5, status: 'active' },
        { id: 'P08', from: 'TNK_B', to: 'AREA_B', capacity: 44, distance: 1.4, status: 'active' },
        { id: 'P09', from: 'TNK_B', to: 'AREA_C', capacity: 42, distance: 1.3, status: 'active' },
        { id: 'P10', from: 'AREA_C', to: 'AREA_A', capacity: 36, distance: 1.7, status: 'active' },
        { id: 'P11', from: 'TNK_B', to: 'AREA_D', capacity: 38, distance: 2.2, status: 'active' },
      ],
    };
  }

  global.AquaGridData = {
    ROOT_NODE_ID,
    NODE_TYPE_META,
    EDGE_STATUS_META,
    createDefaultNetwork,
  };
})(window);
