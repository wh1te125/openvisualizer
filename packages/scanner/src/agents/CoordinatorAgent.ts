import { AgentContext, ScanTask } from './AgentContext';
import { BaseAgent } from './BaseAgent';
import { LoaderAgent } from './LoaderAgent';
import { ASTAgent } from './ASTAgent';
import { FrontendAgent } from './FrontendAgent';
import { BackendAgent } from './BackendAgent';
import { DatabaseAgent } from './DatabaseAgent';
import { AgentToolAgent } from './AgentToolAgent';
import { StatusAgent } from './StatusAgent';

export class CoordinatorAgent {
  private context: AgentContext;
  private agents: Record<string, BaseAgent> = {};

  constructor(rootDir: string) {
    this.context = new AgentContext(rootDir);

    // Initialize all specialized agents
    this.agents['LoaderAgent'] = new LoaderAgent('LoaderAgent', this.context);
    this.agents['ASTAgent'] = new ASTAgent('ASTAgent', this.context);
    this.agents['FrontendAgent'] = new FrontendAgent('FrontendAgent', this.context);
    this.agents['BackendAgent'] = new BackendAgent('BackendAgent', this.context);
    this.agents['DatabaseAgent'] = new DatabaseAgent('DatabaseAgent', this.context);
    this.agents['AgentToolAgent'] = new AgentToolAgent('AgentToolAgent', this.context);
    this.agents['StatusAgent'] = new StatusAgent('StatusAgent', this.context);
  }

  public async runScan(): Promise<any> {
    console.log(`[CoordinatorAgent] Starting codebase scan on: ${this.context.rootDir}`);

    // Enqueue initial task
    this.context.enqueue({
      agentName: 'LoaderAgent',
      type: 'Initialize',
      path: ''
    });

    // Recursive execution loop
    let iterations = 0;
    const maxIterations = 5000; // Safeguard against infinite loops

    while (this.context.queue.length > 0 && iterations < maxIterations) {
      iterations++;
      const task = this.context.dequeue()!;
      console.log(`[CoordinatorAgent] Loop ${iterations} | Agent: ${task.agentName} | Task: ${task.type} | Path: ${task.path}`);

      const agent = this.agents[task.agentName];
      if (agent) {
        try {
          await agent.run(task);
        } catch (err: any) {
          console.error(`[CoordinatorAgent] Error running agent ${task.agentName} on task ${task.type}:`, err);
          this.context.errors.push(`Agent ${task.agentName} failed on ${task.path}: ${err.message}`);
        }
      } else {
        console.warn(`[CoordinatorAgent] Unknown agent name: ${task.agentName}`);
      }
    }

    if (iterations >= maxIterations) {
      this.context.errors.push('Scanning aborted: exceeded maximum recursion limit.');
    }

    // Run Cross-Layer Wiring Pass
    this.runWiringPass();

    // Run Status Agent for completeness checklist & scores
    try {
      await this.agents['StatusAgent'].run({
        agentName: 'StatusAgent',
        type: 'EvaluateCompleteness',
        path: ''
      });
    } catch (err: any) {
      this.context.errors.push(`StatusAgent evaluation failed: ${err.message}`);
    }

    console.log(`[CoordinatorAgent] Scan complete. Total files processed: ${this.context.scannedFiles.size}`);
    return this.context.exportGraph();
  }

  /**
   * Connects front-end api calls to backend API definitions,
   * connects backend code queries to DB tables, and links page routes.
   */
  private runWiringPass() {
    console.log('[CoordinatorAgent] Wiring cross-layer dependencies...');
    const nodes = Array.from(this.context.nodes.values());

    // 1. Wire Frontend API calls to Backend API routes
    const apiNodes = nodes.filter(n => n.type === 'Api');
    const feNodes = nodes.filter(n => n.type === 'Page' || n.type === 'Component');

    feNodes.forEach(feNode => {
      const apiCalls = feNode.properties.apiCalls || [];
      apiCalls.forEach((call: { url: string; method: string }) => {
        // Find matching API node in backend
        const matchingApi = apiNodes.find(apiNode => {
          const apiPath = apiNode.properties.path.toLowerCase();
          const callUrl = call.url.toLowerCase();
          
          // Match if path is equivalent, ignoring host or trailing slashes
          // e.g. /api/users matches /users or /api/users
          return apiPath === callUrl || 
                 apiPath.replace(/^\/api/, '') === callUrl || 
                 callUrl.replace(/^\/api/, '') === apiPath ||
                 callUrl.includes(apiPath) ||
                 apiPath.includes(callUrl);
        });

        if (matchingApi) {
          // Edge: UI calls API route
          this.context.addEdge({
            source: feNode.id,
            target: matchingApi.id,
            type: 'Calls'
          });
        }
      });
    });

    // 2. Wire Backend database queries to Table nodes
    const tableNodes = nodes.filter(n => n.type === 'Table');
    const backendCodeNodes = nodes.filter(n => ['Controller', 'Service', 'Repository', 'Function'].includes(n.type));

    backendCodeNodes.forEach(beNode => {
      const dbQueries = beNode.properties.dbQueries || [];
      dbQueries.forEach((q: any) => {
        const queryTable = (typeof q === 'string' ? q : q.table).toLowerCase();
        
        // Find matching table
        const matchingTable = tableNodes.find(tNode => {
          const tName = tNode.label.toLowerCase();
          // Matches User vs users, Product vs products (singular/plural)
          return tName === queryTable || 
                 tName + 's' === queryTable || 
                 queryTable + 's' === tName || 
                 tName.replace(/s$/, '') === queryTable.replace(/s$/, '');
        });

        if (matchingTable) {
          this.context.addEdge({
            source: beNode.id,
            target: matchingTable.id,
            type: 'Queries',
            properties: { operation: q.operation || 'query' }
          });
        }
      });
    });

    // 3. Wire Page Navigation Flows
    const pageNodes = nodes.filter(n => n.type === 'Page');
    pageNodes.forEach(pageNode => {
      const navigations = pageNode.properties.navigation || [];
      navigations.forEach((navPath: string) => {
        // Find page matching nav path
        // e.g. navPath is "/dashboard" -> matches Page ID containing "dashboard"
        const targetPage = pageNodes.find(p => {
          if (p.id === pageNode.id) return false;
          const labelLower = p.label.toLowerCase();
          const pathLower = navPath.toLowerCase().replace(/^\//, '');
          
          return labelLower.includes(pathLower) || pathLower.includes(labelLower);
        });

        if (targetPage) {
          this.context.addEdge({
            source: pageNode.id,
            target: targetPage.id,
            type: 'Navigates'
          });
        }
      });
    });
  }
}
