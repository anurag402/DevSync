import projectModel from '../models/project.model.js';
import * as projectService from '../services/project.service.js';
import userModel from '../models/user.model.js';
import { validationResult } from 'express-validator';


export const createProject = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const { name } = req.body;
        const loggedInUser = await userModel.findOne({ email: req.user.email });
        const userId = loggedInUser._id;
        const newProject = await projectService.createProject({ name, userId });
        res.status(201).json(newProject);
    } catch (err) {
        console.log(err);
        res.status(400).json({ errors: err.message });
    }
}

export const getAllProject = async (req, res) => {
    try {
        const loggedInUser = await userModel.findOne({
            email: req.user.email
        })
        const allUserProjects = await projectService.getAllProjectByUserId({
            userId: loggedInUser._id
        })
        return res.status(200).json({
            projects: allUserProjects
        })
    } catch (err) {
        console.log(err)
        res.status(400).json({ errors: err.message })
    }
}

export const addUserToProject = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const { projectId, users } = req.body
        const loggedInUser = await userModel.findOne({
            email: req.user.email
        })
        const project = await projectService.addUsersToProject({
            projectId,
            users,
            userId: loggedInUser._id
        })
        return res.status(200).json({
            project,
        })
    } catch (err) {
        console.log(err)
        res.status(400).json({ errors: err.message })
    }


}

export const getProjectById = async (req, res) => {
    const { projectId } = req.params;
    try {
        const project = await projectService.getProjectById({ projectId });
        return res.status(200).json({
            project
        })
    } catch (err) {
        console.log(err)
        res.status(400).json({ errors: err.message })
    }
}

export const getMessages = async (req, res) => {
    const { projectId, before, limit = 20 } = req.query;

    if (!projectId) {
        return res.status(400).json({ errors: 'Missing projectId' });
    }

    try {
        const messages = await projectService.getMessages({
            projectId,
            before,
            limit,
        });

        res.json({
            messages,
            hasMore: messages.length === parseInt(limit),
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ errors: 'Internal Server Error' });
    }
};

export const deleteMessage = async (req, res) => {
    const { messageId } = req.params;
    const userId = req.user._id; 

    try {
        await projectService.deleteMessage({ messageId, userId });
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(400).json({ errors: 'Could not delete message' });
    }
};

export const deleteFile = async (req, res) => {
    const { projectId } = req.params;
    const {fileName} = req.body;
console.log("file is ", fileName);
    try {
        await projectService.deleteFile({ projectId, fileName });
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(400).json({ errors: 'Could not delete file' });
    }
};

export const uploadFile = async (req, res) => {
    const { projectId, fileTree } = req.body;

    if (!projectId || !fileTree) {
        return res.status(400).json({ errors: 'Missing projectId or fileTree' });
    }

    try {
        await projectService.uploadFile({ projectId, fileTree });
        res.status(200).json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ errors: 'Internal Server Error' });
    }
};


export const updateFileTree = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    try {
        const { projectId, fileTree } = req.body;
        const project = await projectService.updateFileTree({
            projectId,
            fileTree
        })
        return res.status(200).json({
            project
        })
    } catch (err) {
        console.log(err)
        res.status(400).json({ errors: err.message })
    }
}