import { AgentContext, ScanTask } from './AgentContext';

export abstract class BaseAgent {
  public name: string;
  protected context: AgentContext;

  constructor(name: string, context: AgentContext) {
    this.name = name;
    this.context = context;
  }

  /**
   * Run the specific task assigned to this agent.
   */
  public abstract run(task: ScanTask): Promise<void>;
}
