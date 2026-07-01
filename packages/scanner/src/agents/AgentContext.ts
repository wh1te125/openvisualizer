import * as fs from 'fs';
import * as path from 'path';

export interface GraphNode {
  id: string; // Unique path or URL or ID
  type: 'Page' | 'Component' | 'Api' | 'Controller' | 'Service' | 'Repository' | 'Database' | 'Table' | 'Agent' | 'Tool' | 'Function' | 'File' | 'Feature';
  label: string;
  path: string; // File system path if relative, or virtual path
  properties: Record<string, any>;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: 'Imports' | 'Calls' | 'Uses' | 'Navigates' | 'Queries' | 'DependsOn' | 'Contains' | 'Triggers';
  properties?: Record<string, any>;
}

export interface ScanTask {
  agentName: string;
  type: string;
  path: string;
  payload?: any;
}

export interface TechStack {
  languages: string[];
  frameworks: string[];
  databases: string[];
  agentFrameworks: string[];
}

export class AgentContext {
  public rootDir: string = '';
  public queue: ScanTask[] = [];
  public nodes: Map<string, GraphNode> = new Map();
  public edges: GraphEdge[] = [];
  public pathAliases: Record<string, string> = {};
  public techStack: TechStack = {
    languages: [],
    frameworks: [],
    databases: [],
    agentFrameworks: []
  };
  public scannedFiles: Set<string> = new Set();
  public errors: string[] = [];

  constructor(rootDir: string) {
    this.rootDir = rootDir;
  }

  // Getters / helpers
  public enqueue(task: ScanTask) {
    // Avoid duplicate tasks in queue
    const exists = this.queue.some(
      t => t.agentName === task.agentName && t.type === task.type && t.path === task.path
    );
    if (!exists) {
      this.queue.push(task);
    }
  }

  public dequeue(): ScanTask | undefined {
    return this.queue.shift();
  }

  public hasScanned(filePath: string): boolean {
    return this.scannedFiles.has(filePath);
  }

  public markScanned(filePath: string) {
    this.scannedFiles.add(filePath);
  }

  public addNode(node: GraphNode) {
    if (this.nodes.has(node.id)) {
      // Merge properties if node already exists
      const existing = this.nodes.get(node.id)!;
      existing.properties = { ...existing.properties, ...node.properties };
      if (node.label && node.label !== existing.label) {
        existing.label = node.label;
      }
    } else {
      this.nodes.set(node.id, node);
    }
  }

  public addEdge(edge: GraphEdge) {
    const exists = this.edges.some(
      e => e.source === edge.source && e.target === edge.target && e.type === edge.type
    );
    if (!exists) {
      this.edges.push(edge);
    }
  }

  public addLanguage(lang: string) {
    if (!this.techStack.languages.includes(lang)) {
      this.techStack.languages.push(lang);
    }
  }

  public addFramework(fw: string) {
    if (!this.techStack.frameworks.includes(fw)) {
      this.techStack.frameworks.push(fw);
    }
  }

  public addDatabase(db: string) {
    if (!this.techStack.databases.includes(db)) {
      this.techStack.databases.push(db);
    }
  }

  public addAgentFramework(afw: string) {
    if (!this.techStack.agentFrameworks.includes(afw)) {
      this.techStack.agentFrameworks.push(afw);
    }
  }

  public exportGraph() {
    return {
      techStack: this.techStack,
      nodes: Array.from(this.nodes.values()),
      edges: this.edges,
      scannedCount: this.scannedFiles.size,
      errors: this.errors
    };
  }
}
