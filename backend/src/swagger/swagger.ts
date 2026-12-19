import type { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import parsePrismaSchema from './prisma-schema-parser';
import parseRouteComments from './route-comment-parser';

/**
 * Set up Swagger documentation
 */
export function setupSwagger(app: Express): void {
  const prismaModels = parsePrismaSchema();

  const routesDir = path.resolve(__dirname, '../routes');
  const { paths, tags } = parseRouteComments(routesDir);

  const schemas: Record<string, Record<string, unknown>> = {};
  Object.keys(prismaModels).forEach((modelName) => {
    const model = prismaModels[modelName];
    schemas[modelName] = {
      type: 'object',
      properties: model.properties,
      required: model.required,
    };

    if (modelName === 'User') {
      schemas['UserRegister'] = {
        type: 'object',
        properties: {
          name: model.properties.name,
          email: model.properties.email,
          password: { type: 'string', format: 'password' },
        },
        required: ['name', 'email', 'password'],
      };

      schemas['UserLogin'] = {
        type: 'object',
        properties: {
          email: model.properties.email,
          password: { type: 'string', format: 'password' },
        },
        required: ['email', 'password'],
      };
    }
  });

  const tagDefinitions = tags.map((tag) => ({
    name: tag,
    description: `Operations related to ${tag}`,
  }));

  const swaggerSpec = {
    openapi: '3.0.0',
    info: {
      title: 'E-Commerce API',
      version: '1.0.0',
      description: 'API documentation for the E-Commerce application',
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}`,
        description: 'Development server',
      },
    ],
    tags: tagDefinitions,
    paths,
    components: {
      schemas,
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
  };

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  logger.info(`Swagger docs available at http://localhost:${env.PORT}/api-docs`);
}

export default setupSwagger;
