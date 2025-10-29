import { useState, useEffect, useCallback } from 'react';
import { Code, PenTool, Video, LogOut } from 'lucide-react';
import { Button } from './ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable';
import { VideoConference } from './VideoConference';
import { CodeEditor } from './CodeEditor';
import { Whiteboard } from './Whiteboard';
import { ParticipantPanel } from './ParticipantPanel';
import { toast } from 'sonner@2.0.3';
import { createClient } from '../utils/supabase/client';
import { projectId } from '../utils/supabase/info';

interface InterviewRoomProps {
  sessionId: string;
  accessToken: string;
  userId: string;
  onLeave: () => void;
}

interface SessionData {
  id: string;
  title: string;
  hostId: string;
  hostName: string;
  participants: string[];
  whiteboardAccess: string[];
  code: string;
  language: string;
}

export function InterviewRoom({ sessionId, accessToken, userId, onLeave }: InterviewRoomProps) {
  const [session, setSession] = useState<SessionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('code');

  const loadSession = useCallback(async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-5f0c8237/sessions/${sessionId}`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Failed to load session');
      }

      const data = await response.json();
      setSession(data.session);
      setIsLoading(false);
    } catch (error) {
      console.error('Error loading session:', error);
      toast.error('Failed to load session');
      setIsLoading(false);
    }
  }, [sessionId, accessToken]);

  useEffect(() => {
    loadSession();
    
    // Poll for session updates every 2 seconds
    const interval = setInterval(loadSession, 2000);
    
    return () => clearInterval(interval);
  }, [loadSession]);

  const handleWhiteboardAccessChange = (userId: string, hasAccess: boolean) => {
    if (!session) return;
    
    setSession({
      ...session,
      whiteboardAccess: hasAccess
        ? [...session.whiteboardAccess, userId]
        : session.whiteboardAccess.filter(id => id !== userId),
    });
  };

  const handleLeave = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    onLeave();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p>Loading interview room...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg mb-4">Session not found</p>
          <Button onClick={onLeave}>Go Back</Button>
        </div>
      </div>
    );
  }

  const isHost = session.hostId === userId;
  const hasWhiteboardAccess = session.whiteboardAccess.includes(userId);

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl">{session.title}</h1>
          <p className="text-sm text-gray-600">
            {isHost ? 'You are the host' : `Host: ${session.hostName}`}
          </p>
        </div>
        <Button variant="outline" onClick={handleLeave}>
          <LogOut className="w-4 h-4 mr-2" />
          Leave
        </Button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal">
          {/* Left Panel - Video Conference */}
          <ResizablePanel defaultSize={30} minSize={25}>
            <div className="h-full bg-gray-900">
              <VideoConference
                sessionId={sessionId}
                userId={userId}
                isHost={isHost}
              />
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Middle Panel - Code Editor & Whiteboard */}
          <ResizablePanel defaultSize={45} minSize={30}>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
              <div className="bg-white border-b px-4">
                <TabsList>
                  <TabsTrigger value="code" className="flex items-center gap-2">
                    <Code className="w-4 h-4" />
                    Code Editor
                  </TabsTrigger>
                  <TabsTrigger value="whiteboard" className="flex items-center gap-2">
                    <PenTool className="w-4 h-4" />
                    Whiteboard
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="code" className="flex-1 m-0">
                <CodeEditor
                  sessionId={sessionId}
                  accessToken={accessToken}
                  initialCode={session.code}
                  initialLanguage={session.language}
                />
              </TabsContent>

              <TabsContent value="whiteboard" className="flex-1 m-0">
                <Whiteboard
                  sessionId={sessionId}
                  accessToken={accessToken}
                  hasAccess={hasWhiteboardAccess}
                />
              </TabsContent>
            </Tabs>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Right Panel - Participants */}
          <ResizablePanel defaultSize={25} minSize={20}>
            <div className="h-full p-4 bg-white overflow-auto">
              <ParticipantPanel
                sessionId={sessionId}
                accessToken={accessToken}
                userId={userId}
                isHost={isHost}
                whiteboardAccess={session.whiteboardAccess}
                onWhiteboardAccessChange={handleWhiteboardAccessChange}
              />
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  );
}
