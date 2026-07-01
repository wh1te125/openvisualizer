import { BaseAgent } from './BaseAgent';
import { ScanTask, GraphNode } from './AgentContext';

export class StatusAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    console.log('[StatusAgent] Running feature completeness analysis...');

    // 1. Get all nodes
    const nodes = Array.from(this.context.nodes.values());

    // 2. Identify potential features by analyzing keywords (e.g. User, Profile, Auth, Product, Order)
    const keywords = new Set<string>();
    
    nodes.forEach(node => {
      // Extract root feature names from labels or paths
      // e.g. "UserProfilePage" -> "UserProfile" or "Profile"
      // e.g. "/api/users" -> "users"
      let name = node.label;
      if (node.type === 'Api') {
        const pathParts = node.properties.path.split('/');
        name = pathParts.find((p: string) => p && p !== 'api' && p !== 'v1') || node.label;
      }

      // Standardize: remove "Page", "Screen", "Controller", "Service", "Repository"
      let clean = name
        .replace(/(Page|Screen|Controller|Service|Repository|Widget|Table|DB|Agent|Tool)/g, '')
        .replace(/[^a-zA-Z0-9]/g, '');

      if (clean && clean.length > 2) {
        // Capitalize first letter
        clean = clean.charAt(0).toUpperCase() + clean.slice(1);
        keywords.add(clean);
      }
    });

    // 3. For each keyword, inspect matching components across layers
    keywords.forEach(featName => {
      // Find all nodes related to this feature
      const relatedNodes = nodes.filter(node => {
        const idLower = node.id.toLowerCase();
        const labelLower = node.label.toLowerCase();
        const featLower = featName.toLowerCase();
        return idLower.includes(featLower) || labelLower.includes(featLower);
      });

      if (relatedNodes.length < 2) return; // Skip if it's too minor to count as a feature

      // Check completeness criteria
      const hasUI = relatedNodes.some(n => n.type === 'Page' || n.type === 'Component');
      const hasAPI = relatedNodes.some(n => n.type === 'Api');
      const hasService = relatedNodes.some(n => n.type === 'Service' || n.type === 'Controller' || n.type === 'Function');
      const hasDB = relatedNodes.some(n => n.type === 'Table');

      // Calculate completeness score
      let score = 0;
      const checklist: string[] = [];

      if (hasUI) {
        score += 25;
        checklist.push('UI Screen / Components implemented');
      } else {
        checklist.push('UI components missing');
      }

      if (hasAPI) {
        score += 25;
        checklist.push('API endpoint route defined');
      } else {
        checklist.push('API endpoint missing');
      }

      if (hasService) {
        score += 25;
        checklist.push('Controller/Service business logic connected');
      } else {
        checklist.push('Controller/Service business logic missing');
      }

      if (hasDB) {
        score += 25;
        checklist.push('Database table / persistence layer connected');
      } else {
        checklist.push('Database table / persistence layer missing');
      }

      // Determine level
      let level: 'Mock' | 'Partial' | 'Functional' | 'Production Ready' = 'Mock';
      if (score === 100) {
        level = 'Production Ready';
      } else if (score >= 75) {
        level = 'Functional';
      } else if (score >= 50) {
        level = 'Partial';
      } else {
        level = 'Mock';
      }

      // Create a Feature Node
      const featureNodeId = `Feature:${featName}`;
      
      this.context.addNode({
        id: featureNodeId,
        type: 'Feature',
        label: `${featName} Feature`,
        path: '',
        properties: {
          featureName: featName,
          score,
          level,
          checklist,
          nodeCount: relatedNodes.length
        }
      });

      // Link Feature to its components
      relatedNodes.forEach(node => {
        this.context.addEdge({
          source: featureNodeId,
          target: node.id,
          type: 'DependsOn'
        });
      });
    });
  }
}
