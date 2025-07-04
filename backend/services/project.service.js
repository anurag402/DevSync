import projectModel from '../models/project.model.js';
import mongoose from 'mongoose';
import messageModel from '../models/message.model.js';

export const createProject = async ({
    name, userId
}) => {
    if (!name) {
        throw new Error('Name is required')
    }
    if (!userId) {
        throw new Error('UserId is required')
    }

    let project;
    try {
        project = await projectModel.create({
            name,
            users: [userId]
        });
    } catch (error) {
        if (error.code === 11000) {
            throw new Error('Project name already exists');
        }
        throw error;
    }
    return project;

}

export const getAllProjectByUserId = async ({ userId }) => {
    if (!userId) {
        throw new Error('UserId is required')
    }

    const allUserProjects = await projectModel.find({
        users: userId
    })

    return allUserProjects
}

export const addUsersToProject = async ({ projectId, users, userId }) => {

    if (!projectId) {
        throw new Error("projectId is required")
    }

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
        throw new Error("Invalid projectId")
    }

    if (!users) {
        throw new Error("users are required")
    }

    if (!Array.isArray(users) || users.some(userId => !mongoose.Types.ObjectId.isValid(userId))) {
        throw new Error("Invalid userId(s) in users array")
    }

    if (!userId) {
        throw new Error("userId is required")
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw new Error("Invalid userId")
    }


    const project = await projectModel.findOne({
        _id: projectId,
        users: userId
    })

    console.log(project)

    if (!project) {
        throw new Error("User does not belong to this project")
    }

    const updatedProject = await projectModel.findOneAndUpdate({
        _id: projectId
    }, {
        $addToSet: {
            users: {
                $each: users
            }
        }
    }, {
        new: true
    })

    return updatedProject



}

export const getProjectById = async ({ projectId }) => {
    if (!projectId) {
        throw new Error("projectId is required")
    }

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
        throw new Error("Invalid projectId")
    }

    const project = await projectModel.findOne({
        _id: projectId
    }).populate('users')

    return project;
}

export const getMessages = async ({ projectId, before, limit }) => {
    const query = { projectId };

    if (before) {
        query.timestamp = { $lt: new Date(before) };
    }

    const messages = await messageModel
        .find(query)
        .sort({ timestamp: -1 })
        .limit(parseInt(limit));

    return messages.reverse();
};

export const deleteMessage = async ({ messageId, userId }) => {
    const message = await messageModel.findById(messageId);

    if (!message) {
        throw new Error('Message not found');
    }

    if (message.sender._id.toString() !== userId.toString()) {
        throw new Error('Not authorized');
    }
    await messageModel.findByIdAndDelete(messageId);
    return true;
};
export const deleteFile = async ({ projectId, fileName }) => {
    if (!fileName) throw new Error("Filename not found")

    const project = await projectModel.findById(projectId);
    if (!project) throw new Error("Project not found")

    if (!project.fileTree[fileName]) throw new Error("File doesn't exist")
    delete project.fileTree[fileName];
    project.markModified('fileTree');
    await project.save();
    return;
};


export const uploadFile = async ({ fileTree, projectId }) => {
    const project = await projectModel.findById(projectId);
    if (!project) {
        throw new Error('Project not found');
    }
    project.fileTree = {
        ...project.fileTree,
        ...fileTree,
    };
    await project.save();
    return;
};



export const updateFileTree = async ({ projectId, fileTree }) => {
    if (!projectId) {
        throw new Error("projectId is required");
    }

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
        throw new Error("Invalid projectId");
    }

    if (!fileTree) {
        throw new Error("fileTree is required");
    }

    const project = await projectModel.findById(projectId);
    if (!project) {
        throw new Error("Project not found");
    }

    project.fileTree = {
        ...project.fileTree,
        ...fileTree,
    };

    await project.save();
    return project;
};
