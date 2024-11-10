import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoonarrStudio from './LoonarrStudio';
import { AuthCallback } from './routes/AuthCallback';
import { validateEnv } from './utils/envValidation';

function App() {
  const [envError, setEnvError] = useState<string | null>(null);

  useEffect(() => {
    try {
      validateEnv();
    } catch (err) {
      setEnvError(err instanceof Error ? err.message : 'Environment validation failed');
    }
  }, []);

  if (envError) {
    return (
      <div className="h-screen bg-[#0B0B14] flex items-center justify-center">
        <div className="bg-red-500/10 text-red-400 p-4 rounded-lg max-w-md">
          <h2 className="text-lg font-semibold mb-2">Environment Error</h2>
          <p>{envError}</p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoonarrStudio />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
