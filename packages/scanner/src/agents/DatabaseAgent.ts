import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { ScanTask } from './AgentContext';

export class DatabaseAgent extends BaseAgent {
  public async run(task: ScanTask): Promise<void> {
    const relativePath = task.path;
    const fileId = relativePath.replace(/\\/g, '/');

    if (task.type === 'AnalyzePrisma') {
      this.parsePrismaSchema(relativePath, task.payload.code);
    } else if (task.type === 'AnalyzeSQL') {
      this.parseSQLSchema(relativePath, task.payload.code);
    } else if (task.type === 'AnalyzeDatabase') {
      // General database metadata (like from Flutter or Python ORM definitions)
      const dbType = task.payload.type || 'GenericDB';
      const tables = task.payload.tables || [];

      const dbNodeId = `DB:${dbType}`;
      this.context.addDatabase(dbType);
      
      this.context.addNode({
        id: dbNodeId,
        type: 'Database',
        label: dbType,
        path: fileId,
        properties: { type: dbType }
      });

      tables.forEach((tbl: string) => {
        const tableNodeId = `Table:${tbl}`;
        this.context.addNode({
          id: tableNodeId,
          type: 'Table',
          label: tbl,
          path: fileId,
          properties: { columns: [] }
        });

        this.context.addEdge({
          source: dbNodeId,
          target: tableNodeId,
          type: 'Contains'
        });
      });
    }
  }

  private parsePrismaSchema(filePath: string, code: string) {
    const fileId = filePath.replace(/\\/g, '/');
    
    // 1. Detect provider (datasource db)
    const providerMatch = code.match(/provider\s*=\s*['"]([^'"]+)['"]/);
    const provider = providerMatch ? providerMatch[1] : 'postgresql';
    const dbType = provider.charAt(0).toUpperCase() + provider.slice(1);
    this.context.addDatabase(dbType);

    const dbNodeId = `DB:Prisma:${dbType}`;
    this.context.addNode({
      id: dbNodeId,
      type: 'Database',
      label: `Prisma (${dbType})`,
      path: fileId,
      properties: { provider, file: fileId }
    });

    // 2. Parse models
    const modelRegex = /model\s+([a-zA-Z0-9_]+)\s*\{([\s\S]*?)\}/g;
    let modelMatch;

    while ((modelMatch = modelRegex.exec(code)) !== null) {
      const modelName = modelMatch[1];
      const modelBody = modelMatch[2];

      const columns: { name: string; type: string; isId: boolean; isNullable: boolean }[] = [];
      const relations: { targetTable: string; relationField: string }[] = [];

      const lines = modelBody.split('\n');
      lines.forEach(line => {
        const trimmed = line.trim();
        if (trimmed === '' || trimmed.startsWith('//') || trimmed.startsWith('@@')) return;

        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) {
          const fieldName = parts[0];
          const fieldType = parts[1];
          const isId = trimmed.includes('@id');
          const isNullable = fieldType.endsWith('?');
          
          columns.push({
            name: fieldName,
            type: fieldType.replace('?', ''),
            isId,
            isNullable
          });

          // Relation check (e.g. posts Post[]) or (e.g. user User @relation(...))
          if (parts.length >= 3 && trimmed.includes('@relation')) {
            relations.push({
              targetTable: fieldType.replace('?', ''),
              relationField: fieldName
            });
          }
        }
      });

      const tableNodeId = `Table:${modelName}`;
      this.context.addNode({
        id: tableNodeId,
        type: 'Table',
        label: modelName,
        path: fileId,
        properties: {
          columns,
          provider
        }
      });

      // Link DB to Table
      this.context.addEdge({
        source: dbNodeId,
        target: tableNodeId,
        type: 'Contains'
      });

      // Link Relations
      relations.forEach(rel => {
        this.context.addEdge({
          source: tableNodeId,
          target: `Table:${rel.targetTable}`,
          type: 'Uses',
          properties: { foreignKey: rel.relationField }
        });
      });
    }
  }

  private parseSQLSchema(filePath: string, code: string) {
    const fileId = filePath.replace(/\\/g, '/');
    const dbNodeId = `DB:SQL:Schema`;
    this.context.addDatabase('SQL');

    this.context.addNode({
      id: dbNodeId,
      type: 'Database',
      label: 'SQL Database',
      path: fileId,
      properties: { file: fileId }
    });

    const createTableRegex = /CREATE\s+TABLE\s+([a-zA-Z0-9_`"]+)\s*\(([\s\S]*?)\);/gi;
    let tableMatch;

    while ((tableMatch = createTableRegex.exec(code)) !== null) {
      const rawName = tableMatch[1];
      const tableName = rawName.replace(/[`"']/g, '');
      const body = tableMatch[2];

      const columns: any[] = [];
      const lines = body.split('\n');

      lines.forEach(line => {
        const trimmed = line.trim();
        if (trimmed === '' || trimmed.toUpperCase().startsWith('PRIMARY KEY') || trimmed.toUpperCase().startsWith('FOREIGN KEY')) return;

        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) {
          const colName = parts[0].replace(/[`"']/g, '');
          const colType = parts[1].replace(/,/g, '');
          columns.push({
            name: colName,
            type: colType,
            isId: trimmed.toUpperCase().includes('PRIMARY KEY'),
            isNullable: !trimmed.toUpperCase().includes('NOT NULL')
          });
        }
      });

      const tableNodeId = `Table:${tableName}`;
      this.context.addNode({
        id: tableNodeId,
        type: 'Table',
        label: tableName,
        path: fileId,
        properties: { columns }
      });

      this.context.addEdge({
        source: dbNodeId,
        target: tableNodeId,
        type: 'Contains'
      });

      // Parse foreign keys inside statement
      const foreignKeys = body.matchAll(/FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)/gi);
      for (const fk of foreignKeys) {
        const targetTable = fk[2].replace(/[`"']/g, '');
        this.context.addEdge({
          source: tableNodeId,
          target: `Table:${targetTable}`,
          type: 'Uses',
          properties: { fkField: fk[1], targetField: fk[3] }
        });
      }
    }
  }
}
