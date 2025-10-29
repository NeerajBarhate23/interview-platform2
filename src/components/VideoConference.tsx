import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Video, VideoOff, Mic, MicOff, PhoneOff, Users, AlertCircle } from 'lucide-react';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '../utils/supabase/client';

interface Participant {
  id: string;
  name: string;
  stream?: MediaStream;
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
}

interface VideoConferenceProps {
  sessionId: string;
  userId: string;
  isHost: boolean;
}

interface PresenceMeta {
  userId: string;
  name: string;
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
}

interface SignalPayload {
  from: string;
  to: string;
  sdp?: string;
  type?: RTCSdpType;
  candidate?: RTCIceCandidateInit;
  isAudioEnabled?: boolean;
  isVideoEnabled?: boolean;
  userId?: string;
}

function MediaStreamVideo({
  stream,
  isLocal,
  className,
}: {
  stream: MediaStream | null;
  isLocal: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (element && stream) {
      element.srcObject = stream;
      const tryPlay = () => {
        element.play().catch((error: unknown) => {
          console.warn('Video playback prevented until user interaction:', error);
        });
      };

      if (element.readyState >= 2) {
        tryPlay();
      } else {
        element.onloadedmetadata = tryPlay;
      }
    }
    return () => {
      if (element) {
        element.srcObject = null;
        element.onloadedmetadata = null;
      }
    };
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={isLocal}
      className={className}
      style={isLocal ? { transform: 'scaleX(-1)' } : undefined}
    />
  );
}

