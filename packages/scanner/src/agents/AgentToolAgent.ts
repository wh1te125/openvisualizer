import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { ScanTask } from './AgentContext';

export class AgentToolAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    const relativePath = task.path;
    const parsed = task.payload;

    if (!parsed) return;

    const fileId = relativePath.replace(/\\/g, '/');

    // 1. Process CrewAI / Custom Agents
    if (parsed.agents && parsed.agents.length > 0) {
      parsed.agents.forEach((agent: any) => {
        const agentNodeId = `Agent:${agent.name}`;
        
        this.context.addNode({
          id: agentNodeId,
          type: 'Agent',
          label: `Agent (${agent.name})`,
          path: fileId,
          properties: {
            role: agent.role,
            goal: agent.goal,
            backstory: agent.backstory
          }
        });

        // Link File to Agent
        this.context.addEdge({
          source: fileId,
          target: agentNodeId,
          type: 'Contains'
        });
      });
    }

    // 2. Process Tools
    if (parsed.tools && parsed.tools.length > 0) {
      parsed.tools.forEach((tool: any) => {
        const toolNodeId = `Tool:${tool.name}`;

        this.context.addNode({
          id: toolNodeId,
          type: 'Tool',
          label: `Tool (${tool.name})`,
          path: fileId,
          properties: {
            name: tool.name,
            description: tool.description || 'Custom Agent Tool'
          }
        });

        // Link File to Tool
        this.context.addEdge({
          source: fileId,
          target: toolNodeId,
          type: 'Contains'
        });
      });
    }

    // 3. Process LangGraph / Workflow Nodes and Edges
    if (parsed.workflows) {
      const { nodes, edges } = parsed.workflows;

      nodes.forEach((nodeName: string) => {
        const workflowNodeId = `AgentNode:${nodeName}`;

        this.context.addNode({
          id: workflowNodeId,
          type: 'Agent',
          label: `Node: ${nodeName}`,
          path: fileId,
          properties: {
            nodeName: nodeName,
            isWorkflowStep: true
          }
        });

        this.context.addEdge({
          source: fileId,
          target: workflowNodeId,
          type: 'Contains'
        });
      });

      edges.forEach((edge: { source: string; target: string }) => {
        const sourceId = `AgentNode:${edge.source}`;
        const targetId = `AgentNode:${edge.target}`;

        this.context.addEdge({
          source: sourceId,
          target: targetId,
          type: 'Triggers'
        });
      });
    }
  }
}
