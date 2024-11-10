import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSecurityManager } from '../security/securityManager';
import { logger } from '../utils/logger';

export const AuthCallback = () => {
  const navigate = useNavigate();
  const { handleCallback } = useSecurityManager();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleAuth = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const error = urlParams.get('error');
        const errorDescription = urlParams.get('error_description');
        const state = urlParams.get('state');
        const storedState = localStorage.getItem('twitch_auth_state');

        // Clear the stored state
        localStorage.removeItem('twitch_auth_state');

        // Verify state parameter to prevent CSRF attacks
        if (state !== storedState) {
          logger.error('auth', 'State mismatch - possible CSRF attack');
          setError('Authentication failed - invalid state');
          setTimeout(() => navigate('/', { replace: true }), 3000);
          return;
        }

        if (error || errorDescription) {
          const errorMessage = errorDescription || error || 'Unknown authentication error';
          logger.error('auth', 'Authentication error:', { error, description: errorDescription });
          setError(errorMessage);
          setTimeout(() => navigate('/', { replace: true }), 3000);
          return;
        }

        if (!code) {
          const message = 'No authorization code received';
          logger.error('auth', message);
          setError(message);
          setTimeout(() => navigate('/', { replace: true }), 3000);
          return;
        }

        await handleCallback(code);
        logger.info('auth', 'Authentication successful');
        navigate('/', { replace: true });
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Authentication failed';
        logger.error('auth', 'Error during authentication:', err);
        setError(errorMessage);
        setTimeout(() => navigate('/', { replace: true }), 3000);
      }
    };

    handleAuth();
  }, [navigate, handleCallback]);

  return (
    <div className="h-screen bg-[#0B0B14] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        {error ? (
          <div className="text-red-400 text-lg">{error}</div>
        ) : (
          <>
            <div className="text-indigo-400 text-lg">Authenticating with Twitch...</div>
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-400"></div>
          </>
        )}
      </div>
    </div>
  );
}; 