import dotenv from 'dotenv';
import path from 'node:path';

const nodeEnv = process.env.NODE_ENV ?? 'development';
const envFile = nodeEnv === 'test' ? '.env.test' : '.env';
dotenv.config({ path: path.resolve(process.cwd(), envFile) });

export function resolveDatabaseUrl(
  nodeEnv: string,
  envVars: NodeJS.ProcessEnv = process.env
): string {
  if (nodeEnv === 'test') {
    const testUrl = envVars.TEST_DATABASE_URL;
    if (!testUrl) {
      throw new Error('TEST_DATABASE_URL must be set when NODE_ENV=test');
    }
    if (envVars.DATABASE_URL && testUrl === envVars.DATABASE_URL) {
      throw new Error('TEST_DATABASE_URL must not match DATABASE_URL');
    }
    const parsed = new URL(testUrl);
    if (parsed.pathname === '/ticket_booking_dev') {
      throw new Error('Tests must not connect to the development database');
    }
    return testUrl;
  }

  const devUrl = envVars.DATABASE_URL;
  if (!devUrl) {
    throw new Error('DATABASE_URL must be set');
  }
  return devUrl;
}

function resolveJwtSecret(envVars: NodeJS.ProcessEnv = process.env): string {
  const secret = envVars.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET must be set');
  }
  return secret;
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT ?? 3001),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: resolveDatabaseUrl(nodeEnv),
  jwtSecret: resolveJwtSecret(),
};
