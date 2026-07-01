import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { ScanTask } from './AgentContext';

export class FrontendAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    const relativePath = task.path;
    const parsed = task.payload;

    if (!parsed) return;

    const fileName = path.basename(relativePath);
    const baseName = path.basename(relativePath, path.extname(relativePath));

    // Determine if it is a Page or Component
    // Pages in Next.js: app/**/page.tsx or pages/**/*.tsx
    // React Router/general pages: files with 'Page' in name or in pages/ folder
    const isNextPage = relativePath.includes('app/') && (fileName === 'page.tsx' || fileName === 'page.jsx' || fileName === 'page.ts');
    const isPagesPage = relativePath.includes('pages/');
    const isPageName = baseName.toLowerCase().endsWith('page') || baseName.toLowerCase().endsWith('screen');
    const isPage = isNextPage || isPagesPage || isPageName;

    const nodeType = isPage ? 'Page' : 'Component';
    let label = baseName;

    // NextJS specific labels: app/dashboard/page.tsx -> DashboardPage
    if (isNextPage) {
      const parts = relativePath.split('/');
      const pageDir = parts[parts.length - 2];
      label = pageDir ? pageDir.charAt(0).toUpperCase() + pageDir.slice(1) + 'Page' : 'HomePage';
    }

    // Technology classification
    const isReactNative = parsed.imports && parsed.imports.some((imp: any) => imp.source === 'react-native');
    const isFlutter = relativePath.endsWith('.dart');
    let tech = 'React';
    if (isReactNative) tech = 'React Native';
    else if (isFlutter) tech = 'Flutter';
    else if (relativePath.includes('app/') || relativePath.includes('pages/')) tech = 'Next.js';

    // Build the AST-based wireframe layout (Layer 4 UI Snapshot Mocking)
    const wireframeLayout = {
      title: label,
      type: isPage ? `${tech} Screen` : `${tech} Widget`,
      elements: parsed.jsxElements || [],
      tech: tech
    };

    const graphId = relativePath.replace(/\\/g, '/');

    // Create the Node in the shared graph context
    this.context.addNode({
      id: graphId,
      type: nodeType,
      label: label,
      path: graphId,
      properties: {
        isPage,
        tech,
        apiCalls: parsed.apiCalls || [],
        navigation: parsed.navigation || [],
        jsxElements: parsed.jsxElements || [],
        wireframeLayout: wireframeLayout
      }
    });

    // Enqueue a routing task or connect to general imports if needed
    // For every child JSX element, we can draw a default dependency edge to the import source if we find it
    if (parsed.imports && parsed.jsxElements) {
      parsed.jsxElements.forEach((element: string) => {
        // Find which import matches this element
        const matchingImport = parsed.imports.find((imp: any) => imp.specifiers.includes(element));
        if (matchingImport) {
          // Resolve import source file path (relative or alias)
          const fileDir = path.dirname(relativePath);
          if (matchingImport.source.startsWith('.')) {
            const resolvedAbs = path.resolve(path.join(this.context.rootDir, fileDir), matchingImport.source);
            let resolvedRel = path.relative(this.context.rootDir, resolvedAbs).replace(/\\/g, '/');
            const possibleExts = ['.ts', '.tsx', '.js', '.jsx'];
            
            // Try matching extensions
            let matched = false;
            for (const ext of possibleExts) {
              const fullWithExt = resolvedAbs + ext;
              if (fsExists(fullWithExt)) {
                resolvedRel = path.relative(this.context.rootDir, fullWithExt).replace(/\\/g, '/');
                matched = true;
                break;
              }
            }

            if (!matched) {
              for (const ext of possibleExts) {
                const fullIndex = path.join(resolvedAbs, 'index' + ext);
                if (fsExists(fullIndex)) {
                  resolvedRel = path.relative(this.context.rootDir, fullIndex).replace(/\\/g, '/');
                  break;
                }
              }
            }

            // Create CONTAINS edge: Page/Component -> Contains -> Child Component
            this.context.addEdge({
              source: graphId,
              target: resolvedRel,
              type: 'Contains'
            });
          }
        }
      });
    }
  }
}

// Helper function to safely check file existence inside TypeScript
import * as fs from 'fs';
function fsExists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}
