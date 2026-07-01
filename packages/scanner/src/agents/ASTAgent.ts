import * as fs from 'fs';
import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { ScanTask } from './AgentContext';
import { parseJsCode } from '../parser/jsParser';
import { parsePythonCode, parseDartCode } from '../parser/patternParser';

export class ASTAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    const relativePath = task.path;
    const fullPath = path.join(this.context.rootDir, relativePath);

    if (this.context.hasScanned(relativePath)) {
      return;
    }
    this.context.markScanned(relativePath);

    if (!fs.existsSync(fullPath)) {
      return;
    }

    try {
      const code = fs.readFileSync(fullPath, 'utf8');
      const ext = path.extname(relativePath);

      // Create a default file node if not already present
      this.context.addNode({
        id: relativePath,
        type: 'File',
        label: path.basename(relativePath),
        path: relativePath,
        properties: { extension: ext }
      });

      if (['.js', '.jsx', '.ts', '.tsx'].includes(ext)) {
        const parsed = parseJsCode(code);
        this.processImports(relativePath, parsed.imports);

        // Does it look like frontend code? (Contains JSX elements, React hooks, or is in frontend directories)
        const isFrontend = parsed.jsxElements.length > 0 || 
                           parsed.navigation.length > 0 || 
                           relativePath.includes('components') || 
                           relativePath.includes('pages') || 
                           relativePath.includes('app/') ||
                           parsed.imports.some(imp => imp.source.includes('react') || imp.source.includes('next'));

        if (isFrontend) {
          this.context.enqueue({
            agentName: 'FrontendAgent',
            type: 'AnalyzeFrontend',
            path: relativePath,
            payload: parsed
          });
        }

        // Does it look like backend code? (Contains routing, controllers, services, database queries, OR is in server/api dirs)
        const isBackend = parsed.routes.length > 0 || 
                          parsed.dbQueries.length > 0 || 
                          relativePath.includes('server') || 
                          relativePath.includes('backend') || 
                          relativePath.includes('service') || 
                          relativePath.includes('controller') || 
                          relativePath.includes('repository') ||
                          parsed.classes.some(c => c.decorators.includes('Controller') || c.decorators.includes('Injectable'));

        if (isBackend) {
          this.context.enqueue({
            agentName: 'BackendAgent',
            type: 'AnalyzeBackend',
            path: relativePath,
            payload: parsed
          });
        }

      } else if (ext === '.py') {
        const parsed = parsePythonCode(code);
        this.processImports(relativePath, parsed.imports);

        // Does it contain web router / API definitions or ORM queries?
        const isBackend = parsed.routes.length > 0 || 
                          parsed.dbQueries.length > 0 ||
                          relativePath.includes('api') || 
                          relativePath.includes('server') || 
                          relativePath.includes('controller') ||
                          relativePath.includes('views') || 
                          relativePath.includes('models');

        if (isBackend) {
          this.context.enqueue({
            agentName: 'BackendAgent',
            type: 'AnalyzeBackend',
            path: relativePath,
            payload: parsed
          });
        }

        // Does it contain LangGraph or CrewAI agent definitions?
        const isAgentSystem = parsed.agents.length > 0 || 
                              parsed.tools.length > 0 || 
                              parsed.workflows.nodes.length > 0 ||
                              parsed.imports.some(imp => imp.includes('langgraph') || imp.includes('crewai') || imp.includes('autogen'));

        if (isAgentSystem) {
          this.context.enqueue({
            agentName: 'AgentToolAgent',
            type: 'AnalyzeAgents',
            path: relativePath,
            payload: parsed
          });
        }

      } else if (ext === '.dart') {
        const parsed = parseDartCode(code);
        this.processImports(relativePath, parsed.imports);

        // Mobile/Flutter frontend analysis
        if (parsed.widgets.length > 0 || parsed.navigation.length > 0 || relativePath.includes('lib/')) {
          this.context.enqueue({
            agentName: 'FrontendAgent',
            type: 'AnalyzeFrontend',
            path: relativePath,
            payload: {
              jsxElements: parsed.widgets,
              navigation: parsed.navigation,
              apiCalls: parsed.apiCalls.map(url => ({ url, method: 'GET' })), // Guessing GET for flutter requests
              imports: parsed.imports.map(imp => ({ source: imp, specifiers: [] }))
            }
          });
        }

        if (parsed.databases.length > 0) {
          this.context.enqueue({
            agentName: 'DatabaseAgent',
            type: 'AnalyzeDatabase',
            path: relativePath,
            payload: {
              type: 'SQLite',
              tables: parsed.databases
            }
          });
        }

      } else if (ext === '.prisma') {
        this.context.enqueue({
          agentName: 'DatabaseAgent',
          type: 'AnalyzePrisma',
          path: relativePath,
          payload: { code }
        });
      } else if (ext === '.sql') {
        this.context.enqueue({
          agentName: 'DatabaseAgent',
          type: 'AnalyzeSQL',
          path: relativePath,
          payload: { code }
        });
      }

    } catch (err: any) {
      this.context.errors.push(`Error building AST for ${relativePath}: ${err.message}`);
    }
  }

  /**
   * Helper to resolve local imports and create IMPORTS/DEPENDS_ON edges
   */
  private processImports(filePath: string, imports: any[]) {
    const fileDir = path.dirname(filePath);

    imports.forEach(imp => {
      let importSrc = imp.source || imp;
      let isLocal = importSrc.startsWith('.');
      let resolvedAbs = '';

      // Check path aliases (e.g. @/components/Avatar -> src/components/Avatar)
      for (const alias in this.context.pathAliases) {
        if (importSrc.startsWith(alias)) {
          const targetPath = this.context.pathAliases[alias];
          importSrc = importSrc.replace(alias, targetPath);
          resolvedAbs = path.resolve(this.context.rootDir, importSrc);
          isLocal = true;
          break;
        }
      }

      if (isLocal) {
        if (!resolvedAbs) {
          resolvedAbs = path.resolve(path.join(this.context.rootDir, fileDir), importSrc);
        }
        const resolvedRel = path.relative(this.context.rootDir, resolvedAbs);

        // Match extensions
        const possibleExtensions = ['.ts', '.tsx', '.js', '.jsx', '.py', '.dart'];
        let matchedPath: string | null = null;

        if (fs.existsSync(resolvedAbs) && fs.statSync(resolvedAbs).isFile()) {
          matchedPath = resolvedRel;
        } else {
          // Try adding extensions
          for (const ext of possibleExtensions) {
            const pathWithExt = resolvedAbs + ext;
            if (fs.existsSync(pathWithExt)) {
              matchedPath = path.relative(this.context.rootDir, pathWithExt);
              break;
            }
          }

          // Try index files (e.g. import './components' -> './components/index.tsx')
          if (!matchedPath) {
            for (const ext of possibleExtensions) {
              const pathWithIndex = path.join(resolvedAbs, 'index' + ext);
              if (fs.existsSync(pathWithIndex)) {
                matchedPath = path.relative(this.context.rootDir, pathWithIndex);
                break;
              }
            }
          }
        }

        if (matchedPath) {
          // Create import edge: File A -> Imports -> File B
          // Standardize windows slashes to forward slashes for graphs
          const source = filePath.replace(/\\/g, '/');
          const target = matchedPath.replace(/\\/g, '/');
          
          this.context.addEdge({
            source,
            target,
            type: 'Imports'
          });
        }
      }
    });
  }
}
