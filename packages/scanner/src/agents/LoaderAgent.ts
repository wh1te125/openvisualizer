import * as fs from 'fs';
import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { ScanTask } from './AgentContext';

export class LoaderAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    const rootDir = this.context.rootDir;
    console.log(`[LoaderAgent] Scanning root directory: ${rootDir}`);

    // 1. Analyze package.json if it exists
    const packageJsonPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(packageJsonPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
        this.context.addLanguage('JavaScript');
        if (pkg.devDependencies?.typescript || pkg.dependencies?.typescript) {
          this.context.addLanguage('TypeScript');
        }

        const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

        // Framework detection
        if (deps['react']) this.context.addFramework('React');
        if (deps['next']) this.context.addFramework('Next.js');
        if (deps['vue']) this.context.addFramework('Vue');
        if (deps['@angular/core']) this.context.addFramework('Angular');
        if (deps['express']) this.context.addFramework('Express');
        if (deps['@nestjs/core']) this.context.addFramework('NestJS');
        if (deps['vite']) this.context.addFramework('Vite');
        
        // Database / ORM detection
        if (deps['prisma'] || deps['@prisma/client']) this.context.addDatabase('Prisma');
        if (deps['drizzle-orm']) this.context.addDatabase('Drizzle');
        if (deps['typeorm']) this.context.addDatabase('TypeORM');
        if (deps['mongoose']) this.context.addDatabase('Mongoose');
        if (deps['pg']) this.context.addDatabase('PostgreSQL');
        if (deps['mysql2']) this.context.addDatabase('MySQL');
        if (deps['mongodb']) this.context.addDatabase('MongoDB');
        if (deps['better-sqlite3'] || deps['sqlite3']) this.context.addDatabase('SQLite');
        if (deps['redis']) this.context.addDatabase('Redis');
        if (deps['react-native']) this.context.addFramework('React Native');
      } catch (err: any) {
        this.context.errors.push(`Error parsing package.json: ${err.message}`);
      }
    }

    // 1.5. Analyze tsconfig.json / jsconfig.json for path aliases
    const tsconfigPath = path.join(rootDir, 'tsconfig.json');
    const jsconfigPath = path.join(rootDir, 'jsconfig.json');
    const configPath = fs.existsSync(tsconfigPath) ? tsconfigPath : (fs.existsSync(jsconfigPath) ? jsconfigPath : null);

    if (configPath) {
      try {
        const configContent = fs.readFileSync(configPath, 'utf8');
        // Clean comments from JSON before parsing
        const cleanJson = configContent.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1');
        const config = JSON.parse(cleanJson);
        const paths = config.compilerOptions?.paths || {};
        
        for (const key in paths) {
          const alias = key.replace('/*', '');
          const targets = paths[key];
          if (targets && targets.length > 0) {
            const target = targets[0].replace('/*', '');
            this.context.pathAliases[alias] = target;
          }
        }
        console.log(`[LoaderAgent] Loaded path aliases:`, this.context.pathAliases);
      } catch (err: any) {
        this.context.errors.push(`Error parsing config aliases: ${err.message}`);
      }
    }

    // 2. Analyze python dependencies (requirements.txt, pyproject.toml)
    const reqTxtPath = path.join(rootDir, 'requirements.txt');
    if (fs.existsSync(reqTxtPath)) {
      this.context.addLanguage('Python');
      try {
        const content = fs.readFileSync(reqTxtPath, 'utf8');
        if (content.includes('fastapi')) this.context.addFramework('FastAPI');
        if (content.includes('django') || content.includes('Django')) this.context.addFramework('Django');
        if (content.includes('flask') || content.includes('Flask')) this.context.addFramework('Flask');
        if (content.includes('langgraph')) this.context.addAgentFramework('LangGraph');
        if (content.includes('crewai')) this.context.addAgentFramework('CrewAI');
        if (content.includes('openai')) this.context.addAgentFramework('OpenAI Agents');
        if (content.includes('psycopg2') || content.includes('asyncpg')) this.context.addDatabase('PostgreSQL');
        if (content.includes('pymongo')) this.context.addDatabase('MongoDB');
        if (content.includes('redis')) this.context.addDatabase('Redis');
      } catch (err: any) {
        this.context.errors.push(`Error reading requirements.txt: ${err.message}`);
      }
    }

    // 3. Analyze Flutter/Dart (pubspec.yaml)
    const pubspecPath = path.join(rootDir, 'pubspec.yaml');
    if (fs.existsSync(pubspecPath)) {
      this.context.addLanguage('Dart');
      this.context.addFramework('Flutter');
      try {
        const content = fs.readFileSync(pubspecPath, 'utf8');
        if (content.includes('sqflite')) this.context.addDatabase('SQLite');
        if (content.includes('moor') || content.includes('drift')) this.context.addDatabase('Drift (SQLite)');
      } catch (err: any) {
        this.context.errors.push(`Error reading pubspec.yaml: ${err.message}`);
      }
    }

    // 4. Enqueue all source files in the project for analysis
    this.enqueueFilesRecursively(rootDir);
  }

  private enqueueFilesRecursively(dir: string) {
    const ignoredDirs = new Set([
      'node_modules',
      '.git',
      '.gemini',
      '.agents',
      'dist',
      'build',
      '.next',
      '.venv',
      'venv',
      'env',
      '__pycache__',
      'ios',
      'android',
      'web',
      'windows',
      'macos',
      'linux'
    ]);

    const allowedExtensions = new Set([
      '.js', '.jsx', '.ts', '.tsx', // JS/TS
      '.py',                         // Python
      '.dart',                       // Dart/Flutter
      '.prisma',                     // Database schemas
      '.sql'                         // SQL DDL files
    ]);

    try {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        const relativePath = path.relative(this.context.rootDir, fullPath);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
          if (!ignoredDirs.has(file)) {
            this.enqueueFilesRecursively(fullPath);
          }
        } else if (stat.isFile()) {
          const ext = path.extname(file);
          if (allowedExtensions.has(ext)) {
            // Register a File node in our graph
            this.context.addNode({
              id: relativePath,
              type: 'File',
              label: file,
              path: relativePath,
              properties: { size: stat.size, extension: ext }
            });

            // Enqueue AST processing task for this file
            this.context.enqueue({
              agentName: 'ASTAgent',
              type: 'ParseFile',
              path: relativePath,
              payload: { extension: ext }
            });
          }
        }
      }
    } catch (err: any) {
      this.context.errors.push(`Error traversing directory ${dir}: ${err.message}`);
    }
  }
}
