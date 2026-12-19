import fs from 'fs';
import path from 'path';

export interface OpenApiProperty {
  type: string;
  format?: string;
  enum?: string[];
  items?: { type: string };
}

export interface ParsedPrismaModel {
  properties: Record<string, OpenApiProperty>;
  required: string[];
}

interface OpenApiTypeInfo {
  type: string;
  format?: string;
}

/**
 * Map Prisma data types to OpenAPI data types
 */
function mapPrismaTypeToOpenApi(prismaType: string): OpenApiTypeInfo {
  const typeMap: Record<string, OpenApiTypeInfo> = {
    String: { type: 'string' },
    Boolean: { type: 'boolean' },
    Int: { type: 'integer' },
    Float: { type: 'number' },
    DateTime: { type: 'string', format: 'date-time' },
    Json: { type: 'object' },
    UUID: { type: 'string', format: 'uuid' },
    BigInt: { type: 'integer', format: 'int64' },
    Decimal: { type: 'number', format: 'double' },
    Role: { type: 'string' },
  };

  return typeMap[prismaType] || { type: 'string' };
}

/**
 * Parse model fields from Prisma schema
 */
function parseModelFields(fieldsContent: string): ParsedPrismaModel {
  const lines = fieldsContent
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const properties: Record<string, OpenApiProperty> = {};
  const required: string[] = [];

  lines.forEach((line) => {
    if (line.startsWith('//') || line.includes('@relation')) {
      return;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 2) {
      const fieldName = parts[0];
      let fieldType = parts[1];

      const isArray = fieldType.endsWith('[]');
      if (isArray) {
        fieldType = fieldType.slice(0, -2);
      }

      const isRequired = !line.includes(fieldName + '?') && !fieldName.startsWith('@');
      if (isRequired && !fieldName.startsWith('@') && !line.includes('@default')) {
        required.push(fieldName);
      }

      const openApiType = mapPrismaTypeToOpenApi(fieldType);

      if (!fieldName.startsWith('@')) {
        properties[fieldName] = {
          type: isArray ? 'array' : openApiType.type,
          ...(isArray && { items: { type: openApiType.type } }),
          ...(openApiType.format && { format: openApiType.format }),
        };
      }
    }
  });

  return { properties, required };
}

/**
 * Parse Prisma schema file and extract models
 */
export function parsePrismaSchema(): Record<string, ParsedPrismaModel> {
  try {
    const schemaPath = path.resolve(__dirname, '../../prisma/schema.prisma');
    const schemaContent = fs.readFileSync(schemaPath, 'utf8');

    const models: Record<string, ParsedPrismaModel> = {};
    const enums: Record<string, string[]> = {};

    const modelRegex = /model\s+(\w+)\s*{([^}]*)}/g;
    let modelMatch: RegExpExecArray | null;
    while ((modelMatch = modelRegex.exec(schemaContent))) {
      const modelName = modelMatch[1];
      const modelFields = modelMatch[2].trim();
      models[modelName] = parseModelFields(modelFields);
    }

    const enumRegex = /enum\s+(\w+)\s*{([^}]*)}/g;
    let enumMatch: RegExpExecArray | null;
    while ((enumMatch = enumRegex.exec(schemaContent))) {
      const enumName = enumMatch[1];
      const enumValues = enumMatch[2]
        .trim()
        .split(/\n/)
        .map((v) => v.trim())
        .filter(Boolean);

      enums[enumName] = enumValues;
    }

    for (const modelName in models) {
      const model = models[modelName];
      for (const fieldName in model.properties) {
        const fieldType = model.properties[fieldName].type;
        if (enums[fieldType]) {
          model.properties[fieldName].type = 'string';
          model.properties[fieldName].enum = enums[fieldType];
        }
      }
    }

    return models;
  } catch (error) {
    console.error('Error parsing Prisma schema:', error);
    return {};
  }
}

export default parsePrismaSchema;
