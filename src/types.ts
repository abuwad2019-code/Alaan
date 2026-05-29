
export enum PagerMode {
  OFF = 'OFF',
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
}

// --- Schedule Types ---
export interface TimeSlot {
  start: string; // HH:mm format
  end: string;   // HH:mm format
}

export interface PagerSchedule {
  enabled: boolean;
  days: {
    [dayIndex: string]: TimeSlot[]; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  };
}

// --- Application Views ---
export enum AppView {
  ONBOARDING = 'ONBOARDING',
  HOME = 'HOME',
  
  // Online Host Flow
  HOST_WAITING = 'HOST_WAITING',
  HOST_INCOMING = 'HOST_INCOMING',
  
  // Online Join Flow
  JOIN_ENTER_CODE = 'JOIN_ENTER_CODE',
  
  // Active Session (Shared)
  SESSION_ACTIVE = 'SESSION_ACTIVE',
  
  // Offline Flow
  OFFLINE_MODE = 'OFFLINE_MODE',
  
  // Admin Flow
  ADMIN = 'ADMIN',
}

// --- Messaging Types ---
export enum MessageType {
  TEXT = 'TEXT',
  SYSTEM = 'SYSTEM',
  SIGNAL = 'SIGNAL', // For state updates (Mic/Cam/Screen)
  FILE = 'FILE', // Generic file message
  FILE_START = 'FILE_START',
  FILE_CHUNK = 'FILE_CHUNK',
  FILE_END = 'FILE_END',
  REACTION = 'REACTION',
  PAGER = 'PAGER',
  DELIVERY_ACK = 'DELIVERY_ACK',
  DELETE = 'DELETE',
  EDIT = 'EDIT',
  BYE = 'BYE',
}

export type MessageSender = 'me' | 'peer' | 'system' | 'host' | 'guest';

export interface ChatMessage {
  id: string;
  type: MessageType;
  sender: MessageSender;
  content: string; // Text content or metadata
  timestamp: number;
  
  // Reply
  replyTo?: {
    id: string;
    sender: MessageSender;
    type: MessageType;
    content: string;
  };

  // Status
  status?: 'pending' | 'sent' | 'delivered' | 'read';
  isDeleted?: boolean;
  deletedBy?: 'me' | 'peer';
  isEdited?: boolean;
  
  // File Metadata (Optional)
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  
  // Chunking (Optional)
  chunkIndex?: number;
  totalChunks?: number;
}

// --- Signaling Types (Firebase) ---
export type SessionStatus = 'idle' | 'initializing' | 'waiting' | 'joining' | 'handshaking' | 'joined' | 'connected' | 'rejected' | 'ended' | 'ice_restarting' | 'resetting';

export type AppSessionState = 
  | 'idle' 
  | 'waiting_for_guest' 
  | 'incoming_call'     
  | 'waiting_for_host'  
  | 'connecting_p2p'    
  | 'active'            
  | 'error';

export type CallState = 'idle' | 'calling' | 'connecting' | 'incoming' | 'active' | 'requesting';
export type CallType = 'audio' | 'video' | null;

export interface SessionData {
  status: SessionStatus;
  offer?: RTCSessionDescriptionInit;
  answer?: RTCSessionDescriptionInit;
  hostPK?: string; // Host's Public Key for ECDH
  guestPK?: string; // Guest's Public Key for ECDH
  hostName?: string;
  guestName?: string;
  hostCandidates?: Record<string, RTCIceCandidateInit>;
  guestCandidates?: Record<string, RTCIceCandidateInit>;
  createdAt: number;
  lastActive?: number;
}

export type CallSignalContent = 
  | 'CALL_REQUEST' 
  | 'CALL_CANCELLED'
  | 'CALL_OFFER'
  | 'RINGING' 
  | 'BUSY' 
  | 'CALL_ACCEPTED' 
  | 'CALL_CONFIRMED' 
  | 'CALL_REJECTED' 
  | 'CALL_ENDED' 
  | 'CALL_PING' 
  | 'CALL_PONG' 
  | 'MIC_ON' 
  | 'MIC_OFF' 
  | 'CAM_ON' 
  | 'CAM_OFF'
  | 'RENEGOTIATE_OFFER'
  | 'RENEGOTIATE_ANSWER';

export interface CallSignal {
  type?: MessageType.SIGNAL;
  content: CallSignalContent;
  callType?: 'audio' | 'video';
  sdp?: { type: RTCSdpType; sdp: string };
  sender?: string;
  timestamp?: number;
}

