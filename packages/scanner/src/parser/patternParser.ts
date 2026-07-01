export interface ParsedPythonResult {
  imports: string[];
  classes: { name: string; baseClass?: string; decorators: string[] }[];
  functions: { name: string; decorators: string[] }[];
  routes: { path: string; method: string; handler: string }[];
  agents: { name: string; role?: string; goal?: string; backstory?: string }[];
  tools: { name: string; description?: string }[];
  workflows: { nodes: string[]; edges: { source: string; target: string }[] };
  dbQueries: string[];
}

export interface ParsedDartResult {
  imports: string[];
  widgets: string[];
  navigation: string[];
  apiCalls: string[];
  databases: string[];
}

export function parsePythonCode(code: string): ParsedPythonResult {
  const result: ParsedPythonResult = {
    imports: [],
    classes: [],
    functions: [],
    routes: [],
    agents: [],
    tools: [],
    workflows: { nodes: [], edges: [] },
    dbQueries: []
  };

  const lines = code.split('\n');

  // Regex definitions
  const importRegex = /^\s*(?:import\s+([a-zA-Z0-9_.,\s]+)|from\s+([a-zA-Z0-9_.]+)\s+import\s+([a-zA-Z0-9_.,*\s()]+))/;
  const classRegex = /^\s*class\s+([a-zA-Z0-9_]+)(?:\(([^)]+)\))?\s*:/;
  const defRegex = /^\s*def\s+([a-zA-Z0-9_]+)\s*\(/;
  const decoratorRegex = /^\s*@([a-zA-Z0-9_.]+)(?:\(([^)]*)\))?/;

  // LangGraph/CrewAI / Agent regex
  const crewAgentRegex = /Agent\s*\(\s*(?:role\s*=\s*['"]([^'"]+)['"]|goal\s*=\s*['"]([^'"]+)['"]|backstory\s*=\s*['"]([^'"]+)['"]|verbose\s*=\s*|allow_delegation\s*=\s*|tools\s*=\s*|llm\s*=\s*|,|\s)+/g;
  const langgraphNodeRegex = /\.add_node\s*\(\s*['"]([^'"]+)['"]\s*,\s*([a-zA-Z0-9_]+)/g;
  const langgraphEdgeRegex = /\.add_edge\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/g;
  
  // FastAPI / Flask / Django route decorators
  // Examples: @app.get("/items"), @router.post("/auth")
  const fastapiRouteRegex = /@(app|router|route)\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i;
  // Flask: @app.route("/items", methods=["GET"])
  const flaskRouteRegex = /@app\.route\s*\(\s*['"]([^'"]+)['"](?:\s*,\s*methods\s*=\s*\[([^\]]+)\])?/i;

  let currentDecorators: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Collect decorators
    const decMatch = line.match(decoratorRegex);
    if (decMatch) {
      currentDecorators.push(decMatch[1]);
      // If it's a Tool decorator
      if (decMatch[1] === 'tool' || decMatch[1] === 'agent_tool') {
        // Look ahead for the function name
        let lookAhead = i + 1;
        while (lookAhead < lines.length && lines[lookAhead].trim() === '') lookAhead++;
        const nextLine = lines[lookAhead] || '';
        const defMatch = nextLine.match(defRegex);
        if (defMatch) {
          result.tools.push({ name: defMatch[1] });
        }
      }
      continue;
    }

    // 2. Imports
    const importMatch = line.match(importRegex);
    if (importMatch) {
      if (importMatch[1]) {
        result.imports.push(...importMatch[1].split(',').map(s => s.trim()));
      } else if (importMatch[2]) {
        result.imports.push(importMatch[2]);
      }
      currentDecorators = [];
      continue;
    }

    // 3. Classes
    const classMatch = line.match(classRegex);
    if (classMatch) {
      result.classes.push({
        name: classMatch[1],
        baseClass: classMatch[2] ? classMatch[2].trim() : undefined,
        decorators: [...currentDecorators]
      });
      currentDecorators = [];
      continue;
    }

    // 4. Functions
    const defMatch = line.match(defRegex);
    if (defMatch) {
      const funcName = defMatch[1];
      result.functions.push({
        name: funcName,
        decorators: [...currentDecorators]
      });

      // Route check via decorators
      currentDecorators.forEach(dec => {
        // e.g. router.get("/path")
        const routeMatch = dec.match(/^(?:app|router|route)\.(get|post|put|delete|patch)$/);
        if (routeMatch) {
          // Find path in actual line
          const decoratorLine = lines[i - currentDecorators.length] || '';
          const pathMatch = decoratorLine.match(/['"]([^'"]+)['"]/);
          if (pathMatch) {
            result.routes.push({
              path: pathMatch[1],
              method: routeMatch[1].toUpperCase(),
              handler: funcName
            });
          }
        }
      });

      currentDecorators = [];
      continue;
    }

    // Database ORM query check
    if (line.includes('.objects.filter') || line.includes('.objects.all') || line.includes('.objects.get')) {
      const dbMatch = line.match(/([a-zA-Z0-9_]+)\.objects\.(filter|all|get|create|update)/);
      if (dbMatch && !result.dbQueries.includes(dbMatch[1])) {
        result.dbQueries.push(dbMatch[1]);
      }
    }
    if (line.includes('db.query(') || line.includes('session.query(')) {
      const ormMatch = line.match(/(?:db|session)\.query\s*\(\s*([a-zA-Z0-9_]+)/);
      if (ormMatch && !result.dbQueries.includes(ormMatch[1])) {
        result.dbQueries.push(ormMatch[1]);
      }
    }

    // Reset decorators if line is not blank and didn't match class/def
    if (line.trim() !== '') {
      currentDecorators = [];
    }
  }

  // Parse LangGraph workflow nodes/edges globally in code
  let nodeMatch;
  while ((nodeMatch = langgraphNodeRegex.exec(code)) !== null) {
    if (!result.workflows.nodes.includes(nodeMatch[1])) {
      result.workflows.nodes.push(nodeMatch[1]);
    }
  }
  let edgeMatch;
  while ((edgeMatch = langgraphEdgeRegex.exec(code)) !== null) {
    result.workflows.edges.push({ source: edgeMatch[1], target: edgeMatch[2] });
  }

  // Parse CrewAI Agent instances globally in code
  const crewMatches = code.matchAll(/Agent\s*\(\s*([\s\S]*?)\)/g);
  for (const m of crewMatches) {
    const body = m[1];
    const roleM = body.match(/role\s*=\s*['"]([^'"]+)['"]/);
    const goalM = body.match(/goal\s*=\s*['"]([^'"]+)['"]/);
    if (roleM) {
      result.agents.push({
        name: roleM[1],
        role: roleM[1],
        goal: goalM ? goalM[1] : undefined
      });
    }
  }

  // FastAPI route regex search on whole file
  let faMatch;
  const faRegexGlobal = /@(app|router|route)\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/gi;
  while ((faMatch = faRegexGlobal.exec(code)) !== null) {
    const method = faMatch[2].toUpperCase();
    const path = faMatch[3];
    // Find handler name by searching for 'def' after match index
    const substring = code.slice(faRegexGlobal.lastIndex);
    const nextDef = substring.match(/^\s*async\s+def\s+([a-zA-Z0-9_]+)|^\s*def\s+([a-zA-Z0-9_]+)/m);
    const handler = nextDef ? (nextDef[1] || nextDef[2]) : 'inline';
    if (!result.routes.some(r => r.path === path && r.method === method)) {
      result.routes.push({ path, method, handler });
    }
  }

  // Django route matching: path('users/', views.user_list)
  const djangoRegex = /path\s*\(\s*['"]([^'"]+)['"]\s*,\s*([a-zA-Z0-9_.]+)/g;
  let djangoMatch;
  while ((djangoMatch = djangoRegex.exec(code)) !== null) {
    const path = djangoMatch[1];
    const handler = djangoMatch[2];
    if (!result.routes.some(r => r.path === path)) {
      result.routes.push({ path, method: 'GET/POST', handler });
    }
  }

  // Flask route matching: @app.route('/items', methods=['GET'])
  const flaskRegex = /@app\.route\s*\(\s*['"]([^'"]+)['"](?:\s*,\s*methods\s*=\s*\[([^\]]+)\])?/gi;
  let flaskMatch;
  while ((flaskMatch = flaskRegex.exec(code)) !== null) {
    const path = flaskMatch[1];
    const methodsRaw = flaskMatch[2];
    const methods = methodsRaw ? methodsRaw.replace(/['"\s]/g, '').split(',') : ['GET'];
    
    const substring = code.slice(flaskRegex.lastIndex);
    const nextDef = substring.match(/^\s*def\s+([a-zA-Z0-9_]+)/m);
    const handler = nextDef ? nextDef[1] : 'inline';
    
    methods.forEach(m => {
      const method = m.toUpperCase();
      if (!result.routes.some(r => r.path === path && r.method === method)) {
        result.routes.push({ path, method, handler });
      }
    });
  }

  return result;
}

export function parseDartCode(code: string): ParsedDartResult {
  const result: ParsedDartResult = {
    imports: [],
    widgets: [],
    navigation: [],
    apiCalls: [],
    databases: []
  };

  const lines = code.split('\n');

  const importRegex = /^\s*import\s+['"]([^'"]+)['"]/;
  const classWidgetRegex = /class\s+([a-zA-Z0-9_]+)\s+extends\s+(StatelessWidget|StatefulWidget|ConsumerWidget)/;
  
  // Navigation
  // Navigator.pushNamed(context, '/details')
  const navNamedRegex = /Navigator\.(?:pushNamed|pushReplacementNamed|popAndPushNamed)\s*\(\s*[a-zA-Z0-9_]+\s*,\s*['"]([^'"]+)['"]/g;
  // GoRouter: context.go('/details') or context.push('/details')
  const gorouterRegex = /context\.(?:go|push|goNamed|pushNamed)\s*\(\s*['"]([^'"]+)['"]/g;

  // API Call: dio.get('/users') or http.get(Uri.parse('/users'))
  const apiCallRegex = /(?:dio|client|http)\.(get|post|put|delete)\s*\(\s*(?:Uri\.parse\s*\(\s*)?['"]([^'"]+)['"]/gi;

  for (const line of lines) {
    // Imports
    const importMatch = line.match(importRegex);
    if (importMatch) {
      result.imports.push(importMatch[1]);
      continue;
    }

    // Widgets
    const widgetMatch = line.match(classWidgetRegex);
    if (widgetMatch) {
      result.widgets.push(widgetMatch[1]);
      continue;
    }

    // Database check
    if (line.includes('openDatabase') || line.includes('driftDatabase')) {
      result.databases.push('SQLite/Drift');
    }
  }

  // Search globally for navigation
  let navMatch;
  while ((navMatch = navNamedRegex.exec(code)) !== null) {
    if (!result.navigation.includes(navMatch[1])) {
      result.navigation.push(navMatch[1]);
    }
  }
  let goMatch;
  while ((goMatch = gorouterRegex.exec(code)) !== null) {
    if (!result.navigation.includes(goMatch[1])) {
      result.navigation.push(goMatch[1]);
    }
  }

  // Search globally for API calls
  let apiMatch;
  while ((apiMatch = apiCallRegex.exec(code)) !== null) {
    const url = apiMatch[2];
    if (!result.apiCalls.includes(url)) {
      result.apiCalls.push(url);
    }
  }

  return result;
}
