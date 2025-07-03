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
        const projectId = socket.handshake.query.projectId;

        if (!mongoose.Types.ObjectId.isValid(projectId)) {
            return next(new Error('Invalid projectId'));
        }
        socket.project = await projectModel.findById(projectId);
        if (!token) {
            return next(new Error('Authentication error'))
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (!decoded) {
            return next(new Error('Authentication error'))
        }
        socket.user = decoded;
        next();
    } catch (error) {
        next(error)
    }

})


io.on('connection', socket => {
    socket.roomId = socket.project._id.toString();
    console.log('a user connected');
    socket.join(socket.roomId);

    socket.on('project-message', async data => {
        const { message, sender } = data;
        console.log("MESSAGE IS:", message);

        const aiIsPresentInMessage = message.includes('@ai');

        const savedMessage = await Message.create({
            projectId: socket.project._id,
            message,
            sender,
        });
        socket.broadcast.to(socket.roomId).emit('project-message', savedMessage);

        if (aiIsPresentInMessage) {
            try {
                const prompt = message.replace('@ai', '');
                const result = await generateResult(prompt);
                console.log("AI response ", result)
                try {
                    const parsed = JSON.parse(result);
                    console.log("Valid JSON:", parsed);
                } catch (e) {
                    console.error("Invalid JSON:", e.message);
                    console.log("Raw message:", message);
                }
                // io.to(socket.roomId).emit('project-message', {
                //     message: result,
                //     sender: {
                //         _id: 'ai',
                //         email: 'AI',
                //     },
                // });
                const aiMessage = await Message.create({
                    projectId: socket.project._id,
                    message: result,
                    sender: {
                        _id: AI_ID,
                        email: 'AI',
                    },
                });
                io.to(socket.roomId).emit('project-message', aiMessage.toObject());
            } catch (err) {
                console.error('AI response error:', err);
            }
        }
    });

    socket.on('disconnect', () => {
        console.log('user disconnected');
        socket.leave(socket.roomId);
    });
});




server.listen(port, () => {
    console.log(`Server is running on port ${port}`);
})