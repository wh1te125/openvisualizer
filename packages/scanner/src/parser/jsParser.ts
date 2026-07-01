import { parse } from '@babel/parser';
// @ts-ignore
import traverse from '@babel/traverse';

export interface ParsedJsResult {
  imports: { source: string; specifiers: string[] }[];
  classes: { name: string; baseClass?: string; methods: string[]; decorators: string[] }[];
  functions: { name: string; calls: string[]; code: string }[];
  jsxElements: string[];
  apiCalls: { url: string; method: string }[];
  navigation: string[];
  routes: { path: string; method: string; handler: string }[];
  dbQueries: { table: string; operation: string }[];
}

export function parseJsCode(code: string): ParsedJsResult {
  const result: ParsedJsResult = {
    imports: [],
    classes: [],
    functions: [],
    jsxElements: [],
    apiCalls: [],
    navigation: [],
    routes: [],
    dbQueries: []
  };

  try {
    const ast = parse(code, {
      sourceType: 'module',
      plugins: [
        'typescript',
        'jsx',
        'decorators-legacy',
        'classProperties',
        'objectRestSpread',
        'dynamicImport',
        'exportDefaultFrom'
      ]
    });

    traverse(ast, {
      // 1. Imports
      ImportDeclaration(path: any) {
        const source = path.node.source.value;
        const specifiers = path.node.specifiers.map((spec: any) => {
          if (spec.type === 'ImportSpecifier') {
            return (spec.imported as any).name || spec.local.name;
          }
          return spec.local.name; // DefaultImport or NamespaceImport
        });
        result.imports.push({ source, specifiers });
      },

      // 2. Class declarations
      ClassDeclaration(path: any) {
        const name = path.node.id ? path.node.id.name : 'Anonymous';
        const baseClass = path.node.superClass && path.node.superClass.type === 'Identifier' 
          ? path.node.superClass.name 
          : undefined;

        const methods: string[] = [];
        path.node.body.body.forEach((member: any) => {
          if (member.type === 'ClassMethod' && member.key.type === 'Identifier') {
            methods.push(member.key.name);
          }
        });

        const decorators: string[] = [];
        if (path.node.decorators) {
          path.node.decorators.forEach((dec: any) => {
            if (dec.expression.type === 'Identifier') {
              decorators.push(dec.expression.name);
            } else if (dec.expression.type === 'CallExpression' && dec.expression.callee.type === 'Identifier') {
              decorators.push(dec.expression.callee.name);
            }
          });
        }

        result.classes.push({ name, baseClass, methods, decorators });
      },

      // 3. Function Declarations & Arrow Functions
      FunctionDeclaration(path: any) {
        if (path.node.id) {
          result.functions.push({
            name: path.node.id.name,
            calls: [],
            code: code.slice(path.node.start || 0, path.node.end || 0)
          });
        }
      },

      VariableDeclarator(path: any) {
        if (
          path.node.id.type === 'Identifier' &&
          path.node.init &&
          (path.node.init.type === 'ArrowFunctionExpression' || path.node.init.type === 'FunctionExpression')
        ) {
          result.functions.push({
            name: path.node.id.name,
            calls: [],
            code: code.slice(path.node.start || 0, path.node.end || 0)
          });
        }
      },

      // 4. JSX Elements used (to build component tree)
      JSXOpeningElement(path: any) {
        const nameNode = path.node.name;
        if (nameNode.type === 'JSXIdentifier') {
          const name = nameNode.name;
          // Capitalized identifiers are React components
          if (name[0] === name[0].toUpperCase() && !result.jsxElements.includes(name)) {
            result.jsxElements.push(name);
          }
        }
      },

      // 5. Calls: fetch, axios, router, navigation, Express routes, DB queries
      CallExpression(path: any) {
        const callee = path.node.callee;

        // Express route detection: app.get('/path', ...) or router.post(...)
        if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
          const obj = callee.object;
          const prop = callee.property.name;
          const httpMethods = ['get', 'post', 'put', 'delete', 'patch', 'use'];

          if (
            obj.type === 'Identifier' &&
            (obj.name === 'app' || obj.name === 'router' || obj.name === 'route') &&
            httpMethods.includes(prop)
          ) {
            const firstArg = path.node.arguments[0];
            if (firstArg && firstArg.type === 'StringLiteral') {
              result.routes.push({
                path: firstArg.value,
                method: prop.toUpperCase(),
                handler: 'inline'
              });
            }
          }
        }

        // API calls (axios, fetch)
        if (callee.type === 'Identifier' && callee.name === 'fetch') {
          const firstArg = path.node.arguments[0];
          if (firstArg && firstArg.type === 'StringLiteral') {
            result.apiCalls.push({ url: firstArg.value, method: 'GET' }); // Default fetch is GET
          }
        }

        if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
          const obj = callee.object;
          const prop = callee.property.name;
          if (obj.type === 'Identifier' && (obj.name === 'axios' || obj.name === 'api' || obj.name === 'client')) {
            const httpMethods = ['get', 'post', 'put', 'delete', 'patch'];
            if (httpMethods.includes(prop)) {
              const firstArg = path.node.arguments[0];
              if (firstArg && firstArg.type === 'StringLiteral') {
                result.apiCalls.push({ url: firstArg.value, method: prop.toUpperCase() });
              }
            }
          }
        }

        // Navigation (router.push, navigate)
        if (callee.type === 'Identifier' && (callee.name === 'navigate' || callee.name === 'push')) {
          const firstArg = path.node.arguments[0];
          if (firstArg && firstArg.type === 'StringLiteral') {
            result.navigation.push(firstArg.value);
          }
        }

        if (
          callee.type === 'MemberExpression' &&
          callee.object.type === 'Identifier' &&
          (callee.object.name === 'router' || callee.object.name === 'navigation') &&
          callee.property.type === 'Identifier' &&
          (callee.property.name === 'push' || callee.property.name === 'navigate')
        ) {
          const firstArg = path.node.arguments[0];
          if (firstArg && firstArg.type === 'StringLiteral') {
            result.navigation.push(firstArg.value);
          }
        }

        // Prisma ORM table operations: prisma.user.findMany(...)
        if (
          callee.type === 'MemberExpression' &&
          callee.object.type === 'MemberExpression' &&
          callee.object.object.type === 'Identifier' &&
          callee.object.object.name === 'prisma' &&
          callee.object.property.type === 'Identifier'
        ) {
          const table = callee.object.property.name;
          const operation = callee.property.type === 'Identifier' ? callee.property.name : 'query';
          result.dbQueries.push({ table, operation });
        }
      }
    });

    // Extract function calls inside function definitions
    result.functions.forEach(fn => {
      // Find matches of xxx.yyy() or xxx() inside code snippet
      const callRegex = /\b([a-zA-Z0-9_$]+)(?:\.([a-zA-Z0-9_$]+))?\s*\(/g;
      let match;
      while ((match = callRegex.exec(fn.code)) !== null) {
        const funcName = match[2] || match[1];
        if (funcName && funcName !== fn.name && !fn.calls.includes(funcName)) {
          fn.calls.push(funcName);
        }
      }
    });

  } catch (err: any) {
    // Fail silently, returning whatever was parsed
  }

  return result;
}