export function VideoConference({ sessionId, userId, isHost }: VideoConferenceProps) {
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string>('');
  const [participants, setParticipants] = useState<Participant[]>([
    { id: userId, name: 'You', isAudioEnabled: true, isVideoEnabled: true }
  ]);
  const [channelReady, setChannelReady] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const supabase = useMemo(() => createClient(), []);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const remoteStreamsRef = useRef(new Map<string, MediaStream>());
  const callInitiatedRef = useRef(new Set<string>());
  const presenceMetaRef = useRef<PresenceMeta | null>(null);
  const hasTrackedPresenceRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioEnabledRef = useRef(true);
  const videoEnabledRef = useRef(true);
  const displayNameRef = useRef('Participant');

  const updateRemoteParticipant = useCallback(
    (remoteId: string, updates: Partial<Participant>) => {
      setParticipants((prev: Participant[]) => {
        const existingIndex = prev.findIndex((p: Participant) => p.id === remoteId);
        if (existingIndex === -1) {
          return [
            ...prev,
            {
              id: remoteId,
              name: updates.name ?? `Guest ${remoteId.slice(0, 4).toUpperCase()}`,
              isAudioEnabled: updates.isAudioEnabled ?? true,
              isVideoEnabled: updates.isVideoEnabled ?? Boolean(updates.stream),
              stream: updates.stream,
            },
          ];
        }

        const next = [...prev];
        next[existingIndex] = { ...next[existingIndex], ...updates };
        return next;
      });
    },
    []
  );

  const removeRemoteParticipant = useCallback(
    (remoteId: string) => {
      setParticipants((prev: Participant[]) =>
        prev.filter((p: Participant) => p.id === userId || p.id !== remoteId)
      );
    },
    [userId]
  );

  const cleanupPeer = useCallback(
    (remoteId: string) => {
      const peer = peersRef.current.get(remoteId);
      if (peer) {
        peer.ontrack = null;
        peer.onicecandidate = null;
        peer.onconnectionstatechange = null;
        peer.close();
        peersRef.current.delete(remoteId);
      }

      remoteStreamsRef.current.delete(remoteId);
      callInitiatedRef.current.delete(remoteId);
      removeRemoteParticipant(remoteId);
    },
    [removeRemoteParticipant]
  );

  const sendSignal = useCallback(
    (event: string, payload: Record<string, unknown>) => {
      const channel = channelRef.current;
      if (!channel) return;

      channel.send({
        type: 'broadcast',
        event,
        payload,
      });
    },
    []
  );

  const ensureLocalTracks = useCallback((peer: RTCPeerConnection) => {
    const media = localStreamRef.current;
    if (!media) return;

    const senders = peer.getSenders();
    media.getTracks().forEach((track: MediaStreamTrack) => {
      const existingSender = senders.find((sender) => sender.track?.kind === track.kind);
      if (existingSender) {
        if (existingSender.track !== track) {
          existingSender.replaceTrack(track).catch((error) => {
            console.error('Failed to replace local track:', error);
          });
        }
        return;
      }

      try {
        peer.addTrack(track, media);
      } catch (error) {
        console.error('Failed to add local track:', error);
      }
    });
  }, []);

  const broadcastMediaState = useCallback(
    (audio: boolean, video: boolean) => {
      const channel = channelRef.current;
      if (!channelReady || !channel) return;

      channel.send({
        type: 'broadcast',
        event: 'webrtc_media_state',
        payload: {
          userId,
          isAudioEnabled: audio,
          isVideoEnabled: video,
        },
      });
    },
    [channelReady, userId]
  );

  const syncPresence = useCallback(
    (overrides?: Partial<PresenceMeta>) => {
      if (!channelReady) return;

      const channel = channelRef.current;
      if (!channel) return;

      const current: PresenceMeta = {
        userId,
        name: displayNameRef.current,
        isAudioEnabled: audioEnabledRef.current,
        isVideoEnabled: videoEnabledRef.current,
        ...(presenceMetaRef.current ?? {}),
        ...overrides,
      };

      presenceMetaRef.current = current;

      channel.track(current);
      if (!hasTrackedPresenceRef.current) {
        hasTrackedPresenceRef.current = true;
      }
    },
    [channelReady, userId]
  );

  const shouldInitiateCall = useCallback(
    (remoteId: string) => {
      if (callInitiatedRef.current.has(remoteId)) return false;
      return userId > remoteId;
    },
    [userId]
  );

  const ensurePeerConnection = useCallback(
    (remoteId: string) => {
      let peer = peersRef.current.get(remoteId);
      if (peer) {
        ensureLocalTracks(peer);
        return peer;
      }

      peer = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      });

      ensureLocalTracks(peer);

      peer.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
        if (event.candidate) {
          sendSignal('webrtc_ice', {
            from: userId,
            to: remoteId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      peer.ontrack = (event: RTCTrackEvent) => {
        const [stream] = event.streams;
        if (!stream) return;

        remoteStreamsRef.current.set(remoteId, stream);
        updateRemoteParticipant(remoteId, {
          stream,
          isVideoEnabled: stream.getVideoTracks()[0]?.enabled ?? true,
          isAudioEnabled: stream.getAudioTracks()[0]?.enabled ?? true,
        });

        stream.getVideoTracks().forEach((track: MediaStreamTrack) => {
          track.onmute = () => updateRemoteParticipant(remoteId, { isVideoEnabled: false });
          track.onunmute = () => updateRemoteParticipant(remoteId, { isVideoEnabled: true });
        });

        stream.getAudioTracks().forEach((track: MediaStreamTrack) => {
          track.onmute = () => updateRemoteParticipant(remoteId, { isAudioEnabled: false });
          track.onunmute = () => updateRemoteParticipant(remoteId, { isAudioEnabled: true });
        });
      };

      peer.onconnectionstatechange = () => {
        if (['disconnected', 'failed', 'closed'].includes(peer?.connectionState ?? '')) {
          cleanupPeer(remoteId);
        }
      };

      peersRef.current.set(remoteId, peer);
      return peer;
    },
    [cleanupPeer, ensureLocalTracks, sendSignal, updateRemoteParticipant, userId]
  );

  const makeOffer = useCallback(
    async (remoteId: string, peer?: RTCPeerConnection) => {
      const connection = peer ?? peersRef.current.get(remoteId);
      const media = localStreamRef.current;
      if (!connection || !media) return;

      try {
        const offer = await connection.createOffer();
        await connection.setLocalDescription(offer);
        callInitiatedRef.current.add(remoteId);
        sendSignal('webrtc_offer', {
          from: userId,
          to: remoteId,
          sdp: offer.sdp ?? '',
          type: offer.type,
        });
      } catch (error) {
        console.error('Failed to create SDP offer:', error);
      }
    },
    [sendSignal, userId]
  );

  const handleOffer = useCallback(
    async ({ from, to, sdp, type }: SignalPayload) => {
      if (to !== userId || !sdp || !type) return;

      const peer = ensurePeerConnection(from);
      try {
        const description = new RTCSessionDescription({ type, sdp });
        await peer.setRemoteDescription(description);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        sendSignal('webrtc_answer', {
          from: userId,
          to: from,
          sdp: answer.sdp ?? '',
          type: answer.type,
        });
      } catch (error) {
        console.error('Failed to handle SDP offer:', error);
      }
    },
    [ensurePeerConnection, sendSignal, userId]
  );

  const handleAnswer = useCallback(
    async ({ from, to, sdp, type }: SignalPayload) => {
      if (to !== userId || !sdp || !type) return;

      const peer = peersRef.current.get(from);
      if (!peer) return;

      try {
        if (!peer.currentRemoteDescription) {
          const description = new RTCSessionDescription({ type, sdp });
          await peer.setRemoteDescription(description);
        }
      } catch (error) {
        console.error('Failed to handle SDP answer:', error);
      }
    },
    [userId]
  );

  const handleIceCandidate = useCallback(
    async ({ from, to, candidate }: SignalPayload) => {
      if (to !== userId || !candidate) return;

      const peer = ensurePeerConnection(from);
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        console.error('Failed to add ICE candidate:', error);
      }
    },
    [ensurePeerConnection, userId]
  );

  const handleMediaState = useCallback(
    (payload: SignalPayload) => {
      const remoteId = payload.userId ?? payload.from;
      if (!remoteId || remoteId === userId) return;
      updateRemoteParticipant(remoteId, {
        isAudioEnabled: payload.isAudioEnabled ?? true,
        isVideoEnabled: payload.isVideoEnabled ?? true,
      });
    },
    [updateRemoteParticipant, userId]
  );

  const handlePresenceSync = useCallback(() => {
    const channel = channelRef.current;
    if (!channel) return;

    const state = channel.presenceState<PresenceMeta>() as Record<string, PresenceMeta[]>;
    const remotes: Participant[] = [];

    Object.values(state).forEach((metas: PresenceMeta[]) => {
      metas.forEach((meta: PresenceMeta) => {
        if (!meta?.userId || meta.userId === userId) return;
        const stream = remoteStreamsRef.current.get(meta.userId) ?? null;
        remotes.push({
          id: meta.userId,
          name: meta.name || `Guest ${meta.userId.slice(0, 4).toUpperCase()}`,
          stream: stream ?? undefined,
          isAudioEnabled: meta.isAudioEnabled,
          isVideoEnabled: meta.isVideoEnabled && (stream ? stream.getVideoTracks()[0]?.enabled ?? true : meta.isVideoEnabled),
        });

        if (!peersRef.current.has(meta.userId)) {
          const peer = ensurePeerConnection(meta.userId);
          if (shouldInitiateCall(meta.userId)) {
            makeOffer(meta.userId, peer);
          }
        }
      });
    });

    remotes.sort((a, b) => a.name.localeCompare(b.name));

    setParticipants((prev: Participant[]) => {
      const localParticipant: Participant = {
        id: userId,
        name: 'You',
        stream: localStreamRef.current ?? undefined,
        isAudioEnabled: audioEnabledRef.current,
        isVideoEnabled: videoEnabledRef.current,
      };
      return [localParticipant, ...remotes];
    });
  }, [ensurePeerConnection, makeOffer, shouldInitiateCall, userId]);

  useEffect(() => {
    let stream: MediaStream | null = null;

    // Initialize local media stream
    const initializeMedia = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        
        setLocalStream(stream);
        localStreamRef.current = stream;
        setMediaError('');
        
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        audioEnabledRef.current = true;
        videoEnabledRef.current = true;
        syncPresence({ isAudioEnabled: true, isVideoEnabled: true });
        broadcastMediaState(true, true);
      } catch (error) {
        console.error('Error accessing media devices:', error);
        
        if (error instanceof Error) {
          if (error.name === 'NotAllowedError') {
            setMediaError('Camera and microphone access was denied. Please allow access in your browser settings to use video conferencing.');
          } else if (error.name === 'NotFoundError') {
            setMediaError('No camera or microphone found. Please connect a device to use video conferencing.');
          } else if (error.name === 'NotReadableError') {
            setMediaError('Camera or microphone is already in use by another application.');
          } else {
            setMediaError('Failed to access camera and microphone. Please check your device settings.');
          }
        } else {
          setMediaError('Failed to access camera and microphone. Please check your device settings.');
        }
        
        // Continue without video/audio
        setIsVideoEnabled(false);
        setIsAudioEnabled(false);
        audioEnabledRef.current = false;
        videoEnabledRef.current = false;
        syncPresence({ isAudioEnabled: false, isVideoEnabled: false });
        broadcastMediaState(false, false);
      }
    };

    initializeMedia();

    // Cleanup
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      localStreamRef.current = null;
    };
  }, [broadcastMediaState, syncPresence]);

  useEffect(() => {
    let isMounted = true;

    const loadUserProfile = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!isMounted) return;
  const name = data.user?.user_metadata?.name || data.user?.email || 'Participant';
  displayNameRef.current = name;
  syncPresence({ name });
      } catch (error: unknown) {
        console.error('Failed to load profile:', error);
      }
    };

    loadUserProfile();

    return () => {
      isMounted = false;
    };
  }, [supabase, syncPresence]);

  useEffect(() => {
    const channel = supabase.channel(`webrtc-session-${sessionId}`, {
      config: {
        presence: { key: userId },
        broadcast: { ack: true },
      },
    });

    channelRef.current = channel;
    hasTrackedPresenceRef.current = false;
    presenceMetaRef.current = null;

    channel
      .on('presence', { event: 'sync' }, handlePresenceSync)
      .on('presence', { event: 'join' }, handlePresenceSync)
      .on('presence', { event: 'leave' }, (payload: { key?: string }) => {
        const remoteId = payload.key;
        if (remoteId && remoteId !== userId) {
          cleanupPeer(remoteId);
          handlePresenceSync();
        }
      })
      .on('broadcast', { event: 'webrtc_offer' }, ({ payload }: { payload: unknown }) => handleOffer(payload as SignalPayload))
      .on('broadcast', { event: 'webrtc_answer' }, ({ payload }: { payload: unknown }) => handleAnswer(payload as SignalPayload))
      .on('broadcast', { event: 'webrtc_ice' }, ({ payload }: { payload: unknown }) => handleIceCandidate(payload as SignalPayload))
      .on('broadcast', { event: 'webrtc_media_state' }, ({ payload }: { payload: unknown }) => handleMediaState(payload as SignalPayload))
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          setChannelReady(true);
          handlePresenceSync();
        }
      });

    return () => {
      setChannelReady(false);
      channel.unsubscribe();
      channelRef.current = null;
      peersRef.current.forEach((peer: RTCPeerConnection) => peer.close());
      peersRef.current.clear();
      remoteStreamsRef.current.clear();
      callInitiatedRef.current.clear();
    };
  }, [cleanupPeer, handleAnswer, handleIceCandidate, handleMediaState, handleOffer, handlePresenceSync, sessionId, supabase, userId]);

  useEffect(() => {
    if (channelReady) {
      syncPresence();
      broadcastMediaState(audioEnabledRef.current, videoEnabledRef.current);
      handlePresenceSync();
    }
  }, [broadcastMediaState, channelReady, handlePresenceSync, syncPresence]);

  useEffect(() => {
    if (localStream) {
      localStreamRef.current = localStream;
      peersRef.current.forEach((peer: RTCPeerConnection) => ensureLocalTracks(peer));
      handlePresenceSync();
    }
  }, [ensureLocalTracks, handlePresenceSync, localStream]);

  useEffect(() => {
    setParticipants((prev: Participant[]) =>
      prev.map((participant: Participant) =>
        participant.id === userId
          ? {
              ...participant,
              stream: localStream ?? undefined,
              isAudioEnabled,
              isVideoEnabled,
            }
          : participant
      )
    );
  }, [isAudioEnabled, isVideoEnabled, localStream, userId]);

  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoEnabled(videoTrack.enabled);
        videoEnabledRef.current = videoTrack.enabled;
        syncPresence({ isVideoEnabled: videoTrack.enabled });
        broadcastMediaState(audioEnabledRef.current, videoTrack.enabled);
      }
    }
  };

  const toggleAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioEnabled(audioTrack.enabled);
        audioEnabledRef.current = audioTrack.enabled;
        syncPresence({ isAudioEnabled: audioTrack.enabled });
        broadcastMediaState(audioTrack.enabled, videoEnabledRef.current);
      }
    }
  };

  const endCall = () => {
    if (localStream) {
      localStream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
    }
    channelRef.current?.unsubscribe();
    window.location.reload();
  };

  const retryMediaAccess = async () => {
    setMediaError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      
      setLocalStream(stream);
      localStreamRef.current = stream;
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      
      setIsVideoEnabled(true);
      setIsAudioEnabled(true);
      audioEnabledRef.current = true;
      videoEnabledRef.current = true;
      syncPresence({ isAudioEnabled: true, isVideoEnabled: true });
      broadcastMediaState(true, true);
      peersRef.current.forEach((peer: RTCPeerConnection) => ensureLocalTracks(peer));
    } catch (error) {
      console.error('Error accessing media devices:', error);
      
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          setMediaError('Camera and microphone access was denied. Please allow access in your browser settings to use video conferencing.');
        } else if (error.name === 'NotFoundError') {
          setMediaError('No camera or microphone found. Please connect a device to use video conferencing.');
        } else if (error.name === 'NotReadableError') {
          setMediaError('Camera or microphone is already in use by another application.');
        } else {
          setMediaError('Failed to access camera and microphone. Please check your device settings.');
        }
      } else {
        setMediaError('Failed to access camera and microphone. Please check your device settings.');
      }
    }
  };

  return (
    <div className="h-full flex flex-col bg-gray-900">
      {/* Media Error Alert */}
      {mediaError && (
        <div className="p-4">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Media Access Error</AlertTitle>
            <AlertDescription className="mt-2 space-y-2">
              <p>{mediaError}</p>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={retryMediaAccess}
                className="mt-2 bg-white hover:bg-gray-100 text-red-600 border-red-200"
              >
                Retry Access
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )}
      
      {/* Video Grid */}
      <div className="flex-1 p-4 grid grid-cols-2 gap-4 overflow-auto">
  {participants.map((participant: Participant) => (
          <div key={participant.id} className="relative bg-gray-800 rounded-lg overflow-hidden aspect-video">
            {participant.id === userId ? (
              <>
                {isVideoEnabled && localStream ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                    style={{ transform: 'scaleX(-1)' }}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gray-700">
                    <div className="w-20 h-20 rounded-full bg-blue-600 flex items-center justify-center text-2xl text-white">
                      {participant.name[0]}
                    </div>
                  </div>
                )}
              </>
            ) : participant.stream ? (
              <>
                <MediaStreamVideo
                  stream={participant.stream || null}
                  isLocal={false}
                  className={`w-full h-full object-cover ${participant.isVideoEnabled ? '' : 'opacity-0'}`}
                />
                {!participant.isVideoEnabled && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gray-700">
                    <div className="w-20 h-20 rounded-full bg-green-600 flex items-center justify-center text-2xl text-white">
                      {participant.name[0]?.toUpperCase()}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-700">
                <div className="w-20 h-20 rounded-full bg-green-600 flex items-center justify-center text-2xl text-white">
                  {participant.name[0]?.toUpperCase()}
                </div>
              </div>
            )}
            
            {/* Participant Info */}
            <div className="absolute bottom-3 left-3 flex items-center gap-2">
              <Badge variant="secondary" className="bg-black/50 text-white">
                {participant.name}
                {participant.id === userId && isHost && ' (Host)'}
              </Badge>
              {!participant.isAudioEnabled && (
                <Badge variant="destructive" className="bg-red-600">
                  <MicOff className="w-3 h-3" />
                </Badge>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="p-4 bg-gray-950 flex items-center justify-center gap-3">
        <Button
          variant={isAudioEnabled ? "secondary" : "destructive"}
          size="lg"
          onClick={toggleAudio}
          className="rounded-full w-14 h-14"
        >
          {isAudioEnabled ? <Mic /> : <MicOff />}
        </Button>
        
        <Button
          variant={isVideoEnabled ? "secondary" : "destructive"}
          size="lg"
          onClick={toggleVideo}
          className="rounded-full w-14 h-14"
        >
          {isVideoEnabled ? <Video /> : <VideoOff />}
        </Button>
        
        <Button
          variant="destructive"
          size="lg"
          onClick={endCall}
          className="rounded-full w-14 h-14"
        >
          <PhoneOff />
        </Button>

        <div className="ml-auto flex items-center gap-2 text-white">
          <Users className="w-5 h-5" />
          <span>{participants.length}</span>
        </div>
      </div>
    </div>
  );
}
