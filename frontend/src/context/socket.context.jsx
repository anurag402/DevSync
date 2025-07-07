import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { UserContext } from './user.context.jsx';

export const SocketContext = createContext();
export const useSocket = () => useContext(SocketContext);

const SocketProvider = ({ children }) => {
    const { user } = useContext(UserContext);
    const socketRef = useRef(null);
    const [onlineUsers, setOnlineUsers] = useState([]);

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
        socket.on('connect', () => console.log('Connected to socket'));
        socket.on('disconnect', () => console.log('Disconnected'));

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, [user]);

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
                updateFile
            }}
        >
            {children}
        </SocketContext.Provider>
    );
};

export default SocketProvider;
