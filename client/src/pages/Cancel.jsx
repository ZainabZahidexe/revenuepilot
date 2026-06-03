import { XCircle } from 'lucide-react';

export default function Cancel() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center max-w-md">
        <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Checkout Canceled</h1>
        <p className="text-slate-500 mb-6">You have not been charged. You can try again whenever you are ready.</p>
        <a href="http://localhost:5000/demo.html" className="bg-blue-600 text-white px-6 py-2 rounded-md font-medium hover:bg-blue-700 transition">
          Return to Website
        </a>
      </div>
    </div>
  );
}