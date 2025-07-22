import React, { useContext, useState, useEffect } from 'react'
import { UserContext } from '../context/user.context'
import axios from "../config/axios"
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'


const Home = () => {

    const { user } = useContext(UserContext)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [projectName, setProjectName] = useState('')
    const [project, setProject] = useState([])
    const { setUser } = useContext(UserContext)
    const { setProjectId } = useContext(UserContext)

    const navigate = useNavigate()


    async function createProject(e) {
        e.preventDefault();

        if (!projectName.trim()) {
            toast.error("Project name cannot be empty");
            return;
        }

        try {
            await axios.post('/projects/create', { name: projectName });
            setIsModalOpen(false);
            setProjectName('');
            const allProjectsRes = await axios.get('/projects/all');
            setProject(allProjectsRes.data.projects);
            toast.success("Project created successfully")
        } catch (err) {
            console.error(err);
            const message = err.response.data?.errors || "Failed to create project";
            toast.error(message);
        }
    }


    const handleSignOut = async () => {
        try {
            await axios.get('/users/logout');
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('projectId');
            setUser(null);
            setProjectId(null);
            navigate('/');
        } catch (error) {
            toast.error('Some error occured');
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('projectId');
            setUser(null);
            setProjectId(null);
            navigate('/');
        }
    };

    useEffect(() => {
        if (!user) return;
        axios.get('/projects/all')
            .then((res) => {
                setProject(res.data.projects);
            })
            .catch(err => {
                console.log(err);
            });
    }, [user]);


    return (
        <main className="p-6 bg-gradient-to-br from-indigo-50 via-slate-100 to-indigo-200 min-h-screen">
            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="flex items-center justify-center gap-2 px-5 py-2 min-w-52 border border-indigo-300 text-indigo-700 font-medium bg-white rounded-xl hover:bg-indigo-50 transition shadow-sm"
                >
                    + New Project
                    <i className="ri-link" />
                </button>

                <button
                    onClick={handleSignOut}
                    className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white font-medium rounded-md shadow transition"
                >
                    Sign Out
                </button>
            </div>

            <div className="projects grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {project.map((project) => (
                    <div
                        key={project._id}
                        onClick={() => {
                            setProjectId(project._id);          
                            navigate("/project", {state: {project}});
                        }}
                        className="cursor-pointer p-4 bg-white border border-gray-200 rounded-xl shadow hover:shadow-md hover:bg-indigo-50 transition flex flex-col gap-2 min-w-52"
                    >
                        <h2 className="font-semibold text-indigo-700 truncate">{project.name}</h2>

                        <div className="flex items-center gap-2 text-sm text-gray-600">
                            <i className="ri-user-line" />
                            <p>
                                <small>Collaborators:</small> {project.users.length}
                            </p>
                        </div>
                    </div>
                ))}
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-40 backdrop-blur-sm z-50">
                    <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-md border border-gray-100">
                        <h2 className="text-2xl font-bold text-indigo-700 mb-5">Create New Project</h2>
                        <form onSubmit={createProject}>
                            <div className="mb-5">
                                <label className="block text-sm font-medium text-gray-700 mb-1">Project Name</label>
                                <input
                                    type="text"
                                    value={projectName}
                                    onChange={(e) => setProjectName(e.target.value)}
                                    className="w-full px-4 py-2 rounded-md border border-gray-300 bg-gray-50 text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                    placeholder="My new project"
                                    required
                                />
                            </div>

                            <div className="flex justify-end gap-3">
                                <button
                                    type="button"
                                    className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-md transition"
                                    onClick={() => { setIsModalOpen(false); setProjectName("") }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-md shadow-md transition"
                                >
                                    Create
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </main>


    )
}

export default Home