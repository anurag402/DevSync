import 'dotenv/config';
import http from 'http';
import app from './app.js';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import projectModel from './models/project.model.js';
import { generateResult } from './services/ai.service.js';
import Message from './models/message.model.js';
const AI_ID = new mongoose.Types.ObjectId('00000000000000000000a111');

const onlineUsers = new Map();
const callUsers = new Set();


const port = process.env.PORT || 3000;

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: '*'
    }
});


io.use(async (socket, next) => {
    try {
        const token = socket.handshake.auth?.token || socket.handshake.headers.authorization?.split(' ')[1];
        const userId = socket.handshake.query.userId;

        if (!token || !userId) return next(new Error('Authentication error'));

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (!decoded || decoded._id !== userId) return next(new Error('Invalid token'));

        socket.user = decoded;
        next();
    } catch (err) {
        console.error('Socket auth failed:', err);
        next(new Error('Authentication failed'));
    }
});

function emitOnlineUsers() {
    const onlineUserIds = Array.from(onlineUsers.keys());
    io.emit('online-users', onlineUserIds);
}

io.on('connection', (socket) => {
    // console.log(socket.user);
    console.log(`User ${socket.user.email} connected`);
    const userId = socket.user._id.toString();

    if (!onlineUsers.has(userId)) {
        onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.user.email);

    emitOnlineUsers();

    socket.on('join-project', async (projectId) => {
        // console.log("joining..." , projectId);
        if (!mongoose.Types.ObjectId.isValid(projectId)) return;
        const project = await projectModel.findById(projectId);
        if (project) {
            socket.join(projectId);
            console.log(`${socket.user.email} joined ${projectId}`);
        }
    });

    socket.on('leave-project', (projectId) => {
        socket.leave(projectId);
        console.log(`${socket.user.email} left ${projectId}`);
    });

    socket.on('project-message', async (data) => {
        const { message, sender, fileContents, projectId } = data;
        console.log("got ", projectId);
        const savedMessage = await Message.create({
            projectId,
            message,
            sender,
        });

        socket.to(projectId).emit('project-message', savedMessage);

        if (message.includes('@ai')) {
            const prompt = message.replace('@ai', '').trim();
            const fullPrompt = fileContents
                ? `The following file contents are relevant:\n\n${fileContents}\n\nUser question: ${prompt}`
                : prompt;

            const result = await generateResult(fullPrompt);

            const aiMessage = await Message.create({
                projectId,
                message: result,
                sender: { _id: AI_ID, email: 'AI' },
            });

            io.to(projectId).emit('project-message', aiMessage.toObject());
        }
    });

    socket.on('update-file', async ({ projectId, fileName, contents }) => {
        if (!mongoose.Types.ObjectId.isValid(projectId)) return;

        socket.to(projectId).emit('file-updated', {
            fileName,
            contents,
        });
    });
    socket.on('disconnect', () => {
        if (onlineUsers.has(userId)) {
            onlineUsers.get(userId).delete(socket.user.email);
            if (onlineUsers.get(userId).size === 0) {
                onlineUsers.delete(userId);
            }
        }
        emitOnlineUsers();
        console.log(`User ${socket.user.email} disconnected`);
    });

    socket.on('signal', ({ projectId, to, data }) => {
        io.to(to).emit('signal', {
            from: socket.user.email,
            projectId,
            data
        });
    });
    socket.on('join-call', (projectId) => {
        if (!mongoose.Types.ObjectId.isValid(projectId)) return;

        const callRoomId = `call-${projectId}`;
        socket.join(callRoomId);

        console.log(`${socket.user.email} joined call in ${callRoomId}`);
        socket.to(callRoomId).emit('user-joined', { callRoomId, peerId: socket.user.email });
        const otherPeers = Array.from(io.sockets.adapter.rooms.get(callRoomId) || []).filter(id => id !== socket.id);
        callUsers.add(socket.user._id); // assuming user._id exists
        io.emit('call-users-updated', Array.from(callUsers));
        socket.emit('existing-peers', { callRoomId, peers: otherPeers });
    });


    socket.on('leave-call', (projectId) => {
        const callRoomId = `call-${projectId}`;
        for (const room of socket.rooms) {
            if (room.startsWith('call-') && room !== socket.id) {
                socket.to(room).emit('user-left', { peerId: socket.user.email });
            }
        }

        console.log(`${socket.user.email} left call in ${callRoomId}`);
        socket.to(callRoomId).emit('user-left', { callRoomId, peerId: socket.user.email });
        callUsers.delete(socket.user._id);
        io.emit('call-users-updated', Array.from(callUsers));
        socket.leave(callRoomId);
    });


});



server.listen(port, () => {
    console.log(`Server is running on port ${port}`);
})