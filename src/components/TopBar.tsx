import React from 'react';
import { SimulationSnapshot } from '../engine/types';

export type ActiveDrawerTab = 'none' | 'affected' | 'dependencies' | 'registry';

interface TopBarProps {
  totalComponents: number;
  snapshot: SimulationSnapshot;
  activeTab: ActiveDrawerTab;
  operatorName?: string;
  onChangeTab: (tab: ActiveDrawerTab) => void;
  onQuickPowerOutage: () => void;
  onResetSimulation: () => void;
  onSignOut?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  totalComponents,
  snapshot,
  activeTab,
  operatorName,
  onChangeTab,
  onQuickPowerOutage,
  onResetSimulation,
  onSignOut,
}) => {
  const affectedCount = snapshot.affectedComponentIds.length;
  const recoveredCount = snapshot.recoveredComponentIds.length;
  const hasSimulation = snapshot.activeFaults.length > 0;

  return (
    <header className="fixed top-0 left-0 right-0 z-30 h-14 px-6 flex items-center justify-between gap-8 bg-[#0B1120]/95 border-b border-slate-800/90">
      {/* Zone 1: Single-element Brand Wordmark */}
      <a
        href="#campus"
        onClick={(e) => {
          e.preventDefault();
          onChangeTab('none');
        }}
        className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 font-display"
      >
        OMNIS-X
      </a>

      {/* Zone 2: Clean Single-Line Navigation Links */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
        <button
          type="button"
          onClick={() => onChangeTab('none')}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
            activeTab === 'none'
              ? 'text-cyan-300 border-cyan-400'
              : 'text-slate-300 border-transparent hover:text-white'
          }`}
        >
          3D Campus Twin
        </button>
        <button
          type="button"
          onClick={() => onChangeTab(activeTab === 'affected' ? 'none' : 'affected')}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
            activeTab === 'affected'
              ? 'text-cyan-300 border-cyan-400'
              : 'text-slate-300 border-transparent hover:text-white'
          }`}
        >
          Affected Systems ({affectedCount})
        </button>
        <button
          type="button"
          onClick={() => onChangeTab(activeTab === 'dependencies' ? 'none' : 'dependencies')}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
            activeTab === 'dependencies'
              ? 'text-cyan-300 border-cyan-400'
              : 'text-slate-300 border-transparent hover:text-white'
          }`}
        >
          Dependencies & Constraints
        </button>
        <button
          type="button"
          onClick={() => onChangeTab(activeTab === 'registry' ? 'none' : 'registry')}
          className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
            activeTab === 'registry'
              ? 'text-cyan-300 border-cyan-400'
              : 'text-slate-300 border-transparent hover:text-white'
          }`}
        >
          Registry ({totalComponents})
        </button>
      </nav>

      {/* Zone 3: Real Summary + Primary Action + Operator */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 font-mono-tabular whitespace-nowrap">
          {operatorName && (
            <>
              <span className="text-slate-300">{operatorName}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{totalComponents} Systems</span>
          <span aria-hidden="true">·</span>
          <span className={affectedCount > 0 ? 'text-amber-300 font-medium' : 'text-emerald-300'}>
            {affectedCount > 0 ? `${affectedCount} Affected` : 'All Nominal'}
          </span>
          {recoveredCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300">{recoveredCount} Recovered</span>
            </>
          )}
        </div>

        {hasSimulation ? (
          <button
            type="button"
            onClick={onResetSimulation}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Twin
          </button>
        ) : (
          <button
            type="button"
            onClick={onQuickPowerOutage}
            className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Simulate Outage
          </button>
        )}

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign Out
          </button>
        )}
      </div>
    </header>
  );
};
