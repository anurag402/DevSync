import React, { createContext, useState, useEffect } from 'react';


export const UserContext = createContext();

export const UserProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [projectId, setProjectId] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        const storedProjectId = localStorage.getItem('projectId');

        if (storedUser) {
            try {
                setUser(JSON.parse(storedUser));
            } catch (e) {
                console.error("Failed to parse user from localStorage:", e);
            }
        }

        if (storedProjectId) {
            setProjectId(storedProjectId);
        }

        setLoading(false);
    }, []);

    useEffect(() => {
        if (user) {
            localStorage.setItem('user', JSON.stringify(user));
        }
    }, [user]);

    useEffect(() => {
        if (projectId) {
            localStorage.setItem('projectId', projectId);
        }
    }, [projectId]);

    return (
        <UserContext.Provider value={{ user, setUser, projectId, setProjectId, loading }}>
            {children}
        </UserContext.Provider>
    );
};
