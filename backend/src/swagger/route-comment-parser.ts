import fs from 'fs';
import path from 'path';

export interface RouteOperation {
  tags: string[];
  summary: string;
  description: string;
  security?: Array<Record<string, string[]>>;
  responses: Record<string, { description: string }>;
  requestBody?: {
    content: {
      'application/json': {
        schema: {
          type: 'object';
          properties: Record<string, { type: string }>;
        };
      };
    };
  };
}

export interface ParsedRoutesResult {
  paths: Record<string, Record<string, RouteOperation>>;
  tags: string[];
}

/**
 * Derive a tag from the route path if no tag is specified
 */
function deriveTagFromRoute(route: string): string {
  const parts = route.split('/');
  if (parts.length >= 2) {
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === 'api' && i + 1 < parts.length) {
        return parts[i + 1].charAt(0).toUpperCase() + parts[i + 1].slice(1);
      }
    }
  }
  return 'API';
}

/**
 * Parse route files for comment annotations (supports both .ts in src and compiled .js in dist)
 */
export function parseRouteComments(routesDir: string): ParsedRoutesResult {
  try {
    const routeFiles = fs
      .readdirSync(routesDir)
      .filter(
        (file) =>
          (file.endsWith('.ts') || file.endsWith('.js')) &&
          !file.endsWith('.d.ts') &&
          file !== 'index.ts' &&
          file !== 'index.js' &&
          file !== 'router.js',
      );

    const paths: Record<string, Record<string, RouteOperation>> = {};
    const tags = new Set<string>();

    routeFiles.forEach((file) => {
      const filePath = path.join(routesDir, file);
      const content = fs.readFileSync(filePath, 'utf8');

      const commentRegex =
        /\/\*\*\s*\n\s*\*\s*@route\s+(GET|POST|PUT|DELETE|PATCH)\s+([^\n]+)\s*\n\s*\*\s*@desc\s+([^\n]+)\s*\n\s*\*\s*@access\s+(Public|Private)(?:\s*\n\s*\*\s*@tag\s+([^\n]+))?(?:\s*\n\s*\*\s*@body\s+{([^}]+)})?[^]*?\*\//g;

      let match: RegExpExecArray | null;
      while ((match = commentRegex.exec(content)) !== null) {
        const method = match[1].toLowerCase();
        const route = match[2].trim();
        const description = match[3].trim();
        const access = match[4].trim();
        const tag = match[5] ? match[5].trim() : deriveTagFromRoute(route);
        const bodyParams = match[6] ? match[6].trim() : null;

        tags.add(tag);

        if (!paths[route]) {
          paths[route] = {};
        }

        const operation: RouteOperation = {
          tags: [tag],
          summary: description,
          description,
          ...(access === 'Private' && {
            security: [{ bearerAuth: [] }],
          }),
          responses: {
            [method === 'post' ? '201' : '200']: {
              description: 'Success response',
            },
            '400': { description: 'Bad request' },
            ...(access === 'Private' && {
              '401': { description: 'Unauthorized' },
            }),
            '500': { description: 'Server error' },
          },
        };

        if (['post', 'put', 'patch'].includes(method) && bodyParams) {
          const params = bodyParams.split(',').map((p) => p.trim());
          operation.requestBody = {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: params.reduce<Record<string, { type: string }>>((obj, param) => {
                    obj[param] = { type: 'string' };
                    return obj;
                  }, {}),
                },
              },
            },
          };
        }

        paths[route][method] = operation;
      }
    });

    return { paths, tags: Array.from(tags) };
  } catch (error) {
    console.error('Error parsing route comments:', error);
    return { paths: {}, tags: [] };
  }
}

export default parseRouteComments;
