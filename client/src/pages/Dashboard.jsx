import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../lib/api';
import { DollarSign, Users, LogOut, Activity } from 'lucide-react';

export default function Dashboard() {
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const data = await api('/metrics/mrr');
        setMetrics(data.data);
      } catch (err) {
        // MENTOR FIX: Hardened Error Handling
        const message = err?.message || '';
        setError('Failed to load metrics. Please log in again.');
        
        if (message.toLowerCase().includes('token') || message.toLowerCase().includes('unauthorized')) {
            handleLogout();
        }
      }
    };
    fetchMetrics();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  if (error) return <div className="min-h-screen flex items-center justify-center text-red-600 bg-slate-50">{error}</div>;
  if (!metrics) return <div className="min-h-screen flex items-center justify-center text-slate-500 bg-slate-50">Loading dashboard...</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Activity className="text-blue-600 w-6 h-6" />
          <h1 className="text-xl font-bold text-slate-900">RevenuePilot</h1>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 font-medium">
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </header>

      <main className="max-w-5xl mx-auto p-8">
        <h2 className="text-2xl font-bold text-slate-900 mb-6">Financial Overview</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="bg-green-100 p-4 rounded-full text-green-600">
              <DollarSign className="w-8 h-8" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Monthly Recurring Revenue</p>
              <p className="text-3xl font-bold text-slate-900">${metrics.currentMRR}</p>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="bg-blue-100 p-4 rounded-full text-blue-600">
              <Users className="w-8 h-8" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Active Subscriptions</p>
              <p className="text-3xl font-bold text-slate-900">{metrics.activeSubscriptions}</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-6">MRR Growth (6 Months projected)</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metrics.chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b'}} tickFormatter={(value) => `$${value}`} />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  formatter={(value) => [`$${value}`, 'MRR']}
                />
                <Line type="monotone" dataKey="mrr" stroke="#2563eb" strokeWidth={3} dot={{r: 4, fill: '#2563eb', strokeWidth: 2, stroke: '#fff'}} activeDot={{r: 6}} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </main>
    </div>
  );
}