import { useState, useEffect } from 'react';
import { validateEnv } from '../utils/envValidation';
import { logger } from '../utils/logger';

// Validate environment variables at the start
const env = validateEnv();

// Update the constants to use the validated env
const TWITCH_CLIENT_ID = env.TWITCH_CLIENT_ID;
const TWITCH_CLIENT_SECRET = env.TWITCH_CLIENT_SECRET;
const TWITCH_REDIRECT_URI = env.TWITCH_REDIRECT_URI;
const TWITCH_SCOPES = [
  'channel:manage:broadcast',
  'channel:read:stream_key',
  'user:read:email',
  'user:read:broadcast',
  'channel:manage:redemptions',
  'bits:read',
  'channel:read:subscriptions'
].join(' ');

export type TwitchUser = {
  id: string;
  login: string;
  display_name: string;
  profile_image_url: string;
  email: string;
  broadcaster_type: string;
  description: string;
  created_at: string;
};

export type AuthState = {
  isAuthenticated: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  expiresIn: number | null;
  scope: string[];
};

export const useSecurityManager = () => {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    accessToken: null,
    refreshToken: null,
    expiresIn: null,
    scope: []
  });

  const [twitchUser, setTwitchUser] = useState<TwitchUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize auth state from localStorage
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        setIsLoading(true);
        
        // Check for OAuth callback first
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const error = urlParams.get('error');
        const errorDescription = urlParams.get('error_description');

        if (error || errorDescription) {
          const errorMsg = errorDescription || error || 'Authentication failed';
          setError(errorMsg);
          logger.error('auth', 'Twitch auth error:', { error, description: errorDescription });
          return;
        }

        if (code) {
          try {
            await handleCallback(code);
            // Clean up URL
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
          } catch (err) {
            logger.error('auth', 'Failed to handle auth callback:', err);
            setError('Failed to complete authentication');
            return;
          }
        }

        // If no code, try to restore from localStorage
        const storedAuth = localStorage.getItem('twitchAuth');
        if (storedAuth) {
          const auth = JSON.parse(storedAuth);
          if (auth.accessToken) {
            // Validate the stored token before using it
            const isValid = await validateToken(auth.accessToken);
            if (isValid) {
              setAuthState(auth);
              await fetchTwitchUser(auth.accessToken);
            } else {
              // Token is invalid, try to refresh
              try {
                await refreshAccessToken();
              } catch (refreshErr) {
                logger.error('auth', 'Failed to refresh token:', refreshErr);
                handleLogout();
              }
            }
          }
        }
      } catch (err) {
        logger.error('auth', 'Auth initialization error:', err);
        setError('Failed to initialize authentication');
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  // Token exchange with Twitch
  const exchangeToken = async (code: string): Promise<any> => {
    const tokenUrl = 'https://id.twitch.tv/oauth2/token';
    const params = new URLSearchParams({
      client_id: TWITCH_CLIENT_ID,
      client_secret: TWITCH_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: TWITCH_REDIRECT_URI
    });

    try {
      logger.info('auth', 'Initiating token exchange');

      const response = await fetch(tokenUrl, {
        method: 'POST',
        body: params,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      });

      const data = await response.json();
      
      if (!response.ok) {
        logger.error('auth', 'Token exchange failed:', {
          status: response.status,
          statusText: response.statusText
        });
        throw new Error(`Token exchange failed: ${data.message || response.statusText}`);
      }

      return data;
    } catch (err) {
      logger.error('auth', 'Token exchange error occurred:', err);
      throw err;
    }
  };

  // Fetch Twitch user data
  const fetchTwitchUser = async (accessToken: string) => {
    try {
      logger.info('auth', 'Fetching Twitch user data');
      const response = await fetch('https://api.twitch.tv/helix/users', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Client-Id': TWITCH_CLIENT_ID
        }
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error('Failed to fetch user data');
      }

      logger.info('auth', 'User data retrieved successfully');
      setTwitchUser(data.data[0]);
    } catch (err) {
      logger.error('auth', 'Error fetching Twitch user data:', err);
      setError('Failed to fetch user data');
      handleLogout();
    }
  };

  // Handle Twitch OAuth login
  const handleLogin = () => {
    logger.info('auth', 'Initiating login process');
    
    // Generate a random state value
    const state = Math.random().toString(36).substring(7);
    // Store the state in localStorage to verify later
    localStorage.setItem('twitch_auth_state', state);

    const params = new URLSearchParams({
      client_id: TWITCH_CLIENT_ID,
      redirect_uri: TWITCH_REDIRECT_URI,
      response_type: 'code',
      scope: TWITCH_SCOPES,
      force_verify: 'true',
      state: state
    });

    const authUrl = `https://id.twitch.tv/oauth2/authorize?${params}`;
    window.location.href = authUrl;
  };

  // Handle OAuth callback
  const handleCallback = async (code: string) => {
    try {
      setIsLoading(true);
      setError(null);

      logger.info('auth', 'Processing authentication callback');

      const tokenData = await exchangeToken(code);

      if (!tokenData || !tokenData.access_token) {
        throw new Error('Invalid token data received');
      }

      // Handle scope properly with type checking
      let scopes: string[] = [];
      if (typeof tokenData.scope === 'string') {
        scopes = tokenData.scope.split(' ');
      } else if (Array.isArray(tokenData.scope)) {
        scopes = tokenData.scope;
      }

      const newAuthState: AuthState = {
        isAuthenticated: true,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresIn: tokenData.expires_in,
        scope: scopes
      };

      setAuthState(newAuthState);
      localStorage.setItem('twitchAuth', JSON.stringify(newAuthState));

      await fetchTwitchUser(tokenData.access_token);
      return true;
    } catch (err) {
      logger.error('auth', 'Authentication failed:', err);
      setError('Authentication failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Refresh access token
  const refreshAccessToken = async () => {
    if (!authState.refreshToken) return;

    try {
      const response = await fetch('https://id.twitch.tv/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: authState.refreshToken,
          client_id: TWITCH_CLIENT_ID,
          client_secret: TWITCH_CLIENT_SECRET
        })
      });

      if (!response.ok) {
        throw new Error('Token refresh failed');
      }

      const data = await response.json();
      const newAuthState: AuthState = {
        ...authState,
        accessToken: data.access_token,
        refreshToken: data.refresh_token, // Twitch provides a new refresh token
        expiresIn: data.expires_in
      };

      setAuthState(newAuthState);
      localStorage.setItem('twitchAuth', JSON.stringify(newAuthState));
    } catch (err) {
      console.error('Error refreshing token:', err);
      handleLogout();
    }
  };

  // Validate token
  const validateToken = async (token: string): Promise<boolean> => {
    try {
      const response = await fetch('https://id.twitch.tv/oauth2/validate', {
        headers: {
          'Authorization': `OAuth ${token}`
        }
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  // Auto refresh token before expiration
  useEffect(() => {
    if (!authState.expiresIn || !authState.isAuthenticated) return;

    const refreshBuffer = 300000; // 5 minutes before expiration
    const refreshTime = (authState.expiresIn * 1000) - refreshBuffer;
    const refreshTimer = setTimeout(refreshAccessToken, refreshTime);

    return () => clearTimeout(refreshTimer);
  }, [authState.expiresIn, authState.isAuthenticated]);

  // Handle logout
  const handleLogout = async () => {
    if (authState.accessToken) {
      try {
        // Revoke the access token
        await fetch(`https://id.twitch.tv/oauth2/revoke`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            client_id: TWITCH_CLIENT_ID,
            token: authState.accessToken
          })
        });
      } catch (err) {
        console.error('Error revoking token:', err);
      }
    }

    setAuthState({
      isAuthenticated: false,
      accessToken: null,
      refreshToken: null,
      expiresIn: null,
      scope: []
    });
    setTwitchUser(null);
    localStorage.removeItem('twitchAuth');
  };

  // Security checks
  const validateStreamKey = (streamKey: string): boolean => {
    return streamKey.length >= 10 && /^[a-zA-Z0-9_]+$/.test(streamKey);
  };

  const checkPermissions = (requiredScope: string): boolean => {
    return authState.scope.includes(requiredScope);
  };

  return {
    authState,
    twitchUser,
    isLoading,
    error,
    handleLogin,
    handleCallback,
    handleLogout,
    validateStreamKey,
    checkPermissions,
    validateToken
  };
}; 