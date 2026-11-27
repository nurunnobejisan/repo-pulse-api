/**
 * Runtime configuration, read from environment variables.
 *
 * Nothing here is secret by itself — the private key lives on disk and the
 * webhook secret is only ever compared, never logged.
 */

export interface AppConfig {
  appId: string;
  installationId: string;
  privateKeyPath: string;
  webhookSecret: string;
  apiKey: string | null;
  port: number;
  dataDir: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    appId: env.GITHUB_APP_ID ?? "",
    installationId: env.GITHUB_INSTALLATION_ID ?? "",
    privateKeyPath: env.GITHUB_PRIVATE_KEY_PATH ?? ".secrets/github-app.pem",
    webhookSecret: env.GITHUB_WEBHOOK_SECRET ?? "",
    apiKey: env.PULSE_API_KEY || null,
    port: Number(env.PORT ?? 3000),
    dataDir: env.PULSE_DATA_DIR ?? "./data",
  };
}
