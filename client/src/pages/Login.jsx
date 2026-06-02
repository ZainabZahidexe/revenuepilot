import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Rocket } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    
    try {
      // 1. Try to login
      let res;
      try {
          res = await api('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
          });
      } catch (loginErr) {
          // 2. If login fails, try to sign up automatically (Hackathon trick for fast demos!)
          if (loginErr.message.includes('Invalid')) {
              res = await api('/auth/signup', {
                  method: 'POST',
                  body: JSON.stringify({ email, password })
              });
          } else {
              throw loginErr;
          }
      }
      
      localStorage.setItem('token', res.token);
      navigate('/dashboard');
    } catch (err) {
      setError(err?.message || 'Authentication failed');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="bg-blue-600 p-3 rounded-lg mb-4">
            <Rocket className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">RevenuePilot</h1>
          <p className="text-slate-500">Sign in to your dashboard</p>
        </div>

        {error && <div className="bg-red-50 text-red-600 p-3 rounded-md mb-4 text-sm">{error}</div>}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input 
              type="email" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-600 outline-none"
              required 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-600 outline-none"
              required 
            />
          </div>
          <button type="submit" className="w-full bg-blue-600 text-white font-medium py-2 rounded-md hover:bg-blue-700 transition">
            Sign In / Register
          </button>
        </form>
      </div>
    </div>
  );
}