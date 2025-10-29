import { useState, useEffect } from 'react';
import { AuthForm } from './components/AuthForm';
import { Dashboard } from './components/Dashboard';
import { InterviewRoom } from './components/InterviewRoom';
import { Toaster } from './components/ui/sonner';
import { createClient } from './utils/supabase/client';

type AppState = 'auth' | 'dashboard' | 'room';

export default function App() {
  const [appState, setAppState] = useState<AppState>('auth');
  const [accessToken, setAccessToken] = useState<string>('');
  const [userId, setUserId] = useState<string>('');
  const [sessionId, setSessionId] = useState<string>('');

  useEffect(() => {
    // Check for existing session
    const checkSession = async () => {
      const supabase = createClient();
      const { data: { session }, error } = await supabase.auth.getSession();

      if (session?.access_token) {
        setAccessToken(session.access_token);
        setUserId(session.user.id);
        
        // Check if there's a session ID in the URL
        const urlParams = new URLSearchParams(window.location.search);
        const urlSessionId = urlParams.get('session');
        
        if (urlSessionId) {
          setSessionId(urlSessionId);
          setAppState('room');
        } else {
          setAppState('dashboard');
        }
      }
    };

    checkSession();
  }, []);

  const handleAuthSuccess = (token: string, uid: string) => {
    setAccessToken(token);
    setUserId(uid);
    
    // Check if there's a session ID in the URL
    const urlParams = new URLSearchParams(window.location.search);
    const urlSessionId = urlParams.get('session');
    
    if (urlSessionId) {
      setSessionId(urlSessionId);
      setAppState('room');
    } else {
      setAppState('dashboard');
    }
  };

  const handleJoinSession = (sid: string) => {
    setSessionId(sid);
    setAppState('room');
  };

  const handleLeaveRoom = () => {
    setSessionId('');
    setAppState('auth');
    window.history.pushState({}, '', window.location.pathname);
  };

  return (
    <>
      {appState === 'auth' && (
        <AuthForm onAuthSuccess={handleAuthSuccess} />
      )}

      {appState === 'dashboard' && (
        <Dashboard
          accessToken={accessToken}
          userId={userId}
          onJoinSession={handleJoinSession}
        />
      )}

      {appState === 'room' && sessionId && (
        <InterviewRoom
          sessionId={sessionId}
          accessToken={accessToken}
          userId={userId}
          onLeave={handleLeaveRoom}
        />
      )}

      <Toaster />
    </>
  );
}
