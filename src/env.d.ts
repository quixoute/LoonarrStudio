/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_KEY: string;
  readonly VITE_TWITCH_CLIENT_ID: string;
  readonly VITE_TWITCH_CLIENT_SECRET: string;
  readonly VITE_TWITCH_REDIRECT_URI: string;
  readonly VITE_RTMP_SERVER_URL: string;
  readonly VITE_RTMP_SERVER_PORT: string;
  readonly VITE_RTMP_SECURE: string;
  readonly DEV: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
} 