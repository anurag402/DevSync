import { useContext } from 'react';
import { UserContext } from './context/user.context.jsx';
import { Toaster } from 'react-hot-toast';
import SocketProvider from './context/socket.context.jsx';
import AppRoutes from './routes/AppRoutes';

const App = () => {
  const { user, loading } = useContext(UserContext);
  if (loading) return null;
  return (
    <>
      <Toaster toastOptions={{ duration: 3000 }} />
      {user ? (
        <SocketProvider user={user}>
          <AppRoutes />
        </SocketProvider>
      ) : (
        <AppRoutes />
      )}
    </>
  );
};

export default App;
