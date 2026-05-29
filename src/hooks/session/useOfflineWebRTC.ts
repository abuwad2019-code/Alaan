import { useRef, useCallback, MutableRefObject } from 'react';
import { compressSignal, decompressSignal } from '../../utils/offlineUtils';
import { CallState } from '../../types';

export const useOfflineWebRTC = (
    localIP: string,
    peerIPRef: MutableRefObject<string | null>,
    cleanup: () => void,
    onDataChannel: (channel: RTCDataChannel) => void,
    onTrack: (stream: MediaStream) => void
) => {
    const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
    const candidateQueueRef = useRef<RTCIceCandidateInit[]>([]);
    const makingOfferRef = useRef(false);
    const ignoreOfferRef = useRef(false);

    const initPeer = useCallback(() => {
        if (peerConnectionRef.current) {
            try {
                peerConnectionRef.current.close();
            } catch (e) {}
        }

        const pc = new RTCPeerConnection({
            iceServers: [], 
            iceCandidatePoolSize: 10,
            bundlePolicy: 'max-bundle',
            rtcpMuxPolicy: 'require',
            // @ts-ignore
            sdpSemantics: 'unified-plan'
        });
        peerConnectionRef.current = pc;

        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
                console.log("OFFLINE: Peer connected directly!");
                candidateQueueRef.current = [];
            }
            if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
                console.log("OFFLINE: Peer disconnected");
                cleanup();
            }
        };

        pc.ondatachannel = (event) => {
            onDataChannel(event.channel);
        };

        pc.ontrack = (event) => {
            console.log("OFFLINE: ontrack event kind:", event.track.kind);
            // Instead of trusting event.streams (which can overwrite when audio/video arrive separately),
            // build a unified stream from all current receivers on the connection.
            const allTracks = pc.getReceivers().map(r => r.track).filter(t => t);
            const unifiedStream = new MediaStream(allTracks);
            onTrack(unifiedStream);
        };

        return pc;
    }, [cleanup, onDataChannel, onTrack]);

    const createOfferUDP = useCallback(async (
        createChannels: (pc: RTCPeerConnection) => void
    ) => {
        const pc = initPeer();
        createChannels(pc);

        makingOfferRef.current = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        makingOfferRef.current = false;

        return new Promise<string>((resolve, reject) => {
            const timeout = setTimeout(() => {
                resolve(compressSignal({ sdp: pc.localDescription, ip: localIP }));
            }, 3000); // 3 seconds is usually enough for local networks

            const handleIceComplete = () => {
                clearTimeout(timeout);
                resolve(compressSignal({ sdp: pc.localDescription, ip: localIP }));
            };

            if (pc.iceGatheringState === 'complete') {
                handleIceComplete();
            } else {
                pc.onicegatheringstatechange = () => {
                    if (pc.iceGatheringState === 'complete') handleIceComplete();
                };
                pc.onicecandidate = (e) => {
                    if (!e.candidate) handleIceComplete();
                };
            }
        });
    }, [initPeer, localIP]);

    const handleAnswer = useCallback(async (data: string, signalingIP?: string) => {
        try {
            const payload = decompressSignal(data);
            const answer = payload.sdp || payload;
            
            const ip = signalingIP || payload.ip;
            if (ip) {
                peerIPRef.current = ip;
            }

            const pc = peerConnectionRef.current;
            if (!pc) return;

            if (pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(new RTCSessionDescription(typeof answer === 'string' ? JSON.parse(answer) : answer));

                if (payload.candidates) {
                    for (const cand of payload.candidates) {
                        try {
                            const syntheticCandidate = new RTCIceCandidate({
                                candidate: cand,
                                sdpMid: '0', 
                                sdpMLineIndex: 0
                            });
                            await pc.addIceCandidate(syntheticCandidate);
                        } catch(e) {}
                    }
                }
            }
        } catch (e) {
            cleanup();
        }
    }, [cleanup, peerIPRef]);

    const handleOfferUDP = useCallback(async (
        scannedData: string, 
        signalingIP: string | undefined
    ) => {
        try {
            const payload = decompressSignal(scannedData);
            const offer = payload.sdp || payload;
            
            const ip = signalingIP || payload.ip;
            if (ip) peerIPRef.current = ip;

            const pc = initPeer();
            await pc.setRemoteDescription(new RTCSessionDescription(typeof offer === 'string' ? JSON.parse(offer) : offer));
            
            if (ip) {
                try {
                    await pc.addIceCandidate(new RTCIceCandidate({
                        candidate: `candidate:1 1 UDP 2122260223 ${ip} 49152 typ host`,
                        sdpMid: "0",
                        sdpMLineIndex: 0
                    }));
                } catch(e) {}
            }

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            
            return new Promise<string>((resolve) => {
                const timeout = setTimeout(() => {
                    resolve(compressSignal({ sdp: pc.localDescription, ip: localIP }));
                }, 3000);

                const handleIceComplete = () => {
                    clearTimeout(timeout);
                    resolve(compressSignal({ sdp: pc.localDescription, ip: localIP }));
                };

                if (pc.iceGatheringState === 'complete') {
                    handleIceComplete();
                } else {
                    pc.onicegatheringstatechange = () => {
                        if (pc.iceGatheringState === 'complete') handleIceComplete();
                    };
                    pc.onicecandidate = (e) => {
                        if (!e.candidate) handleIceComplete();
                    };
                }
            });
        } catch (e) {
            cleanup();
            throw e;
        }
    }, [initPeer, localIP, peerIPRef, cleanup]);

    return {
        peerConnectionRef,
        candidateQueueRef,
        makingOfferRef,
        ignoreOfferRef,
        initPeer,
        createOfferUDP,
        handleAnswer,
        handleOfferUDP
    };
};
