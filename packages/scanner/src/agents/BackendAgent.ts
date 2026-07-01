import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { ScanTask, GraphNode } from './AgentContext';

export class BackendAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    const relativePath = task.path;
    const parsed = task.payload;

    if (!parsed) return;

    const fileId = relativePath.replace(/\\/g, '/');
    const baseName = path.basename(relativePath, path.extname(relativePath));

    // 1. Process Controllers / Services / Repositories classes
    if (parsed.classes && parsed.classes.length > 0) {
      parsed.classes.forEach((cls: any) => {
        // Determine type of class
        let nodeType: GraphNode['type'] = 'Service';
        if (cls.name.toLowerCase().includes('controller') || cls.decorators.includes('Controller')) {
          nodeType = 'Controller';
        } else if (cls.name.toLowerCase().includes('repository') || cls.name.toLowerCase().includes('dao')) {
          nodeType = 'Repository';
        }

        const classNodeId = `${fileId}::${cls.name}`;
        
        this.context.addNode({
          id: classNodeId,
          type: nodeType,
          label: cls.name,
          path: fileId,
          properties: {
            methods: cls.methods || [],
            baseClass: cls.baseClass,
            decorators: cls.decorators || [],
            dbQueries: parsed.dbQueries || []
          }
        });

        // Edge: File -> Contains -> Class
        this.context.addEdge({
          source: fileId,
          target: classNodeId,
          type: 'Contains'
        });
      });
    }

    // 2. Process stand-alone backend functions
    if (parsed.functions && parsed.functions.length > 0) {
      parsed.functions.forEach((fn: any) => {
        const fnNodeId = `${fileId}::${fn.name}`;
        this.context.addNode({
          id: fnNodeId,
          type: 'Function',
          label: `${fn.name}()`,
          path: fileId,
          properties: {
            calls: fn.calls || [],
            dbQueries: parsed.dbQueries || []
          }
        });

        this.context.addEdge({
          source: fileId,
          target: fnNodeId,
          type: 'Contains'
        });
      });
    }

    // 3. Process API Routes (Express, FastAPI, NestJS)
    if (parsed.routes && parsed.routes.length > 0) {
      parsed.routes.forEach((route: any) => {
        // Unique API ID e.g. API:GET:/api/users
        const apiNodeId = `API:${route.method}:${route.path}`;

        this.context.addNode({
          id: apiNodeId,
          type: 'Api',
          label: `${route.method} ${route.path}`,
          path: fileId,
          properties: {
            path: route.path,
            method: route.method,
            handler: route.handler
          }
        });

        // Edge: File defines API
        this.context.addEdge({
          source: fileId,
          target: apiNodeId,
          type: 'Contains'
        });

        // If route has a matching handler class/function in same file, link it
        if (route.handler && route.handler !== 'inline') {
          // Check if we can find the handler class/method
          const targetHandlerId = `${fileId}::${route.handler}`;
          this.context.addEdge({
            source: apiNodeId,
            target: targetHandlerId,
            type: 'Calls'
          });
        }
      });
    }

    // 4. Trace dependencies if we have imports and calls
    // For example, if a controller file imports a service class and calls its method,
    // we can draw a Calls edge between the controller class and the service class.
    if (parsed.imports && parsed.classes) {
      parsed.classes.forEach((cls: any) => {
        const classNodeId = `${fileId}::${cls.name}`;

        // Look for imports that match standard service naming conventions
        parsed.imports.forEach((imp: any) => {
          imp.specifiers.forEach((spec: string) => {
            if (spec.toLowerCase().includes('service') || spec.toLowerCase().includes('repository')) {
              // Try to find if this class has been scanned
              // Find matching imported file path
              const fileDir = path.dirname(relativePath);
              if (imp.source.startsWith('.')) {
                const resolvedAbs = path.resolve(path.join(this.context.rootDir, fileDir), imp.source);
                const possibleExts = ['.ts', '.js', '.py'];
                let matchedRel: string | null = null;
                for (const ext of possibleExts) {
                  if (fsExists(resolvedAbs + ext)) {
                    matchedRel = path.relative(this.context.rootDir, resolvedAbs + ext).replace(/\\/g, '/');
                    break;
                  }
                }

                if (matchedRel) {
                  const targetClassNodeId = `${matchedRel}::${spec}`;
                  // We add a Calls edge from this Class to the imported Class
                  this.context.addEdge({
                    source: classNodeId,
                    target: targetClassNodeId,
                    type: 'Calls'
                  });
                }
              }
            }
          });
        });
      });
    }
  }
}

import * as fs from 'fs';
function fsExists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}
