import { useState } from 'react';
import { Plus, Video, Calendar, Clock } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { toast } from 'sonner@2.0.3';
import { projectId } from '../utils/supabase/info';

interface DashboardProps {
  accessToken: string;
  userId: string;
  onJoinSession: (sessionId: string) => void;
}

export function Dashboard({ accessToken, userId, onJoinSession }: DashboardProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [joinSessionId, setJoinSessionId] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleCreateSession = async () => {
    if (!sessionTitle.trim()) {
      toast.error('Please enter a session title');
      return;
    }

    setIsCreating(true);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-5f0c8237/sessions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ title: sessionTitle }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to create session');
      }

      const data = await response.json();
      toast.success('Session created successfully');
      setIsDialogOpen(false);
      setSessionTitle('');
      onJoinSession(data.session.id);
    } catch (error) {
      console.error('Error creating session:', error);
      toast.error('Failed to create session');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinSession = () => {
    if (!joinSessionId.trim()) {
      toast.error('Please enter a session ID');
      return;
    }

    onJoinSession(joinSessionId);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <h1 className="text-2xl">Interview Platform</h1>
          <p className="text-sm text-gray-600">Conduct seamless technical interviews with video, code, and whiteboard</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="grid md:grid-cols-2 gap-6 mb-12">
          {/* Create Session Card */}
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Video className="w-5 h-5 text-blue-600" />
                Start New Interview
              </CardTitle>
              <CardDescription>
                Create a new interview session and invite candidates
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="w-full" size="lg">
                    <Plus className="w-4 h-4 mr-2" />
                    Create Session
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create New Interview Session</DialogTitle>
                    <DialogDescription>
                      Enter a title for your interview session
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="session-title">Session Title</Label>
                      <Input
                        id="session-title"
                        placeholder="e.g., Frontend Developer Interview"
                        value={sessionTitle}
                        onChange={(e) => setSessionTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleCreateSession();
                          }
                        }}
                      />
                    </div>
                    <Button
                      onClick={handleCreateSession}
                      disabled={isCreating}
                      className="w-full"
                    >
                      {isCreating ? 'Creating...' : 'Create Session'}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>

          {/* Join Session Card */}
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-green-600" />
                Join Interview
              </CardTitle>
              <CardDescription>
                Join an existing interview session with a session ID
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="session-id">Session ID</Label>
                <Input
                  id="session-id"
                  placeholder="Enter session ID"
                  value={joinSessionId}
                  onChange={(e) => setJoinSessionId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleJoinSession();
                    }
                  }}
                />
              </div>
              <Button onClick={handleJoinSession} className="w-full" size="lg">
                Join Session
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <Video className="w-10 h-10 text-blue-600 mb-2" />
              <CardTitle>Video Conferencing</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-600">
                High-quality video and audio communication with multiple participants.
                Control your camera and microphone with ease.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Plus className="w-10 h-10 text-green-600 mb-2" />
              <CardTitle>Live Code Editor</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-600">
                Collaborative code editor with syntax highlighting and support for multiple
                programming languages. Run code in real-time.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Clock className="w-10 h-10 text-purple-600 mb-2" />
              <CardTitle>Interactive Whiteboard</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-600">
                Shared whiteboard with drawing tools. Host controls who can access
                and draw on the board during interviews.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
