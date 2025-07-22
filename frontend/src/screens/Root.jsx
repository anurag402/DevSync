import { useNavigate } from "react-router-dom";
import axios from '../config/axios'
import { useEffect } from "react";

const Root = () => {
  const navigate = useNavigate();
  useEffect(() => {
    axios
      .get('/wake')
      .then(() => console.log('Warming backend'))
      .catch((err) => console.warn('Wake-up failed', err));
  }, []);
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-indigo-50 via-slate-100 to-indigo-200 px-6 text-center">

      <div className="p-[2px] rounded-full bg-gradient-to-tr from-indigo-600 via-purple-500 to-pink-500 shadow-xl hover:ring-4 transition-all duration-200 mb-3">
        <div className="rounded-full p-2">
          <img
            src="/logo.png"
            alt="DevSync Logo"
            className="h-24 w-24 rounded-full"
          />
        </div>
      </div>


      <h1 className="text-5xl font-bold text-indigo-700 mb-4">Welcome to DevSync</h1>

      <p className="text-lg text-gray-700 max-w-xl mb-8">
        DevSync is your collaborative space for developer group chats, powered by AI.
        Mention <span className="font-mono text-indigo-600">@ai</span> to get instant help with debugging, code generation, and explanations.
      </p>

      <div className="flex gap-4 mb-8">
        <button
          onClick={() => navigate("/register")}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-6 rounded-xl shadow"
        >
          Sign Up
        </button>
        <button
          onClick={() => navigate("/login")}
          className="border border-indigo-600 hover:bg-indigo-100 text-indigo-700 font-semibold py-2 px-6 rounded-xl shadow"
        >
          Sign In
        </button>
      </div>

      <p className="text-sm text-gray-500">
        Build, chat, code - together. With <span className="font-semibold">@ai</span> in the loop.
      </p>
    </div>


  );
};

export default Root;
