import { useReducer, useRef, useEffect, useMemo, useCallback } from 'react';
import { AppSessionState, PeerState } from '../types';

export interface SessionState {
    appState: AppSessionState;
    isReconnecting: boolean;
    isIntentionalRestart: boolean;
    isRelayMode: boolean;
    isAudioCall: boolean;
    isVideoCall: boolean;
    isCalling: boolean;
    sessionQuality: 'Good' | 'Poor' | 'Disconnected';
    error: string | null;
    remotePeer: PeerState | null;
    sessionPassword: string;
    incomingCallRequest: 'audio' | 'video' | null;
    outgoingCallRequest: 'audio' | 'video' | null;
    isPeerRinging: boolean;
}

const initialState: SessionState = {
    appState: 'idle',
    isReconnecting: false,
    isIntentionalRestart: false,
    isRelayMode: false,
    isAudioCall: false,
    isVideoCall: false,
    isCalling: false,
    sessionQuality: 'Good',
    error: null,
    remotePeer: null,
    sessionPassword: '',
    incomingCallRequest: null,
    outgoingCallRequest: null,
    isPeerRinging: false,
};

export type SessionAction =
    | { type: 'SET_APP_STATE'; payload: AppSessionState }
    | { type: 'SET_RECONNECTING'; payload: boolean; isIntentional?: boolean }
    | { type: 'SET_RELAY_MODE'; payload: boolean }
    | { type: 'SET_CALL_STATE'; payload: { audio: boolean; video: boolean } }
    | { type: 'SET_QUALITY'; payload: 'Good' | 'Poor' | 'Disconnected' }
    | { type: 'SET_ERROR'; payload: string | null }
    | { type: 'SET_REMOTE_PEER'; payload: PeerState | null }
    | { type: 'UPDATE_PEER_SIGNAL'; payload: Partial<PeerState> }
    | { type: 'SET_PASSWORD'; payload: string }
    | { type: 'SET_INCOMING_CALL_REQUEST'; payload: 'audio' | 'video' | null }
    | { type: 'SET_OUTGOING_CALL_REQUEST'; payload: 'audio' | 'video' | null }
    | { type: 'SET_PEER_RINGING'; payload: boolean }
    | { type: 'START_CALL'; payload: { type: 'audio' | 'video'; isIncoming: boolean } }
    | { type: 'SET_INTENTIONAL_RESTART'; payload: boolean }
    | { type: 'RESET'; payload?: { keepError?: boolean } };

function sessionReducer(state: SessionState, action: SessionAction): SessionState {
    switch (action.type) {
        case 'SET_APP_STATE':
            if (state.appState === action.payload) return state;
            return { ...state, appState: action.payload };
        case 'SET_RECONNECTING':
            if (state.isReconnecting === action.payload && state.isIntentionalRestart === (action.isIntentional || false)) return state;
            return { ...state, isReconnecting: action.payload, isIntentionalRestart: action.isIntentional || false };
        case 'SET_RELAY_MODE':
            if (state.isRelayMode === action.payload) return state;
            return { ...state, isRelayMode: action.payload };
        case 'SET_CALL_STATE':
            if (state.isAudioCall === action.payload.audio && state.isVideoCall === action.payload.video) {
                return state;
            }
            return { ...state, isAudioCall: action.payload.audio, isVideoCall: action.payload.video, isCalling: action.payload.audio || action.payload.video };
        case 'SET_QUALITY':
            if (state.sessionQuality === action.payload) return state;
            return { 
                ...state, 
                sessionQuality: action.payload,
                remotePeer: state.remotePeer ? { ...state.remotePeer, quality: action.payload } : null
            };
        case 'SET_ERROR':
            if (state.error === action.payload) return state;
            return { ...state, error: action.payload };
        case 'SET_REMOTE_PEER':
            // Can't easily deep compare, but we can do a simple check if both are null
            if (state.remotePeer === null && action.payload === null) return state;
            return { ...state, remotePeer: action.payload };
        case 'UPDATE_PEER_SIGNAL':
            return {
                ...state,
                remotePeer: state.remotePeer 
                    ? { ...state.remotePeer, ...action.payload } 
                    : { id: 'peer', isMicOn: false, isCamOn: false, quality: state.sessionQuality, ...action.payload }
            };
        case 'SET_PASSWORD':
            if (state.sessionPassword === action.payload) return state;
            return { ...state, sessionPassword: action.payload };
        case 'SET_INCOMING_CALL_REQUEST':
            if (state.incomingCallRequest === action.payload) return state;
            return { ...state, incomingCallRequest: action.payload };
        case 'SET_OUTGOING_CALL_REQUEST':
            if (state.outgoingCallRequest === action.payload) return state;
            return { ...state, outgoingCallRequest: action.payload };
        case 'SET_PEER_RINGING':
            if (state.isPeerRinging === action.payload) return state;
            return { ...state, isPeerRinging: action.payload };
        case 'START_CALL':
            return {
                ...state,
                isAudioCall: action.payload.type === 'audio',
                isVideoCall: action.payload.type === 'video',
                isCalling: true,
                incomingCallRequest: action.payload.isIncoming ? null : state.incomingCallRequest,
                outgoingCallRequest: !action.payload.isIncoming ? null : state.outgoingCallRequest,
                isPeerRinging: false
            };
        case 'SET_INTENTIONAL_RESTART':
            if (state.isIntentionalRestart === action.payload) return state;
            return { ...state, isIntentionalRestart: action.payload };
        case 'RESET':
            const newError = action.payload?.keepError ? state.error : null;
            if (state.appState === initialState.appState && state.error === newError && state.remotePeer === null) {
                // Heuristic: if already idle and no error, don't reset
                return state;
            }
            return { ...initialState, error: newError };
        default:
            return state;
    }
}

export const useSessionState = () => {
    const [state, dispatch] = useReducer(sessionReducer, initialState);
    const appStateRef = useRef<AppSessionState>(state.appState);
    const isIntentionalRestartRef = useRef<boolean>(state.isIntentionalRestart);

    const wrappedDispatch = useCallback((action: SessionAction) => {
        if (action.type === 'SET_APP_STATE') {
            appStateRef.current = action.payload;
        } else if (action.type === 'SET_INTENTIONAL_RESTART') {
            isIntentionalRestartRef.current = action.payload;
        } else if (action.type === 'SET_RECONNECTING') {
            isIntentionalRestartRef.current = action.isIntentional || false;
        } else if (action.type === 'RESET') {
            appStateRef.current = 'idle';
            isIntentionalRestartRef.current = false;
        }
        dispatch(action);
    }, [dispatch]);

    useEffect(() => {
        appStateRef.current = state.appState;
    }, [state.appState]);

    useEffect(() => {
        isIntentionalRestartRef.current = state.isIntentionalRestart;
    }, [state.isIntentionalRestart]);

    return useMemo(() => ({ state, dispatch: wrappedDispatch, appStateRef, isIntentionalRestartRef }), [state, wrappedDispatch]);
};
