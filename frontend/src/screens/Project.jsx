import React, { useState, useEffect, useContext, useRef, useLayoutEffect } from 'react'
import { UserContext } from '../context/user.context'
import { useNavigate, useLocation } from 'react-router-dom'
import axios from '../config/axios'
import CodeMirror from '@uiw/react-codemirror';
import { useCallback } from 'react'
import toast from 'react-hot-toast'
import { useSocket } from '../context/socket.context'
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { markdown } from '@codemirror/lang-markdown';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { EditorView } from '@codemirror/view';
import GroupCallButton from './GroupCall';

const Project = () => {
    const { user } = useContext(UserContext)
    const navigate = useNavigate();
    const { projectId } = useContext(UserContext);
    useEffect(() => {
        if (!user) {
            navigate("/login");
        } else if (!projectId) {
            navigate("/home");
        }
    }, [user, projectId, navigate]);

    if (!user || !projectId) {
        return null;
    }
    const { sendMessage, receiveMessage, joinProjectRoom, leaveProjectRoom, onlineUsers, updateFile, leaveCall, callUsers } = useSocket();
    const location = useLocation()
    const [search, setSearch] = useState('');
    const [isSidePanelOpen, setIsSidePanelOpen] = useState(false)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [selectedUserId, setSelectedUserId] = useState(new Set())
    const [project, setProject] = useState(location?.state?.project)
    const [shouldScroll, setShouldScroll] = useState(false);
    const [message, setMessage] = useState('')
    // console.log(user);
    const messageBox = useRef(null);
    const [users, setUsers] = useState([])
    const [messages, setMessages] = useState([])
    const [fileTree, setFileTree] = useState({})
    const [currentFile, setCurrentFile] = useState(null)
    const [isExplorerCollapsed, setIsExplorerCollapsed] = useState(false);
    const [hasMoreMessages, setHasMoreMessages] = useState(true);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [file, setFile] = useState(null);
    const [filename, setFilename] = useState('');
    const [showScrollButton, setShowScrollButton] = useState(false);

    const messagesRef = useRef([]);
    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);
    const scrollMeta = useRef({
        prevHeight: 0,
        prevScrollTop: 0,
        shouldRestore: false,
    });


    const handleUserClick = (id) => {
        setSelectedUserId((prevSelectedUserId) => {
            const newSelectedUserId = new Set(prevSelectedUserId);
            if (newSelectedUserId.has(id)) {
                newSelectedUserId.delete(id);
            } else {
                newSelectedUserId.add(id);
            }
            return newSelectedUserId;
        });
    };

    const addCollaborators = async () => {
        try {
            if (selectedUserId.size === 0) {
                setIsModalOpen(false);
                return;
            }
            const res = await axios.put("/projects/add-user", {
                projectId: projectId,
                users: Array.from(selectedUserId),
            });
            // console.log(res.data);
            setIsModalOpen(false);
            setSelectedUserId(new Set());
            toast.success("Users added successfully")
        } catch (err) {
            toast.error("Something went wrong");
        }
    };

    const send = async () => {
        const aiFileQueryMatch = message.match(/^@ai about (.+?): (.+)$/);
        if (aiFileQueryMatch) {
            const fileName = aiFileQueryMatch[1].trim();
            const userQuery = aiFileQueryMatch[2].trim();
            const fileContents = fileTree[fileName]?.file?.contents;

            if (!fileContents) {
                toast.error("Could not find the selected file")
                return;
            }

            const newMessage = {
                message,
                sender: user,
                timestamp: new Date().toISOString(),
                fileContents,
                projectId: projectId
            };

            sendMessage("project-message", newMessage);
            setMessages((prev) => [...prev, newMessage]);
            setMessage("");
            setShouldScroll(true);
            return;
        }

        if (file && filename) {
            try {
                const contents = await file.text();

                const fileTreePayload = {
                    [filename]: {
                        file: { contents },
                    },
                };

                await axios.post("/projects/upload-file", {
                    projectId: projectId,
                    fileTree: fileTreePayload,
                });

                setFileTree((prev) => ({
                    ...prev,
                    ...fileTreePayload,
                }));

                const fileUploadMessage = {
                    message: `ⓘ Uploaded file: ${filename}`,
                    sender: user,
                    timestamp: new Date().toISOString(),
                    projectId: projectId
                };

                sendMessage("project-message", fileUploadMessage);
                setMessages((prev) => [...prev, fileUploadMessage]);
                setFile(null);
                setFilename('');
                setMessage('');
                setShouldScroll(true);
                return;
            } catch (err) {
                toast.error("File upload failed")
                return;
            }
        }
        if (!message.trim()) return;

        const newMessage = {
            message,
            sender: user,
            timestamp: new Date().toISOString(),
            projectId: projectId
        };

        sendMessage("project-message", newMessage);
        setMessages((prev) => [...prev, newMessage]);
        setMessage('');
        setShouldScroll(true);
    };


    function WriteAiMessage(message) {
        let messageObject;
        try {
            messageObject = JSON.parse(message);
        } catch (e) {
            return <p className="text-red-600">Invalid AI message format</p>
        }

        return (
            <div
                className=" text-white py-1 rounded-md overflow-auto text-sm "
            >
                {messageObject.text}
            </div>
        );
    }

    const autoSaveFilesToBackend = async (newFiles) => {
        try {
            await axios.put("/projects/update-file-tree", {
                projectId: projectId,
                fileTree: newFiles,
            });
            // console.log("AI files auto-saved to backend.");
        } catch (err) {
            // console.error("Failed to auto-save AI files:", err);
            toast.error("Failed to save file(s)")
        }
    };


    const fetchMoreMessages = useCallback(async () => {
        if (!hasMoreMessages || loadingMessages) return;

        const el = messageBox.current;
        if (!el) return;


        setLoadingMessages(true);

        try {
            const oldestMessage = messages[0];
            const res = await axios.get("/projects/get-messages", {
                params: {
                    projectId: projectId,
                    before: oldestMessage?.timestamp,
                    limit: 30,
                },
            });

            scrollMeta.current.prevHeight = el.scrollHeight;
            scrollMeta.current.prevScrollTop = el.scrollTop;
            scrollMeta.current.shouldRestore = true;
            setMessages((prev) => {
                const existingIds = new Set(prev.map((m) => m._id));
                const newMessages = res.data.messages.filter((m) => !existingIds.has(m._id));
                return [...newMessages, ...prev];
            });
            setHasMoreMessages(res.data.hasMore);
        } catch (err) {
            toast.error("Error loading messages");
        } finally {
            setLoadingMessages(false);
        }
    }, [hasMoreMessages, loadingMessages, messages]);

    useLayoutEffect(() => {
        if (!scrollMeta.current.shouldRestore) return;
        const el = messageBox.current;
        if (!el) return;

        const newHeight = el.scrollHeight;
        const delta = newHeight - scrollMeta.current.prevHeight;
        el.scrollTop = scrollMeta.current.prevScrollTop + delta;

        scrollMeta.current.shouldRestore = false;
    }, [messages]);


    useEffect(() => {
        const el = messageBox.current;
        if (!el) return;
        let debounceTimer;
        const threshold = Math.max(300, el.scrollHeight * 0.20);
        const handleScroll = () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                if (el.scrollTop < threshold && hasMoreMessages && !loadingMessages) {
                    fetchMoreMessages();
                }
            }, 150);
        };

        el.addEventListener("scroll", handleScroll);
        return () => {
            el.removeEventListener("scroll", handleScroll);
            clearTimeout(debounceTimer);
        };
    }, [hasMoreMessages, loadingMessages, fetchMoreMessages]);


    useEffect(() => {
        if (shouldScroll && messageBox.current) {
            messageBox.current.scrollTop = messageBox.current.scrollHeight;
            setShouldScroll(false);
        }
    }, [messages, shouldScroll]);

    const scrollToBottom = () => {
        const box = messageBox.current;
        if (box) {
            box.scrollTop = box.scrollHeight;
        }
    };

    useEffect(() => {
        const handleScroll = () => {
            const box = messageBox.current;
            if (!box) return;
            const isNearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 50;
            setShowScrollButton(!isNearBottom);
        };

        const box = messageBox.current;
        if (box) {
            box.addEventListener('scroll', handleScroll);
            return () => box.removeEventListener('scroll', handleScroll);
        }
    }, []);


    useEffect(() => {
        if (!projectId) {
            toast.error("Project not found")
            return;
        }

        joinProjectRoom(projectId);


        receiveMessage("project-message", (data) => {
            // console.log(data);
            if (data.sender.email === "AI") {
                try {
                    const message = JSON.parse(data?.message);
                    // console.log(message);
                    if (message.fileTree) {
                        setFileTree((prev) => {
                            const merged = {
                                ...prev,
                                ...message.fileTree,
                            };
                            autoSaveFilesToBackend(message.fileTree);
                            return merged;
                        });
                    }

                } catch (e) {
                    console.error("Invalid AI message", e);
                }
            }
            setMessages((prevMessages) => [...prevMessages, data]);
        });

        receiveMessage("file-updated", ({ fileName, contents }) => {
            setFileTree(prev => ({
                ...prev,
                [fileName]: {
                    file: { contents }
                }
            }));
            toast.success(`"${fileName}" updated by collaborator`);
        });

        const fetchInitialData = async () => {
            try {
                const projectRes = await axios.get(`/projects/get-project/${projectId}`);
                setProject(projectRes.data?.project);
                setFileTree(projectRes.data?.project.fileTree || {});
                const usersRes = await axios.get("/users/all");
                setUsers(usersRes?.data?.users);
                const messagesRes = await axios.get("/projects/get-messages", {
                    params: { projectId, limit: 20 },
                });
                setMessages(messagesRes?.data?.messages);
                setHasMoreMessages(messagesRes?.data?.hasMore);
                setShouldScroll(true);
            } catch (err) {
                toast.error("Error loading data")
            }
        };
        fetchInitialData();

        return () => {
            leaveCall(projectId);
            leaveProjectRoom(projectId);
        };
    }, []);

    const saveFileTree = async (fileName, contents) => {
        try {
            await axios.put("/projects/update-file-tree", {
                projectId: projectId,
                fileTree: {
                    [fileName]: {
                        file: {
                            contents,
                        },
                    },
                },
            });
            updateFile({
                projectId,
                fileName,
                contents,
            });
            toast.success("File saved")
        } catch (err) {
            // console.error("Failed to save file:", err);
            toast.error("Failed to save file")
        }
    };

    const formatTimestamp = (timestamp) => {
        const date = new Date(timestamp);
        const now = new Date();

        const isToday = date.toDateString() === now.toDateString();

        const yesterday = new Date();
        yesterday.setDate(now.getDate() - 1);
        const isYesterday = date.toDateString() === yesterday.toDateString();

        const timeStr = date.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });

        if (isToday) {
            return `Today at ${timeStr}`;
        } else if (isYesterday) {
            return `Yesterday at ${timeStr}`;
        } else {
            const dateStr = date.toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
            });
            return `${dateStr} at ${timeStr}`;
        }
    };

    const downloadFile = (filename, content) => {
        try {
            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.click();

            URL.revokeObjectURL(url);
            toast.success(`File ${filename} downloaded`)
        }
        catch (e) {
            toast.error("Some error occured")
        }
    };

    const handleDeleteMessage = async (messageId) => {
        const confirm = window.confirm("Are you sure you want to delete this message?");
        if (!confirm) return;

        try {
            await axios.delete(`/projects/delete-message/${messageId}`);
            setMessages((prev) => prev.filter(msg => msg._id !== messageId));
            toast.success("Message deleted");
        } catch (err) {
            toast.error(err.response?.data?.error || "Failed to delete message");
        }
    };

    const handleDeleteFile = async (fileName) => {
        try {
            await axios.delete(`/projects/delete-file/${projectId}`, {
                data: { fileName }
            });
            const updated = { ...fileTree };
            delete updated[fileName];
            setFileTree(updated);
            if (currentFile === fileName) {
                setCurrentFile(null);
            }
            toast.success(`Deleted ${fileName}`);
        } catch (err) {
            console.error(err);
            toast.error("Failed to delete file");
        }
    };

    const getLanguageExtension = (filename) => {
        if (!filename) return [];

        const ext = filename.split('.').pop().toLowerCase();

        switch (ext) {
            case 'js':
            case 'jsx':
            case 'ts':
            case 'tsx':
                return [javascript()];
            case 'py':
                return [python()];
            case 'html':
                return [html()];
            case 'md':
                return [markdown()];
            case 'css':
                return [css()];
            case 'json':
                return [json()];
            default:
                return [];
        }
    };



    return (

        <main className='h-screen w-screen flex'>

            <section className="left relative flex flex-col h-screen flex-shrink-0 w-[40vw] bg-white border-r border-gray-200 shadow-md">
                <header className='flex justify-between items-center p-2 px-4 w-full bg-indigo-100 absolute z-10 top-0 border-b border-indigo-200'>
                    <i className="p-2 font-medium ri-arrow-left-line text-indigo-700 scale-110 hover:scale-[125%] transition" onClick={() => navigate("/home")}></i>
                    <div className='p-2 font-medium text-indigo-700'>{project?.name}</div>
                    <div className='flex flex-row gap-6'>
                        <button className='text-indigo-700 scale-110 hover:scale-[125%] transition' onClick={() => setIsModalOpen(true)}>
                            <i className="ri-add-fill"></i>
                        </button>
                        <button onClick={() => setIsSidePanelOpen(!isSidePanelOpen)} className=' text-indigo-700 scale-110 hover:scale-[125%] transition'>
                            <i className="ri-group-fill"></i>
                        </button>
                    </div>
                </header>


                <div className="conversation-area pt-14 w-full flex-grow flex flex-col h-full relative bg-slate-100">
                    <div
                        ref={messageBox}
                        className="relative message-box p-3 w-full flex-grow flex flex-col overflow-auto max-h-full"
                    >
                        {loadingMessages && (
                            <div className="text-sm text-gray-500 text-center py-2">Loading...</div>
                        )}

                        {messages.map((msg, index) => {
                            const isAi = msg?.sender.email === 'AI';
                            const isSelf = msg?.sender._id === user._id.toString();
                            const timestamp = formatTimestamp(msg?.timestamp);
                            return (
                                <div
                                    key={msg._id || index}
                                    className={`message group relative flex flex-col max-w-[75%] px-4 py-3 rounded-2xl shadow-sm my-1 transition-all
                                            ${isAi
                                            ? 'bg-gradient-to-br from-gray-800 to-black text-white self-start'
                                            : isSelf
                                                ? 'bg-indigo-600 text-white self-end'
                                                : 'bg-gray-100 text-gray-800 border border-gray-400 self-start'
                                        }`}
                                >
                                    {isSelf && (
                                        <button
                                            onClick={() => handleDeleteMessage(msg._id)}
                                            className="absolute -left-7 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-red-500 hover:text-red-700"
                                            title="Delete message"
                                        >
                                            <i className="ri-delete-bin-6-line pr-3"></i>
                                        </button>
                                    )}

                                    {!isSelf && !isAi && (
                                        <span className="text-xs font-medium text-indigo-500 mb-1">
                                            {msg.sender.email}
                                        </span>
                                    )}
                                    {isAi && (
                                        <span className="text-xs font-medium text-green-400 mb-1">AI</span>
                                    )}

                                    <div className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                                        {isAi ? WriteAiMessage(msg.message) : msg.message}
                                    </div>

                                    <span
                                        className={`text-[10px] text-right opacity-60 ${isSelf ? 'text-white self-end' : isAi ? 'text-gray-400' : 'text-gray-500'}`}
                                    >
                                        {timestamp}
                                    </span>
                                </div>
                            );
                        })}

                        {showScrollButton && (
                            <div className="sticky bottom-1 right-1 z-20 flex justify-end pr-1">
                                <button
                                    onClick={scrollToBottom}
                                    className="pointer-events-auto flex items-center gap-1 px-3 py-2 bg-indigo-600/90 text-white rounded-full shadow-2xl ring-2 ring-white/30 hover:bg-indigo-700 hover:ring-white/50 transition-transform hover:scale-105"
                                    title="Scroll to latest"
                                >
                                    <i className="ri-arrow-down-s-line text-xl" />
                                </button>
                            </div>
                        )}


                    </div>

                    <div className="inputField w-full flex flex-col border border-gray-300 bg-white">
                        <div className="inputField w-full border-t border-gray-200 bg-blue-100 p-3">
                            <div className="flex items-center gap-2">
                                <input
                                    value={message}
                                    onChange={(e) => setMessage(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            send();
                                        }
                                    }}
                                    className="flex-grow p-3 px-4 bg-gray-100 rounded-xl border border-gray-300 focus:ring-2 focus:ring-indigo-300 outline-none text-sm text-gray-900 shadow-sm placeholder:text-gray-500"
                                    type="text"
                                    placeholder="Message"
                                />

                                <GroupCallButton projectId={projectId} />

                                <input
                                    type="file"
                                    id="file-upload"
                                    accept=".txt,.js,.ts,.jsx,.tsx,.html,.css,.json,.md,.csv"
                                    onChange={(e) => {
                                        const selected = e.target.files[0];
                                        if (selected) {
                                            if (selected.size > 500 * 1024) {
                                                toast.error("Invalid file type or size. Please select a supported file under 500 KB.");
                                                e.target.value = '';
                                                return;
                                            }
                                            setFile(selected);
                                            setFilename(selected.name);
                                        }
                                    }}
                                    className="hidden"
                                />

                                {!file ? (
                                    <label
                                        htmlFor="file-upload"
                                        className="flex items-center justify-center px-4 py-3 bg-gray-500 hover:bg-gray-600 text-gray-700 rounded-xl cursor-pointer border border-gray-300 transition shadow-sm"
                                        title="Attach file"
                                    >
                                        <i className="ri-attachment-2 text-lg text-white" />
                                    </label>
                                ) : (
                                    <button
                                        onClick={() => {
                                            setFile(null);
                                            setFilename('');
                                        }}
                                        className="flex items-center justify-center px-4 py-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl border border-red-300 shadow-sm transition"
                                        title="Remove selected file"
                                    >
                                        <i className="ri-close-fill text-lg" />
                                    </button>
                                )}

                                <button
                                    onClick={send}
                                    className="flex items-center justify-center px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-md transition"
                                    title="Send"
                                >
                                    <i className="ri-send-plane-fill text-lg" />
                                </button>

                            </div>
                        </div>

                    </div>
                </div>
                <div className={`sidePanel w-full h-full flex flex-col gap-2 bg-indigo-50 absolute transition-all ${isSidePanelOpen ? 'translate-x-0' : '-translate-x-full'} top-0 z-20`}>
                    <header className='flex justify-between items-center px-4 p-2 bg-indigo-100 border-b border-indigo-200'>
                        <h1 className='font-semibold text-lg text-indigo-700'>Collaborators</h1>
                        <button onClick={() => setIsSidePanelOpen(!isSidePanelOpen)} className='p-2 text-indigo-700'>
                            <i className="ri-close-fill"></i>
                        </button>
                    </header>
                    <div className="users flex flex-col gap-2 p-2 overflow-auto">
                        {project?.users && project?.users.map(user => {
                            const isOnline = onlineUsers?.includes(user._id);
                            const inCall = callUsers?.includes(user._id);
                            return (
                                <div
                                    key={user._id}
                                    className="user cursor-pointer hover:bg-indigo-100 p-2 flex gap-2 items-center rounded-md justify-between"
                                >
                                    <div className="flex gap-2 items-center">
                                        <div className="relative aspect-square rounded-full w-fit h-fit flex items-center justify-center p-5 text-white bg-indigo-400">
                                            <i className="ri-user-fill absolute"></i>
                                            {isOnline && (
                                                <div className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-green-500 border-2 border-white" />
                                            )}
                                        </div>
                                        <div>
                                            <h1 className="font-medium text-indigo-800">{user.email}</h1>
                                            {inCall && (
                                                <>
                                                    <i className="ri-phone-fill text-md text-red-600 mr-1" />
                                                    <span className="text-xs text-red-500 font-medium">In a Call</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>

                            );
                        })}
                    </div>

                </div>
            </section>

            <section className="right flex-grow h-full flex shadow-md border-r border-gray-200 ">
                <div
                    className={`explorer h-full transition-all flex flex-col ${isExplorerCollapsed ? 'w-16' : 'max-w-64 min-w-52 w-64'
                        } bg-slate-100 border border-gray-200 shadow-sm overflow-scroll scrollbar-hide`}
                >
                    <header
                        onClick={() => setIsExplorerCollapsed(prev => !prev)}
                        className="cursor-pointer flex-shrink-0 flex items-center justify-center p-2 px-4 bg-indigo-100 border-b border-indigo-200"
                    >
                        <div className="font-medium text-indigo-700 p-2">{isExplorerCollapsed ? '>' : '<'}</div>
                    </header>

                    <div className="file-tree flex-grow overflow-y-auto scrollbar-hide w-full">
                        {Object.keys(fileTree).map((file, index) => (
                            <div
                                key={index}
                                className={`group relative flex items-center justify-between gap-2 px-4 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-100 w-full ${currentFile === file ? 'bg-indigo-200' : ''
                                    }`}
                            >
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const confirmDelete = window.confirm(`Delete "${file}"?`);
                                        if (confirmDelete) handleDeleteFile(file);
                                    }}
                                    className="text-red-400 hover:text-red-600 mr-2"
                                    title="Delete file"
                                >
                                    <i className="ri-delete-bin-line"></i>
                                </button>

                                <button
                                    onClick={() => {
                                        setCurrentFile((prev) => (prev === file ? null : file));
                                    }}
                                    className="flex-1 text-left overflow-auto scrollbar-hide"
                                >
                                    {file}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="code-editor flex flex-col w-full h-full bg-slate-100">
                    <div className={`top flex w-full bg-indigo-100 border-r shadow-md border-gray-200 ${currentFile && 'p-2'}`}>
                        <div className="files flex justify-between items-center w-full px-2 gap-2">
                            {currentFile ? (
                                <>
                                    <div className="flex items-center">
                                        <span className="rounded-md px-2 p-2 text-ellipsis overflow-hidden bg-indigo-200 text-indigo-800 font-medium border border-indigo-300">
                                            {currentFile}
                                        </span>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            className="rounded-md px-2 p-2 bg-indigo-200 text-indigo-800 font-medium border hover:bg-indigo-300 border-indigo-300"
                                            onClick={() =>
                                                saveFileTree(currentFile, fileTree[currentFile]?.file?.contents)
                                            }
                                        >
                                            Save
                                        </button>
                                        <button
                                            className="rounded-md px-2 p-2 bg-indigo-200 text-indigo-800 font-medium border hover:bg-indigo-300 border-indigo-300"
                                            onClick={() => {
                                                const fileContent = fileTree[currentFile]?.file?.contents || '';
                                                downloadFile(currentFile, fileContent);
                                            }}
                                        >
                                            Download
                                        </button>
                                        <button
                                            onClick={() => {
                                                setMessage(`@ai about ${currentFile}: `);
                                            }}
                                            className="px-2 p-2 bg-indigo-600 text-white rounded-md shadow font-medium border hover:bg-indigo-700"
                                        >
                                            Ask AI
                                        </button>
                                    </div>
                                </>
                            ) :
                                <header
                                    className="cursor-pointer flex-shrink-0 flex items-center justify-center p-4 bg-indigo-100 border-b border-indigo-200"
                                >
                                    <div className="text-center text-indigo-700 font-medium w-full m-auto">
                                        Select a file to view it
                                    </div>
                                </header>
                            }
                        </div>
                    </div>
                    <div className="bottom flex-grow overflow-auto bg-slate-100 scrollbar-hide">
                        {fileTree[currentFile] && (
                            <div className="code-editor-area h-full overflow-auto flex-grow p-1 scrollbar-hide">
                                <pre className="hljs h-full rounded-lg border bg-slate-800 border-gray-200 shadow-inner overflow-auto">
                                    <CodeMirror
                                        value={fileTree[currentFile]?.file?.contents || ""}
                                        height="100%"
                                        extensions={[
                                            getLanguageExtension(currentFile),
                                            EditorView.lineWrapping,
                                        ]}
                                        theme="dark"
                                        onChange={(value) => {
                                            const updatedTree = {
                                                ...fileTree,
                                                [currentFile]: {
                                                    file: { contents: value },
                                                },
                                            };
                                            setFileTree(updatedTree);
                                        }}
                                    />
                                </pre>
                            </div>
                        )}
                    </div>
                </div>
            </section>
            {isModalOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl w-96 max-w-full relative">
                        <header className="flex justify-between items-center mb-5">
                            <h2 className="text-xl font-semibold text-indigo-700">Select users to add</h2>
                            <button
                                onClick={() => {
                                    setIsModalOpen(false);
                                    setSelectedUserId(new Set());
                                }}
                                className="p-2 text-indigo-700 hover:text-indigo-900 transition"
                            >
                                <i className="ri-close-fill text-2xl"></i>
                            </button>
                        </header>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by email"
                            className="w-full mb-4 px-4 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        />
                        <div className="users-list flex flex-col max-h-80 overflow-auto scrollbar-hide mb-20">
                            {users
                                .filter(user =>
                                    user.email.toLowerCase().includes(search.toLowerCase())
                                )
                                .map(user => {
                                    const isSelected = selectedUserId.has(user._id);
                                    const isOnline = onlineUsers.includes(user._id);
                                    const inCall = callUsers?.includes(user._id);
                                    return (
                                        <div
                                            key={user._id}
                                            onClick={() => handleUserClick(user._id)}
                                            className={`cursor-pointer p-3 rounded-lg flex items-center gap-3 transition-colors
                                                    ${isSelected ? 'bg-indigo-100' : 'hover:bg-indigo-50'}
                                                    `}
                                        >
                                            <div className="relative w-10 h-10 flex items-center justify-center bg-indigo-500 rounded-full text-white text-lg">
                                                <i className="ri-user-fill" />
                                                {isOnline && (
                                                    <div className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-green-500 border-2 border-white" />
                                                )}
                                            </div>
                                            <span className="font-medium text-indigo-800 text-sm truncate">{user.email}</span>
                                        </div>
                                    );
                                })}
                        </div>
                        <button
                            onClick={addCollaborators}
                            className="absolute bottom-5 left-1/2 -translate-x-1/2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-md shadow-md transition"
                        >
                            Add Collaborators
                        </button>
                    </div>
                </div>
            )}
        </main>
    )
}

export default Project