import React, { useState, useEffect, useMemo } from 'react';
import { 
  ReactFlow, 
  MiniMap, 
  Controls, 
  Background, 
  useNodesState, 
  useEdgesState,
  MarkerType
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { 
  PageNode, 
  ComponentNode, 
  ApiNode, 
  ServiceNode, 
  TableNode, 
  AgentNode, 
  FeatureNode, 
  FileNode, 
  DatabaseNode, 
  getNodeColor 
} from './components/CustomNodes';
import { 
  Folder, 
  RefreshCw, 
  Info, 
  Layout, 
  Layers, 
  Compass, 
  Zap, 
  Globe, 
  Database, 
  User, 
  CheckCircle, 
  Sparkles 
} from 'lucide-react';
import './App.css';

const nodeTypes = {
  Page: PageNode,
  Component: ComponentNode,
  Api: ApiNode,
  Controller: ServiceNode,
  Service: ServiceNode,
  Repository: ServiceNode,
  Function: ServiceNode,
  Table: TableNode,
  Agent: AgentNode,
  Feature: FeatureNode,
  File: FileNode,
  Database: DatabaseNode
};

interface GraphNode {
  id: string;
  type: string;
  label: string;
  path: string;
  properties?: Record<string, any>;
}

interface GraphEdge {
  source: string;
  target: string;
  type: string;
  properties?: Record<string, any>;
}

interface TechStack {
  languages: string[];
  frameworks: string[];
  databases: string[];
  agentFrameworks: string[];
}

interface GraphData {
  techStack: TechStack;
  nodes: GraphNode[];
  edges: GraphEdge[];
  scannedCount: number;
  errors: string[];
}

// Starting nodes determination helper
function getStartingNodes(nodesList: GraphNode[], edgesList: GraphEdge[]): string[] {
  // Try to find Page nodes (specifically Home, index, main, or dashboard)
  const pageNodes = nodesList.filter(n => n.type === 'Page');
  if (pageNodes.length > 0) {
    const homePage = pageNodes.find(p => 
      p.label.toLowerCase().includes('home') || 
      p.label.toLowerCase().includes('index') || 
      p.label.toLowerCase().includes('main') ||
      p.label.toLowerCase().includes('dashboard')
    );
    if (homePage) return [homePage.id];
    // Return all page nodes
    return pageNodes.map(p => p.id);
  }

  // Try to find Feature nodes
  const featureNodes = nodesList.filter(n => n.type === 'Feature');
  if (featureNodes.length > 0) {
    return featureNodes.map(f => f.id);
  }

  // Try to find root nodes (in-degree is 0)
  const targetIds = new Set(edgesList.map(e => e.target));
  const rootNodes = nodesList.filter(n => !targetIds.has(n.id));
  if (rootNodes.length > 0) {
    return rootNodes.map(r => r.id);
  }

  // Fallback to first node
  if (nodesList.length > 0) {
    return [nodesList[0].id];
  }
  return [];
}

function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState<any>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [targetPath, setTargetPath] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [filterType, setFilterType] = useState<'ALL' | 'FRONTEND' | 'BACKEND' | 'DATABASE' | 'AGENT' | 'FEATURE'>('ALL');
  const [rawData, setRawData] = useState<GraphData | null>(null);
  const [statusText, setStatusText] = useState('Idle');
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set());

  // Concatenated detected framework string
  const concatenatedTechStack = useMemo(() => {
    if (!rawData) return '';
    
    let frameworks = [...rawData.techStack.frameworks];
    let databases = [...rawData.techStack.databases];
    let agentFrameworks = [...rawData.techStack.agentFrameworks];
    let languages = [...rawData.techStack.languages];

    // 1. Normalize tech names
    const normalize = (name: string) => {
      const lower = name.toLowerCase().trim();
      if (lower === 'postgresql' || lower === 'postgres' || lower === 'pg') return 'PostgreSQL';
      if (lower === 'mongodb' || lower === 'mongo') return 'MongoDB';
      if (lower === 'sqlite' || lower === 'sqlite3') return 'SQLite';
      if (lower === 'mysql') return 'MySQL';
      if (lower === 'next' || lower === 'nextjs') return 'Next.js';
      if (lower === 'react') return 'React';
      if (lower === 'express') return 'Express';
      if (lower === 'fastapi') return 'FastAPI';
      if (lower === 'langgraph') return 'LangGraph';
      if (lower === 'crewai') return 'CrewAI';
      if (lower === 'prisma') return 'Prisma';
      // Capitalize first letter as fallback
      return name.charAt(0).toUpperCase() + name.slice(1);
    };

    frameworks = frameworks.map(normalize);
    databases = databases.map(normalize);
    agentFrameworks = agentFrameworks.map(normalize);
    languages = languages.map(normalize);

    // 2. Remove duplicates
    const unique = (arr: string[]) => Array.from(new Set(arr));
    frameworks = unique(frameworks);
    databases = unique(databases);
    agentFrameworks = unique(agentFrameworks);
    languages = unique(languages);

    // 3. Resolve Redundancies
    // Next.js implies React
    if (frameworks.includes('Next.js')) {
      frameworks = frameworks.filter(f => f !== 'React');
    }
    // NestJS implies Express
    if (frameworks.includes('NestJS')) {
      frameworks = frameworks.filter(f => f !== 'Express');
    }
    // Flutter implies Dart
    if (frameworks.includes('Flutter')) {
      languages = languages.filter(l => l !== 'Dart');
    }

    // 4. Combine into final stack list
    const items: string[] = [];
    
    // Add frameworks
    frameworks.forEach(fw => {
      if (!items.includes(fw)) items.push(fw);
    });

    // Add agent frameworks
    agentFrameworks.forEach(afw => {
      if (!items.includes(afw)) items.push(afw);
    });

    // Add databases
    databases.forEach(db => {
      if (!items.includes(db)) items.push(db);
    });

    // If empty, add languages
    if (items.length === 0) {
      languages.forEach(lang => {
        if (!items.includes(lang)) items.push(lang);
      });
    }

    return items.join(' + ');
  }, [rawData]);

  // Fetch current graph state
  const fetchGraph = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/graph');
      if (!response.ok) throw new Error('Failed to fetch graph data');
      const data: GraphData = await response.json();
      setRawData(data);
      setExpandedNodeIds(prevExpanded => {
        const nextExpanded = new Set(prevExpanded);
        if (nextExpanded.size === 0 && data.nodes.length > 0) {
          const starting = getStartingNodes(data.nodes, data.edges);
          starting.forEach(id => nextExpanded.add(id));
        }
        applyLayoutAndFilter(data, filterType, nextExpanded);
        return nextExpanded;
      });
    } catch (err: any) {
      console.error('Fetch graph error:', err);
    }
  };

  // Trigger scan on folder path
  const handleScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!targetPath || !targetPath.trim()) {
      setStatusText('Please select/enter a path');
      return;
    }
    setIsScanning(true);
    setStatusText('Scanning Codebase...');
    try {
      const res = await fetch('http://localhost:3001/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetPath || undefined })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setStatusText('Scan Completed');
        setExpandedNodeIds(new Set()); // Reset expanded nodes on new scans
        fetchGraph();
      } else {
        setStatusText(data.error || 'Scan Failed');
      }
    } catch (err: any) {
      setStatusText('Connection Error');
      console.error(err);
    } finally {
      setIsScanning(false);
    }
  };

  // Spawns native folder browse dialog on backend
  const handleBrowse = async () => {
    setStatusText('Opening File Picker...');
    try {
      const res = await fetch('http://localhost:3001/api/browse');
      const data = await res.json();
      if (data.status === 'success' && data.path) {
        setTargetPath(data.path);
        setStatusText('Folder selected');
      } else if (data.status === 'canceled') {
        setStatusText('Browse canceled');
      } else {
        setStatusText('Browse failed');
      }
    } catch (err) {
      console.error('Failed to browse folders:', err);
      setStatusText('Browser connection failed');
    }
  };

  // Toggle expansion of a node
  const handleToggleExpand = (nodeId: string) => {
    setExpandedNodeIds(prevExpanded => {
      const nextExpanded = new Set(prevExpanded);
      if (nextExpanded.has(nodeId)) {
        nextExpanded.delete(nodeId);
      } else {
        nextExpanded.add(nodeId);
      }
      if (rawData) {
        applyLayoutAndFilter(rawData, filterType, nextExpanded);
      }
      return nextExpanded;
    });
  };

  const handleExpandAll = () => {
    if (!rawData) return;
    const allIds = new Set(rawData.nodes.map(n => n.id));
    setExpandedNodeIds(allIds);
    applyLayoutAndFilter(rawData, filterType, allIds);
  };

  const handleCollapseAll = () => {
    if (!rawData) return;
    const starting = new Set(getStartingNodes(rawData.nodes, rawData.edges));
    setExpandedNodeIds(starting);
    applyLayoutAndFilter(rawData, filterType, starting);
  };

  // Perform initial scan on component mount & keep references fresh for polling
  const fetchGraphRef = React.useRef(fetchGraph);
  fetchGraphRef.current = fetchGraph;

  useEffect(() => {
    // Check if the backend already has an active watched project
    const checkActiveStatus = async () => {
      try {
        const res = await fetch('http://localhost:3001/api/status');
        const data = await res.json();
        if (data.watchedPath) {
          setTargetPath(data.watchedPath);
          setStatusText('Loading Active Graph...');
          fetchGraph();
        }
      } catch (err) {
        console.error('Failed to check backend status:', err);
      }
    };
    
    checkActiveStatus();

    // Poll every 3 seconds for watcher updates without stale closures
    const interval = setInterval(() => {
      fetchGraphRef.current();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Set selected node details panel
  const onNodeClick = (_event: any, node: any) => {
    if (rawData) {
      const found = rawData.nodes.find(n => n.id === node.id);
      if (found) {
        setSelectedNode(found);
      }
    }
  };

  // Layout calculations & layer assignments
  const applyLayoutAndFilter = (data: GraphData, typeFilter: typeof filterType, currentExpanded: Set<string>) => {
    // 1. Filter Nodes by Type
    let candidateNodes = data.nodes;
    if (typeFilter === 'FRONTEND') {
      candidateNodes = data.nodes.filter(n => ['Page', 'Component', 'Api'].includes(n.type));
    } else if (typeFilter === 'BACKEND') {
      candidateNodes = data.nodes.filter(n => ['Api', 'Controller', 'Service', 'Repository', 'Function', 'Table'].includes(n.type));
    } else if (typeFilter === 'DATABASE') {
      candidateNodes = data.nodes.filter(n => ['Database', 'Table'].includes(n.type));
    } else if (typeFilter === 'AGENT') {
      candidateNodes = data.nodes.filter(n => ['Agent', 'Tool', 'Table'].includes(n.type));
    } else if (typeFilter === 'FEATURE') {
      candidateNodes = data.nodes.filter(n => n.type === 'Feature' || ['Page', 'Api', 'Table'].includes(n.type));
    }

    const candidateNodeIds = new Set(candidateNodes.map(n => n.id));
    const candidateEdges = data.edges.filter(e => candidateNodeIds.has(e.source) && candidateNodeIds.has(e.target));

    // Calculate starting nodes among the candidate nodes
    let starting = getStartingNodes(candidateNodes, candidateEdges);
    if (starting.length === 0 && candidateNodes.length > 0) {
      starting = [candidateNodes[0].id];
    }

    // Compute rendered nodes: expanded nodes + starting nodes + any node directly connected to an expanded/starting node
    const expandedOrStarting = new Set([...Array.from(currentExpanded), ...starting]);

    const neighborIds = new Set<string>();
    candidateEdges.forEach(e => {
      if (expandedOrStarting.has(e.source)) {
        neighborIds.add(e.target);
      }
      if (expandedOrStarting.has(e.target)) {
        neighborIds.add(e.source);
      }
    });

    // Final list of nodes to render
    const filteredNodes = candidateNodes.filter(n => 
      expandedOrStarting.has(n.id) || neighborIds.has(n.id)
    );
    const renderedNodeIds = new Set(filteredNodes.map(n => n.id));

    // Filter edges to only connect nodes that are actually rendered
    const filteredEdges = candidateEdges.filter(e => 
      renderedNodeIds.has(e.source) && renderedNodeIds.has(e.target)
    );

    // 2. Compute Node Degrees for Core Node detection
    const degrees: Record<string, number> = {};
    filteredNodes.forEach(node => { degrees[node.id] = 0; });
    filteredEdges.forEach(edge => {
      if (degrees[edge.source] !== undefined) degrees[edge.source]++;
      if (degrees[edge.target] !== undefined) degrees[edge.target]++;
    });

    // We will do a functional state update to compare against the absolute latest nodes in state
    setNodes((prevNodes: any[]) => {
      const currentNodesMap = new Map(prevNodes.map(n => [n.id, n]));
      const hasSameNodes = filteredNodes.length === prevNodes.length && 
                           filteredNodes.every(n => currentNodesMap.has(n.id));

      if (hasSameNodes && prevNodes.length > 0) {
        // Node IDs have not changed! Merge incoming updates but preserve coordinates (dragged states)
        return prevNodes.map(currentNode => {
          const freshNode = filteredNodes.find(n => n.id === currentNode.id);
          if (!freshNode) return currentNode;
          return {
            ...currentNode,
            data: {
              label: freshNode.label,
              path: freshNode.path,
              properties: freshNode.properties,
              isExpanded: currentExpanded.has(freshNode.id),
              canExpand: candidateEdges.some(e => 
                (e.source === freshNode.id && !renderedNodeIds.has(e.target)) || 
                (e.target === freshNode.id && !renderedNodeIds.has(e.source))
              )
            }
          };
        });
      }

      // 4. Force-directed layout positioning (seed initial coordinates)
      const positions: Record<string, { x: number; y: number }> = {};
      const numNodes = filteredNodes.length;

      filteredNodes.forEach((node, i) => {
        const deg = degrees[node.id] || 0;
        const angle = (i / (numNodes || 1)) * 2 * Math.PI;
        
        const existingNode = currentNodesMap.get(node.id);
        if (existingNode) {
          // If node already exists, preserve its current coordinates as seed
          positions[node.id] = { x: existingNode.position.x, y: existingNode.position.y };
        } else {
          // Seed new nodes close to their connected parent/expanded node
          const connectedEdge = filteredEdges.find(e => e.source === node.id || e.target === node.id);
          let parentPos = null;
          if (connectedEdge) {
            const parentId = connectedEdge.source === node.id ? connectedEdge.target : connectedEdge.source;
            const parentNode = currentNodesMap.get(parentId);
            if (parentNode) {
              parentPos = parentNode.position;
            }
          }

          if (parentPos) {
            positions[node.id] = {
              x: parentPos.x + (Math.random() - 0.5) * 120,
              y: parentPos.y + (Math.random() - 0.5) * 120
            };
          } else {
            if (deg >= 2) {
              positions[node.id] = {
                x: 600 + Math.cos(angle) * 120 + (Math.random() - 0.5) * 50,
                y: 400 + Math.sin(angle) * 120 + (Math.random() - 0.5) * 50
              };
            } else {
              positions[node.id] = {
                x: 600 + Math.cos(angle) * 500 + (Math.random() - 0.5) * 100,
                y: 400 + Math.sin(angle) * 500 + (Math.random() - 0.5) * 100
              };
            }
          }
        }
      });

      // Run deterministic force-directed simulation
      const k = 220; // Ideal distance
      const gravityStrength = 0.08;
      const iterations = 80;

      for (let iter = 0; iter < iterations; iter++) {
        const fx: Record<string, number> = {};
        const fy: Record<string, number> = {};
        filteredNodes.forEach(n => { fx[n.id] = 0; fy[n.id] = 0; });

        // Repulsion force
        for (let i = 0; i < numNodes; i++) {
          const u = filteredNodes[i];
          for (let j = i + 1; j < numNodes; j++) {
            const v = filteredNodes[j];
            const dx = positions[u.id].x - positions[v.id].x;
            const dy = positions[u.id].y - positions[v.id].y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;

            const force = (k * k) / dist;
            const xForce = (dx / dist) * force;
            const yForce = (dy / dist) * force;

            fx[u.id] += xForce;
            fy[u.id] += yForce;
            fx[v.id] -= xForce;
            fy[v.id] -= yForce;
          }
        }

        // Attraction force
        filteredEdges.forEach(edge => {
          const u = edge.source;
          const v = edge.target;
          if (!positions[u] || !positions[v]) return;
          const dx = positions[u].x - positions[v].x;
          const dy = positions[u].y - positions[v].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;

          const force = (dist * dist) / k;
          const xForce = (dx / dist) * force;
          const yForce = (dy / dist) * force;

          fx[u] -= xForce;
          fy[u] -= yForce;
          fx[v] += xForce;
          fy[v] += yForce;
        });

        // Gravity pulling core nodes stronger to center (600, 400)
        filteredNodes.forEach(node => {
          const deg = degrees[node.id] || 0;
          const dx = 600 - positions[node.id].x;
          const dy = 400 - positions[node.id].y;

          const pull = deg >= 2 ? gravityStrength * 2.5 : gravityStrength * 0.3;
          fx[node.id] += dx * pull;
          fy[node.id] += dy * pull;
        });

        // Update positions with damping and screen bounds
        const damping = 0.85;
        filteredNodes.forEach(node => {
          const limit = 40;
          const moveX = Math.max(-limit, Math.min(limit, fx[node.id]));
          const moveY = Math.max(-limit, Math.min(limit, fy[node.id]));

          positions[node.id].x += moveX * damping;
          positions[node.id].y += moveY * damping;

          positions[node.id].x = Math.max(50, Math.min(1800, positions[node.id].x));
          positions[node.id].y = Math.max(50, Math.min(1800, positions[node.id].y));
        });
      }

      // Map to React Flow Nodes
      return filteredNodes.map(node => {
        const pos = positions[node.id] || { x: 500, y: 500 };
        return {
          id: node.id,
          type: node.type,
          position: { x: pos.x, y: pos.y },
          data: {
            label: node.label,
            path: node.path,
            properties: node.properties,
            isExpanded: currentExpanded.has(node.id),
            canExpand: candidateEdges.some(e => 
              (e.source === node.id && !renderedNodeIds.has(e.target)) || 
              (e.target === node.id && !renderedNodeIds.has(e.source))
            )
          }
        };
      });
    });

    // 5. Map edges to React Flow structures with direct straight connections
    const reactFlowEdges = filteredEdges.map((edge, idx) => {
      let strokeColor = '#3B82F6'; // Default Blue
      let animated = false;

      if (edge.type === 'Calls') {
        strokeColor = '#10B981'; // Green
        animated = true;
      } else if (edge.type === 'Queries') {
        strokeColor = '#F97316'; // Orange
        animated = true;
      } else if (edge.type === 'Navigates') {
        strokeColor = '#3B82F6';
      } else if (edge.type === 'Contains') {
        strokeColor = '#8B5CF6'; // Purple
      } else if (edge.type === 'Triggers') {
        strokeColor = '#D946EF'; // Pink/Magenta
        animated = true;
      } else if (edge.type === 'DependsOn') {
        strokeColor = '#84CC16'; // Lime
      }

      return {
        id: `e-${idx}`,
        source: edge.source,
        target: edge.target,
        type: 'straight', // Direct connected line as requested
        animated,
        label: edge.properties?.operation || '',
        style: { stroke: strokeColor },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 15,
          height: 15
        }
      };
    });

    setEdges(reactFlowEdges);
  };

  // Re-run filter maps when filter type changes
  const changeFilter = (type: typeof filterType) => {
    setFilterType(type);
    if (rawData) {
      applyLayoutAndFilter(rawData, type, expandedNodeIds);
    }
  };

  // Stats computation
  const stats = useMemo(() => {
    if (!rawData) return { pages: 0, apis: 0, dbs: 0, agents: 0, features: 0 };
    return {
      pages: rawData.nodes.filter(n => n.type === 'Page').length,
      apis: rawData.nodes.filter(n => n.type === 'Api').length,
      dbs: rawData.nodes.filter(n => n.type === 'Table').length,
      agents: rawData.nodes.filter(n => n.type === 'Agent').length,
      features: rawData.nodes.filter(n => n.type === 'Feature').length
    };
  }, [rawData]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw' }}>
      
      {/* Top Header */}
      <header className="glass" style={{
        height: '64px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        borderBottom: '1px solid var(--border-color)',
        zIndex: 10
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Zap color="#A855F7" size={24} style={{ filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.5))' }} />
          <span style={{ fontSize: '18px', fontWeight: 700, letterSpacing: '-0.5px' }}>
            <span style={{ color: '#A855F7', fontSize: '12px', fontWeight: 500 }}>GUI MAPPER</span>
          </span>
        </div>

        {/* Scan Input Box */}
        <form onSubmit={handleScan} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            padding: '4px 10px',
            width: '320px'
          }}>
            <Folder size={16} color="var(--text-muted)" style={{ marginRight: '8px' }} />
            <input 
              type="text"
              placeholder="Enter local folder path..."
              value={targetPath}
              onChange={(e) => setTargetPath(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fff',
                fontSize: '13px',
                outline: 'none',
                width: '100%'
              }}
            />
          </div>
          <button 
            type="button"
            className="glass"
            onClick={handleBrowse}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              background: 'rgba(255,255,255,0.05)',
              color: '#fff',
              border: '1px solid var(--border-color)',
              transition: 'background 0.2s'
            }}
          >
            Browse...
          </button>
          <button 
            type="submit"
            className="glass"
            disabled={isScanning}
            style={{
              padding: '6px 14px',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: isScanning ? 'rgba(255,255,255,0.05)' : 'rgba(168,85,247,0.2)',
              color: '#fff',
              border: '1px solid rgba(168,85,247,0.4)',
              transition: 'background 0.2s'
            }}
          >
            <RefreshCw size={14} className={isScanning ? 'pulse-node' : ''} />
            {isScanning ? 'Scanning...' : 'Scan'}
          </button>
        </form>

        {/* Tech Stack Info / Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {rawData && concatenatedTechStack && (
            <div className="glass" style={{
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 600,
              border: '1px solid rgba(168, 85, 247, 0.3)',
              background: 'rgba(168, 85, 247, 0.08)',
              color: '#D8B4FE',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <Sparkles size={11} />
              <span>{concatenatedTechStack}</span>
            </div>
          )}
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Status:</span>
            <span style={{
              fontSize: '11px',
              background: 'rgba(255, 255, 255, 0.05)',
              padding: '3px 8px',
              borderRadius: '4px',
              color: statusText.includes('Failed') ? '#EF4444' : '#10B981',
              border: '1px solid rgba(255,255,255,0.05)'
            }}>
              {statusText}
            </span>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="app-container">
        
        {/* Left Sidebar */}
        <aside className="glass" style={{
          width: '260px',
          borderRight: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px',
          overflowY: 'auto'
        }}>
          {/* Section: Project Overview */}
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 12px 0' }}>
              Project Environment
            </h3>
            
            {rawData && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                
                {/* Concatenated Detected Stack Banner */}
                <div style={{ marginBottom: '12px', background: 'rgba(168, 85, 247, 0.08)', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(168, 85, 247, 0.2)' }}>
                  <div style={{ fontSize: '9px', color: '#C084FC', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>
                    Detected Stack
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#fff', lineHeight: 1.3 }}>
                    {concatenatedTechStack || 'Detecting...'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>Languages</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {rawData.techStack.languages.map((l, i) => (
                      <span key={i} style={{ fontSize: '10.5px', background: 'rgba(59, 130, 246, 0.15)', color: '#93C5FD', padding: '2px 6px', borderRadius: '4px', border: '1px solid rgba(59, 130, 246, 0.3)' }}>{l}</span>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>Frameworks</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {rawData.techStack.frameworks.map((f, i) => (
                      <span key={i} style={{ fontSize: '10.5px', background: 'rgba(139, 92, 246, 0.15)', color: '#C084FC', padding: '2px 6px', borderRadius: '4px', border: '1px solid rgba(139, 92, 246, 0.3)' }}>{f}</span>
                    ))}
                  </div>
                </div>

                {rawData.techStack.databases.length > 0 && (
                  <div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>Databases</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {rawData.techStack.databases.map((db, i) => (
                        <span key={i} style={{ fontSize: '10.5px', background: 'rgba(249, 115, 22, 0.15)', color: '#FDBA74', padding: '2px 6px', borderRadius: '4px', border: '1px solid rgba(249, 115, 22, 0.3)' }}>{db}</span>
                      ))}
                    </div>
                  </div>
                )}

                {rawData.techStack.agentFrameworks.length > 0 && (
                  <div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>AI Agents</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {rawData.techStack.agentFrameworks.map((a, i) => (
                        <span key={i} style={{ fontSize: '10.5px', background: 'rgba(217, 70, 239, 0.15)', color: '#F472B6', padding: '2px 6px', borderRadius: '4px', border: '1px solid rgba(217, 70, 239, 0.3)' }}>{a}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section: Filters */}
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 12px 0' }}>
              Architecture Views
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {[
                { type: 'ALL', label: 'Complete Map', icon: <Compass size={14} /> },
                { type: 'FRONTEND', label: 'Frontend Flow', icon: <Globe size={14} /> },
                { type: 'BACKEND', label: 'Backend Tracing', icon: <Layers size={14} /> },
                { type: 'DATABASE', label: 'Database ERD', icon: <Database size={14} /> },
                { type: 'AGENT', label: 'AI Agent System', icon: <User size={14} /> },
                { type: 'FEATURE', label: 'Feature Scoring', icon: <CheckCircle size={14} /> }
              ].map(item => (
                <button
                  key={item.type}
                  onClick={() => changeFilter(item.type as any)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '13px',
                    fontWeight: filterType === item.type ? 600 : 400,
                    cursor: 'pointer',
                    width: '100%',
                    textAlign: 'left',
                    background: filterType === item.type ? 'rgba(168, 85, 247, 0.15)' : 'transparent',
                    color: filterType === item.type ? '#fff' : 'var(--text-secondary)',
                    borderLeft: filterType === item.type ? '3px solid #A855F7' : 'none',
                    transition: 'all 0.2s'
                  }}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>

            {/* Path-based progressive rendering controls */}
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <button
                onClick={handleExpandAll}
                className="glass"
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#fff',
                  border: '1px solid var(--border-color)',
                  textAlign: 'center'
                }}
              >
                Expand All
              </button>
              <button
                onClick={handleCollapseAll}
                className="glass"
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#fff',
                  border: '1px solid var(--border-color)',
                  textAlign: 'center'
                }}
              >
                Reset Graph
              </button>
            </div>
          </div>

          {/* Section: Project Stats */}
          <div>
            <h3 style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 12px 0' }}>
              Metrics
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Screens / Pages</span>
                <span style={{ fontWeight: 'bold' }}>{stats.pages}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>API Endpoints</span>
                <span style={{ fontWeight: 'bold' }}>{stats.apis}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Database Tables</span>
                <span style={{ fontWeight: 'bold' }}>{stats.dbs}</span>
              </div>
              {stats.agents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Agent Workflows</span>
                  <span style={{ fontWeight: 'bold' }}>{stats.agents}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Features Tracked</span>
                <span style={{ fontWeight: 'bold' }}>{stats.features}</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Central Visualization Canvas */}
        <main style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            onNodeDoubleClick={(_event, node) => handleToggleExpand(node.id)}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.1}
            maxZoom={1.5}
          >
            <Background color="#1e293b" gap={16} size={1} />
            <Controls />
            <MiniMap 
              style={{ background: '#0F131E', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px' }}
              nodeColor={(n) => getNodeColor(n.type || '')}
              maskColor="rgba(0,0,0,0.4)"
            />
          </ReactFlow>

          {/* Prompt banner when graph is empty */}
          {nodes.length === 0 && (
            <div style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              pointerEvents: 'none'
            }}>
              <Layout size={48} color="var(--text-muted)" style={{ marginBottom: '12px', animation: 'pulse-slow 2s infinite' }} />
              <div style={{ fontSize: '15px', color: 'var(--text-secondary)', fontWeight: 500 }}>No Scanned Graph Detected</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Click Browse or enter a local path above and hit Scan to begin tracing.</div>
            </div>
          )}
        </main>

        {/* Right Detail Panel */}
        <aside className="glass" style={{
          width: '320px',
          borderLeft: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px',
          overflowY: 'auto'
        }}>
          {selectedNode ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <span style={{
                  fontSize: '9px',
                  fontWeight: 'bold',
                  background: 'rgba(255,255,255,0.05)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  color: getNodeColor(selectedNode.type),
                  border: `1px solid ${getNodeColor(selectedNode.type)}`
                }}>
                  {selectedNode.type}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedNode.path || 'Virtual'}
                </span>
              </div>

              <h2 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px 0', color: '#fff', textAlign: 'left' }}>
                {selectedNode.label}
              </h2>

              {/* Expansion control button in detail panel */}
              <div style={{ marginBottom: '16px' }}>
                <button
                  onClick={() => handleToggleExpand(selectedNode.id)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: expandedNodeIds.has(selectedNode.id) ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                    color: expandedNodeIds.has(selectedNode.id) ? '#EF4444' : '#10B981',
                    border: expandedNodeIds.has(selectedNode.id) ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(16, 185, 129, 0.3)',
                    transition: 'all 0.2s'
                  }}
                >
                  {expandedNodeIds.has(selectedNode.id) ? 'Collapse Connections' : 'Expand Connections'}
                </button>
              </div>

              {/* Specific rendering for FEATURE Node */}
              {selectedNode.type === 'Feature' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>COMPLETENESS LEVEL</div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: selectedNode.properties?.score === 100 ? 'var(--color-feature)' : '#F59E0B' }}>
                      {selectedNode.properties?.level} ({selectedNode.properties?.score}%)
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '8px' }}>
                      IMPLEMENTATION CHECKLIST
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {(selectedNode.properties?.checklist || []).map((item: string, idx: number) => {
                        const checked = item.includes('implemented') || item.includes('defined') || item.includes('connected');
                        return (
                          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                            <span style={{ color: checked ? 'var(--color-feature)' : '#EF4444' }}>
                              {checked ? '✓' : '✗'}
                            </span>
                            <span style={{ color: checked ? '#fff' : 'var(--text-secondary)' }}>
                              {item}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Specific rendering for Page/Component Wireframe preview */}
              {(selectedNode.type === 'Page' || selectedNode.type === 'Component') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* AST Layout Wireframe */}
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '8px' }}>
                      UI COMPONENT WIREFRAME
                    </div>
                    <div style={{ background: '#090C15', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.03)' }}>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontStyle: 'italic', marginBottom: '8px' }}>
                        Visual block rendering from AST:
                      </div>
                      
                      {/* Simulated Render Wireframe list */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', border: '1px dashed rgba(255,255,255,0.1)', padding: '6px', borderRadius: '4px' }}>
                        <div style={{ fontSize: '10px', background: 'rgba(59, 130, 246, 0.05)', padding: '3px 6px', color: '#93C5FD', textAlign: 'center', borderRadius: '2px' }}>
                          NavBar
                        </div>
                        {(selectedNode.properties?.jsxElements || []).map((el: string, idx: number) => (
                          <div key={idx} style={{ 
                            fontSize: '10px', 
                            background: 'rgba(139, 92, 246, 0.05)', 
                            padding: '6px', 
                            color: '#D8B4FE', 
                            textAlign: 'center', 
                            borderRadius: '3px',
                            border: '1px solid rgba(139, 92, 246, 0.1)'
                          }}>
                            {el}
                          </div>
                        ))}
                        <div style={{ fontSize: '10px', background: 'rgba(255,255,255,0.02)', padding: '3px 6px', color: 'var(--text-muted)', textAlign: 'center', borderRadius: '2px' }}>
                          Footer
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Navigation Targets */}
                  {selectedNode.properties?.navigation && selectedNode.properties.navigation.length > 0 && (
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '6px' }}>
                        NAVIGATION EVENTS
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {selectedNode.properties.navigation.map((n: string, idx: number) => (
                          <span key={idx} style={{ fontSize: '10.5px', background: 'rgba(59, 130, 246, 0.1)', color: '#60A5FA', padding: '2px 6px', borderRadius: '4px' }}>
                            ➔ {n}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* API Calls */}
                  {selectedNode.properties?.apiCalls && selectedNode.properties.apiCalls.length > 0 && (
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '6px' }}>
                        API DEPENDENCIES
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {selectedNode.properties.apiCalls.map((api: any, idx: number) => (
                          <div key={idx} style={{ fontSize: '11px', color: '#10B981', display: 'flex', gap: '6px' }}>
                            <strong>{api.method}</strong>
                            <span style={{ color: 'var(--text-secondary)' }}>{api.url}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Specific rendering for Database Table */}
              {selectedNode.type === 'Table' && (
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '8px' }}>
                    TABLE SCHEMA
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {(selectedNode.properties?.columns || []).map((col: any, idx: number) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                        <span style={{ color: col.isId ? '#FBCFE8' : '#fff', fontWeight: col.isId ? 'bold' : 'normal' }}>
                          {col.isId ? '🔑 ' : ''}{col.name}
                        </span>
                        <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>{col.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Specific rendering for General Node details */}
              {selectedNode.type !== 'Feature' && selectedNode.type !== 'Table' && selectedNode.type !== 'Page' && selectedNode.type !== 'Component' && (
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.5px', marginBottom: '8px' }}>
                    NODE PROPERTIES
                  </div>
                  <pre style={{
                    background: '#090C15',
                    padding: '10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono, monospace',
                    overflowX: 'auto',
                    border: '1px solid rgba(255,255,255,0.03)',
                    color: '#A7F3D0'
                  }}>
                    {JSON.stringify(selectedNode.properties || {}, null, 2)}
                  </pre>
                </div>
              )}

            </div>
          ) : (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', textAlign: 'center' }}>
              <Info size={32} style={{ marginBottom: '12px' }} />
              <div style={{ fontSize: '13px' }}>Select a node in the graph to inspect actual implementation details.</div>
            </div>
          )}
        </aside>

      </div>
    </div>
  );
}

export default App;
