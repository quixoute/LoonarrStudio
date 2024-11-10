export const validateEnv = () => {
  const requiredEnvVars = [
    'VITE_TWITCH_CLIENT_ID',
    'VITE_TWITCH_CLIENT_SECRET',
    'VITE_TWITCH_REDIRECT_URI'
  ] as const;

  const missingEnvVars = requiredEnvVars.filter(
    (envVar) => !import.meta.env[envVar]
  );

  if (missingEnvVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingEnvVars.join(', ')}`
    );
  }

  return {
    TWITCH_CLIENT_ID: import.meta.env.VITE_TWITCH_CLIENT_ID,
    TWITCH_CLIENT_SECRET: import.meta.env.VITE_TWITCH_CLIENT_SECRET,
    TWITCH_REDIRECT_URI: import.meta.env.VITE_TWITCH_REDIRECT_URI
  } as const;
}; 