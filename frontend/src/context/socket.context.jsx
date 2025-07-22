import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { UserContext } from './user.context.jsx';

export const SocketContext = createContext();
export const useSocket = () => useContext(SocketContext);

const SocketProvider = ({ children }) => {
    const { user } = useContext(UserContext);
    const socketRef = useRef(null);
    const [onlineUsers, setOnlineUsers] = useState([]);
    const [callUsers, setCallUsers] = useState([]);
    const [localStream, setLocalStream] = useState(null);
    const [remoteStreams, setRemoteStreams] = useState({});
    const peerConnections = useRef({});
    useEffect(() => {
        if (!user || socketRef.current) return;

        const socket = io(import.meta.env.VITE_API_URL, {
            auth: {
                token: localStorage.getItem('token'),
            },
            query: {
                userId: user._id,
            },
        });

        socketRef.current = socket;

        socket.on('online-users', (userIds) => {
            setOnlineUsers(userIds);
        });
        socket.on('call-users-updated', (users) => {
            console.log("in call users: ", users);
            setCallUsers(users);
        });

        socket.on('connect', () => console.log('Connected to socket'));
        socket.on('disconnect', () => console.log('Disconnected'));

        return () => {
            socketRef.current.off('existing-peers');
            socketRef.current.off('user-joined');
            socketRef.current.off('signal');
            socketRef.current.off('user-left');
            socket.disconnect();
            socketRef.current = null;
        };
    }, [user]);


    const STUN_SERVERS = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

    const joinCall = async (projectId) => {
        if (!socketRef.current || !projectId) return;

        let stream = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            setLocalStream(stream);
        } catch (err) {
            console.warn("Listener only mode (no mic)", err);
        }

        setupSignalling(projectId, stream);

        socketRef.current.emit('join-call', projectId);
    };

    const leaveCall = (projectId) => {
        if (!socketRef.current || !projectId) return;
        socketRef.current.emit('leave-call', projectId);

        Object.values(peerConnections.current).forEach(pc => pc.close());
        peerConnections.current = {};

        setRemoteStreams({});
        if (localStream) {
            localStream.getTracks().forEach(t => t.stop());
            setLocalStream(null);
        }
    };

    function setupSignalling(projectId, stream) {
        if (!socketRef.current) return;

        socketRef.current.on('existing-peers', ({ peers }) => {
            peers.forEach(peerId => createOffer(projectId, peerId, stream));
        });

        socketRef.current.on('user-joined', ({ projectId, peerId }) => {
            console.log("User joined (no offer):", peerId);
        });

        socketRef.current.on('signal', ({ from: peerId, projectId: pid, data }) => {
            handleSignal(peerId, data, pid, stream);
        });

        socketRef.current.on('user-left', ({ peerId }) => {
            if (peerConnections.current[peerId]) {
                peerConnections.current[peerId].close();
                delete peerConnections.current[peerId];
            }
            setRemoteStreams(rs => {
                const { [peerId]: _, ...rest } = rs;
                return rest;
            });
        });

        return () => {
            socketRef.current.off('existing-peers');
            socketRef.current.off('user-joined');
            socketRef.current.off('signal');
            socketRef.current.off('user-left');
        };
    }

    function createPeerConnection(projectId, peerId, stream) {
        const pc = new RTCPeerConnection(STUN_SERVERS);
        pc.pendingCandidates = [];
        if (stream) {
            stream.getTracks().forEach(t => pc.addTrack(t, stream));
        } else {
            pc.addTransceiver('audio', { direction: 'recvonly' });
        }

        pc.ontrack = evt => {
            setRemoteStreams(rs => ({ ...rs, [peerId]: evt.streams[0] }));
        };

        pc.onicecandidate = evt => {
            if (evt.candidate) {
                socketRef.current.emit('signal', {
                    projectId,
                    to: peerId,
                    data: { type: 'candidate', candidate: evt.candidate }
                });
            }
        };

        peerConnections.current[peerId] = pc;
        return pc;
    }

    async function createOffer(projectId, peerId, stream) {
        const pc = createPeerConnection(projectId, peerId, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current.emit('signal', {
            projectId,
            to: peerId,
            data: { type: 'offer', sdp: pc.localDescription }
        });
    }

    async function handleSignal(peerId, data, projectId, stream) {
        let pc = peerConnections.current[peerId] || createPeerConnection(projectId, peerId, stream);

        if (data.type === 'offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

            pc.pendingCandidates.forEach(c => pc.addIceCandidate(c));
            pc.pendingCandidates.length = 0;

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socketRef.current.emit('signal', {
                projectId,
                to: peerId,
                data: { type: 'answer', sdp: pc.localDescription }
            });

        } else if (data.type === 'answer') {
            if (pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

                pc.pendingCandidates.forEach(c => pc.addIceCandidate(c));
                pc.pendingCandidates.length = 0;
            } else {
                console.warn("Unexpected state for answer:", pc.signalingState);
            }

        } else if (data.type === 'candidate') {
            const cand = new RTCIceCandidate(data.candidate);

            if (!pc.remoteDescription || !pc.remoteDescription.type) {
                pc.pendingCandidates.push(cand);
            } else {
                try {
                    await pc.addIceCandidate(cand);
                } catch (e) {
                    console.error('ICE candidate error', e);
                }
            }
        }
    }


    const sendMessage = (event, data) => {
        socketRef.current?.emit(event, data);
    };

    const receiveMessage = (event, callback) => {
        socketRef.current?.on(event, callback);
    };

    const joinProjectRoom = (projectId) => {
        if (socketRef.current && projectId) {
            socketRef.current.emit('join-project', projectId);
        }
    };

    const leaveProjectRoom = (projectId) => {
        if (socketRef.current && projectId) {
            socketRef.current.emit('leave-project', projectId);
        }
    };

    const updateFile = ({ projectId, fileName, contents }) => {
        if (socketRef.current && projectId && fileName) {
            socketRef.current.emit('update-file', {
                projectId,
                fileName,
                contents,
            });
        }
    };


    return (
        <SocketContext.Provider
            value={{
                socket: socketRef.current,
                sendMessage,
                receiveMessage,
                joinProjectRoom,
                leaveProjectRoom,
                onlineUsers,
                updateFile,
                localStream,
                remoteStreams,
                joinCall,
                leaveCall,
                callUsers
            }}
        >
            {children}
        </SocketContext.Provider>
    );
};

export default SocketProvider;
