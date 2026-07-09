type RequiredServerEnv =
  | 'DATABASE_URL'
  | 'GOOGLE_CLIENT_ID'
  | 'GOOGLE_CLIENT_SECRET'
  | 'NEXTAUTH_SECRET';

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function requireServerEnv(name: RequiredServerEnv): string {
  const value = readEnv(name);
  if (!value) {
    throw new Error(`Missing required server environment variable: ${name}`);
  }
  return value;
}


export const env = {
  DATABASE_URL: requireServerEnv('DATABASE_URL'),
  GOOGLE_CLIENT_ID: requireServerEnv('GOOGLE_CLIENT_ID'),
  GOOGLE_CLIENT_SECRET: requireServerEnv('GOOGLE_CLIENT_SECRET'),
  NEXTAUTH_SECRET: requireServerEnv('NEXTAUTH_SECRET'),
  NEXTAUTH_URL: readEnv('NEXTAUTH_URL'),
  NEXT_PUBLIC_APP_NAME: readEnv('NEXT_PUBLIC_APP_NAME') ?? 'PRS Slide',
  TRUST_PROXY_HEADERS: readEnv('TRUST_PROXY_HEADERS') === 'true',
};


export function getApiAccessKey() {
  return readEnv('API_ACCESS_KEY');
}

export function getOpenAIApiKey() {
  return readEnv('OPENAI_API_KEY');
}
