import { useState } from 'react';
import { Users, UserCheck, UserX, Copy, Check } from 'lucide-react';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Switch } from './ui/switch';
import { toast } from 'sonner@2.0.3';
import { projectId } from '../utils/supabase/info';

interface Participant {
  id: string;
  name: string;
  isHost: boolean;
}

interface ParticipantPanelProps {
  sessionId: string;
  accessToken: string;
  userId: string;
  isHost: boolean;
  whiteboardAccess: string[];
  onWhiteboardAccessChange: (userId: string, hasAccess: boolean) => void;
}

export function ParticipantPanel({
  sessionId,
  accessToken,
  userId,
  isHost,
  whiteboardAccess,
  onWhiteboardAccessChange,
}: ParticipantPanelProps) {
  const [participants] = useState<Participant[]>([
    { id: userId, name: 'You', isHost },
  ]);
  const [isCopied, setIsCopied] = useState(false);

  const handleWhiteboardAccessToggle = async (participantId: string, hasAccess: boolean) => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-5f0c8237/sessions/${sessionId}/whiteboard-access`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ userId: participantId, hasAccess }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to update whiteboard access');
      }

      onWhiteboardAccessChange(participantId, hasAccess);
      toast.success(`Whiteboard access ${hasAccess ? 'granted' : 'revoked'}`);
    } catch (error) {
      console.error('Error updating whiteboard access:', error);
      toast.error('Failed to update whiteboard access');
    }
  };

  const copySessionLink = () => {
    const link = `${window.location.origin}?session=${sessionId}`;
    navigator.clipboard.writeText(link);
    setIsCopied(true);
    toast.success('Session link copied to clipboard');
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Users className="w-5 h-5" />
          Participants ({participants.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Session Link */}
        <div className="space-y-2">
          <p className="text-sm">Session ID:</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 bg-gray-100 rounded text-sm truncate">
              {sessionId}
            </code>
            <Button variant="outline" size="sm" onClick={copySessionLink}>
              {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
          <p className="text-xs text-gray-500">
            Share this link with participants to join the interview
          </p>
        </div>

        {/* Participants List */}
        <div className="space-y-2">
          <p className="text-sm">Active Participants:</p>
          {participants.map((participant) => (
            <div
              key={participant.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm">
                  {participant.name[0].toUpperCase()}
                </div>
                <div>
                  <p className="text-sm">{participant.name}</p>
                  {participant.isHost && (
                    <Badge variant="secondary" className="text-xs">Host</Badge>
                  )}
                </div>
              </div>

              {isHost && !participant.isHost && (
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-600 flex items-center gap-2">
                    <Switch
                      checked={whiteboardAccess.includes(participant.id)}
                      onCheckedChange={(checked) =>
                        handleWhiteboardAccessToggle(participant.id, checked)
                      }
                    />
                    Whiteboard
                  </label>
                </div>
              )}

              {!isHost && participant.id === userId && (
                <Badge variant={whiteboardAccess.includes(userId) ? "default" : "secondary"}>
                  {whiteboardAccess.includes(userId) ? (
                    <>
                      <UserCheck className="w-3 h-3 mr-1" />
                      Whiteboard Access
                    </>
                  ) : (
                    <>
                      <UserX className="w-3 h-3 mr-1" />
                      No Access
                    </>
                  )}
                </Badge>
              )}
            </div>
          ))}
        </div>

        {/* Instructions */}
        <div className="pt-4 border-t">
          <p className="text-xs text-gray-600">
            {isHost ? (
              <>
                As the host, you can control who has access to the whiteboard.
                Toggle the switch next to each participant's name to grant or revoke access.
              </>
            ) : (
              <>
                You are in an interview session. The host controls your access to the whiteboard.
              </>
            )}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