// --- Peer Data ---
export interface PeerState {
  id: string;
  name?: string;
  isMicOn: boolean;
  isCamOn: boolean;
  quality: 'Good' | 'Poor' | 'Disconnected';
  identityStatus?: 'trusted' | 'new_peer' | 'untrusted_key_changed' | 'pending';
}

export interface RemotePeerData {
  id: string;
  stream?: MediaStream | null;
  isMicOn?: boolean;
  isCamOn?: boolean;
  quality?: 'Good' | 'Poor' | 'Disconnected';
  identityStatus?: 'trusted' | 'new_peer' | 'untrusted_key_changed' | 'pending';
}

export interface BaseSessionContext {
  messages: ChatMessage[];
  isReconnecting: boolean;
  isIntentionalRestart?: boolean;
  lastReaction: { emoji: string; timestamp: number } | null;
  fileTransferProgress: Record<string, { progress: number; fileName: string; direction: 'incoming' | 'outgoing' }>;
  
  sendMessage: (content: string | ArrayBuffer | File, type?: MessageType, extra?: any) => void;
  sendReaction: (emoji: string) => void;
  deleteMessage: (id: string) => void;
  editMessage?: (id: string, newContent: string) => void;
  cleanup: (deleteFromFirebase?: boolean, keepError?: boolean) => void;
  
  appState?: AppSessionState;
  isRelayMode?: boolean;
  remotePeer?: PeerState | null;
  remoteStream?: MediaStream | null;
  updateStream?: (stream: MediaStream) => Promise<void>;
  broadcastSignal: (signal: string) => void;
  skipToChat?: () => void;
  requestCall?: (type: 'audio' | 'video') => void;
  acceptCallRequest?: () => void;
  rejectCallRequest?: () => void;
  incomingCallRequest?: 'audio' | 'video' | null;
  outgoingCallRequest?: 'audio' | 'video' | null;
  isAudioCall?: boolean;
  isVideoCall?: boolean;
  isPeerRinging?: boolean;
  toggleAudio?: (enabled?: boolean) => void;
  toggleVideo?: (enabled?: boolean) => void;
  flipCamera?: () => Promise<void>;

  // Offline Call Features
  callState?: CallState;
  callType?: CallType;
  isMicOn?: boolean;
  isCamOn?: boolean;
  isSpeakerOn?: boolean;
  toggleSpeaker?: () => void;
  localStream?: MediaStream | null;
  endCall?: () => void;
  isBackCamera?: boolean;
  switchCamera?: () => void;
  media?: any;
}

// --- Ringtone Types ---
export type RingtoneType = 'alaan' | 'emergency' | 'urgent' | 'important' | 'alert' | 'custom';

export interface RingtoneTemplate {
  id: RingtoneType;
  label: string;
  iconName: string; 
  color: string;
  desc: string;
  soundConfig: {
    waveType: 'sine' | 'square' | 'sawtooth' | 'triangle' | 'custom';
    baseFreq: number;
    targetFreq: number;
    duration: number; 
    interval: number; 
    ramp: 'linear' | 'exponential' | 'none';
  }
}

export interface FloatingEmoji {
    id: number;
    emoji: string;
    type?: 'emoji' | 'icon' | 'image' | 'text';
    left: number;
    rotateStart: number;
    rotateEnd: number;
}

// --- Sticker Types ---
export interface Sticker {
  id: string;
  content: string; // Emoji, Lucide icon name, Text content, or Base64/URL
  type: 'emoji' | 'icon' | 'image' | 'text';
  label?: string;
}

export interface StickerCollection {
  id: string;
  name: string;
  stickers: Sticker[];
  isCustom?: boolean;
}

// --- Admin & Feedback Types ---
export interface UserFeedback {
  id: string;
  userId: string;
  userName: string;
  message: string;
  timestamp: number;
  deviceInfo?: string;
  status: 'new' | 'read' | 'replied';
}

export interface AppLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: number;
  userId?: string;
  stack?: string;
  context?: string;
}

// --- Dynamic Firebase Config Types ---
export interface FirebaseConfigData {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  databaseURL?: string;
  firestoreDatabaseId?: string;
}

export interface RemoteConfig {
  id: string;
  name: string;
  config: FirebaseConfigData;
  createdAt: number;
}

export interface ActiveConfig {
  activeId: string | null;
}
