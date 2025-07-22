import React, { useContext, useEffect, useRef, useState } from 'react';
import { useSocket } from '../context/socket.context'
import { UserContext } from '../context/user.context';
const GroupCallButton = ({ projectId }) => {
    const { joinCall, leaveCall, localStream, remoteStreams } = useSocket();
    const [inCall, setInCall] = useState(false);
    const [joining, setJoining] = useState(false);
    const [muted, setMuted] = useState(false);
    const [volume, setVolume] = useState(1);
    const [open, setOpen] = useState(false);
    const menuRef = useRef();

    useEffect(() => {
        const handleClick = e => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, []);


    const handleJoinOrLeave = async () => {
        if (!inCall) {
            setJoining(true);
            try {
                await joinCall(projectId);
                setInCall(true);
            } catch (err) {
                console.error(err);
            } finally {
                setJoining(false);
            }
        } else {
            leaveCall(projectId);
            setInCall(false);
        }
    };

    const toggleMute = () => {
        if (localStream) {
            const track = localStream.getAudioTracks()[0];
            track.enabled = muted;
            setMuted(!muted);
        }
    };
    const changeVolume = e => {
        const v = parseFloat(e.target.value);
        setVolume(v);
        document.querySelectorAll('audio').forEach(a => a.volume = v);
    };

    return (
        <>
            <div className="relative inline-block" ref={menuRef}>
                {!inCall ? (
                    <button
                        onClick={handleJoinOrLeave}
                        disabled={joining}
                        className={`
                            p-3 rounded-xl shadow text-white
                            ${joining
                                ? 'bg-gray-400 cursor-not-allowed'
                                : 'bg-green-600 hover:bg-green-700'}
                                `}
                    >
                        {joining
                            ? 'Joining…'
                            : <i className="ri-phone-fill text-xl" />
                        }
                    </button>
                ) : (
                    <>
                        <button
                            onClick={() => setOpen(o => !o)}
                            className="p-3 rounded-xl shadow bg-gray-600 hover:bg-gray-700 text-white"
                        >
                            <i className="ri-more-2-fill text-xl" />
                        </button>

                        {open && (
                            <div className="absolute right-0 bottom-full mb-2 w-48 bg-white rounded-xl shadow-lg ring-1 ring-black ring-opacity-5 z-10 overflow-hidden">
                                <button
                                    onClick={handleJoinOrLeave}
                                    className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white flex items-center space-x-2 transition"
                                >
                                    <i className="ri-phone-fill text-lg" />
                                    <span className="font-medium">Leave Call</span>
                                </button>

                                <button
                                    onClick={toggleMute}
                                    className="w-full px-4 py-2 hover:bg-gray-100 flex items-center space-x-2 transition"
                                >
                                    {muted
                                        ? <i className="ri-mic-off-fill text-lg text-gray-800" />
                                        : <i className="ri-mic-fill text-lg text-gray-800" />
                                    }
                                    <span className="text-gray-800 font-medium">{muted ? 'Unmute' : 'Mute'}</span>
                                </button>

                                <div className="border-t border-gray-200" />

                                <div className="px-4 py-3">
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Volume</label>
                                    <input
                                        type="range"
                                        min="0"
                                        max="1"
                                        step="0.01"
                                        value={volume}
                                        onChange={changeVolume}
                                        className="w-full h-1 bg-gray-200 rounded-xl cursor-pointer"
                                    />
                                </div>
                            </div>
                        )}


                    </>
                )}
            </div>

            {localStream && inCall && (
                <audio
                    autoPlay
                    muted
                    ref={el => { if (el) el.srcObject = localStream }}
                />
            )}

            {inCall && Object.entries(remoteStreams).map(([peerId, stream]) => (
                <audio
                    key={peerId}
                    autoPlay
                    playsInline
                    hidden
                    ref={el => {
                        if (el && el.srcObject !== stream) {
                            el.srcObject = stream;
                            el.play().catch(() => { });
                        }
                    }}
                />
            ))}


        </>
    );
};

export default GroupCallButton;
