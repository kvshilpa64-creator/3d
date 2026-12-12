import React, { useState } from 'react';
import { ArrowRight, Lock, Shield, UserCheck } from 'lucide-react';

export interface DemoUserSession {
  email: string;
  roleLabel: string;
  operatorName: string;
}

interface DemoLoginPageProps {
  onLogin: (session: DemoUserSession) => void;
}

const DEMO_ROLES = [
  {
    id: 'ops',
    roleLabel: 'Campus Operations Director',
    operatorName: 'Dr. A. Menon',
    email: 'ops.director@omnis-x.edu',
  },
  {
    id: 'utilities',
    roleLabel: 'Infrastructure & Grid Lead',
    operatorName: 'R. Karthik',
    email: 'grid.lead@omnis-x.edu',
  },
  {
    id: 'academic',
    roleLabel: 'Academic Systems Admin',
    operatorName: 'S. Iyer',
    email: 'academic.admin@omnis-x.edu',
  },
];

export const DemoLoginPage: React.FC<DemoLoginPageProps> = ({ onLogin }) => {
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(0);
  const [email, setEmail] = useState(DEMO_ROLES[0].email);
  const [password, setPassword] = useState('omnisx-demo-2026');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectRole = (idx: number) => {
    setSelectedRoleIdx(idx);
    setEmail(DEMO_ROLES[idx].email);
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMsg('Please enter demo operator email and access key.');
      return;
    }
    const chosen = DEMO_ROLES[selectedRoleIdx];
    onLogin({
      email: email.trim(),
      roleLabel: chosen.roleLabel,
      operatorName: chosen.operatorName,
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#040508]/78">
      <div className="w-full max-w-[440px] bg-[#0B1120] border border-slate-700/90 rounded-2xl shadow-2xl p-7 space-y-6">
        {/* Brand Header */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xl font-bold tracking-tight text-white font-display">
              OMNIS-X
            </span>
            <span className="text-xs font-mono-tabular text-amber-300">
              Demo Access Portal
            </span>
          </div>
          <h1 className="text-lg font-semibold text-slate-100 leading-snug">
            Institutional 3D Digital Twin
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Sign in with a demo operator profile to launch the architectural assembly sequence and interactive cascading simulation.
          </p>
        </div>

        {/* Demo Operator Role Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-300">
            Select Demo Operator Profile
          </label>
          <div className="grid grid-cols-1 gap-1.5">
            {DEMO_ROLES.map((role, idx) => {
              const active = idx === selectedRoleIdx;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => handleSelectRole(idx)}
                  className={`px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between cursor-pointer ${
                    active
                      ? 'bg-slate-800/90 border-amber-400/70 text-white'
                      : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserCheck className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{role.roleLabel}</div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular truncate">
                        {role.operatorName} · {role.email}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="demo-email" className="block text-xs font-medium text-slate-300 mb-1">
              Operator Email
            </label>
            <input
              id="demo-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label htmlFor="demo-password" className="block text-xs font-medium text-slate-300 mb-1">
              Demo Access Key
            </label>
            <div className="relative">
              <input
                id="demo-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 pl-3 pr-9 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400 font-mono-tabular"
              />
              <Lock className="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-400">{errorMsg}</p>
          )}

          <button
            type="submit"
            className="w-full h-10 px-4 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Enter Digital Twin</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-3 border-t border-slate-800/90 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-amber-300" />
            <span>Demo environment · Pre-populated credentials</span>
          </span>
        </div>
      </div>
    </div>
  );
};
