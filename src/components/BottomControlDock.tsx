import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  SkipForward,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Compass,
} from 'lucide-react';
import {
  CameraPreset,
  FAILURE_TYPE_LABELS,
  FailureType,
  InstitutionalComponent,
  SimulationSnapshot,
} from '../engine/types';

interface BottomControlDockProps {
  components: InstitutionalComponent[];
  selectedComponentId: string | null;
  snapshot: SimulationSnapshot;
  explodedFactor: number;
  showDependencies: boolean;
  showLabels: boolean;
  selectedFaultCompId: string;
  selectedFailureType: FailureType;
  onChangeFaultCompId: (id: string) => void;
  onChangeFailureType: (type: FailureType) => void;
  onStartFailure: () => void;
  onTogglePause: () => void;
  onStepWave: () => void;
  onResetSimulation: () => void;
  onStartRecovery: () => void;
  onOpenAffected: () => void;
  onToggleExploded: () => void;
  onChangeExplodedFactor: (val: number) => void;
  onToggleDependencies: () => void;
  onToggleLabels: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onPan: (dx: number, dz: number) => void;
  onResetCamera: () => void;
  onReplayFlythrough: () => void;
  onReplayAssembly: () => void;
  onSelectPreset: (preset: CameraPreset) => void;
}

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  components,
  snapshot,
  explodedFactor,
  showDependencies,
  showLabels,
  selectedFaultCompId,
  selectedFailureType,
  onChangeFaultCompId,
  onChangeFailureType,
  onStartFailure,
  onTogglePause,
  onStepWave,
  onResetSimulation,
  onStartRecovery,
  onOpenAffected,
  onToggleExploded,
  onChangeExplodedFactor,
  onToggleDependencies,
  onToggleLabels,
  onRotateLeft,
  onRotateRight,
  onZoomIn,
  onZoomOut,
  onPan,
  onResetCamera,
  onReplayFlythrough,
  onReplayAssembly,
  onSelectPreset,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [activeDockTab, setActiveDockTab] = useState<'simulation' | 'camera' | 'layers'>('simulation');

  const hasFaults = snapshot.activeFaults.length > 0;

  return (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(980px,95vw)] transition-transform duration-200 ${
        collapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
      }`}
    >
      {/* Collapse / Expand Drawer Handle */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="px-4 py-1.5 text-xs font-medium text-slate-200 bg-[#0F172A] border border-b-0 border-slate-700/90 rounded-t-lg flex items-center gap-1.5 hover:text-white cursor-pointer whitespace-nowrap"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>
      </div>

      {/* Main Solid Dark Dock Surface (no backdrop-blur over WebGL) */}
      <div className="bg-[#0B1120]/96 border border-slate-700/90 rounded-xl shadow-2xl p-3">
        {/* Top Row inside Dock: Segmented Tab Switcher + Live Status Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 mb-2.5 border-b border-slate-800">
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveDockTab('simulation')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDockTab === 'simulation'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Failure & Recovery Simulation
            </button>
            <button
              type="button"
              onClick={() => setActiveDockTab('layers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDockTab === 'layers'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Exploded View & Layers
            </button>
            <button
              type="button"
              onClick={() => setActiveDockTab('camera')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDockTab === 'camera'
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Camera & Navigation
            </button>
          </div>

          {/* Concise static simulation telemetry */}
          <div className="flex items-center gap-3 text-xs text-slate-300 font-mono-tabular">
            <span>
              Wave {snapshot.currentWave}/{snapshot.maxWave}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="truncate max-w-[300px] text-slate-300">{snapshot.lastEventMessage}</span>
          </div>
        </div>

        {/* Tab 1: Failure & Recovery Simulation Controls */}
        {activeDockTab === 'simulation' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Target Component"
                value={selectedFaultCompId}
                onChange={(e) => onChangeFaultCompId(e.target.value)}
                className="h-9 px-2.5 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-cyan-400 max-w-[210px]"
              >
                {components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Failure Type"
                value={selectedFailureType}
                onChange={(e) => onChangeFailureType(e.target.value as FailureType)}
                className="h-9 px-2.5 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-cyan-400 max-w-[205px]"
              >
                {(Object.keys(FAILURE_TYPE_LABELS) as FailureType[]).map((ft) => (
                  <option key={ft} value={ft}>
                    {FAILURE_TYPE_LABELS[ft]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onStartFailure}
                className="h-9 px-3.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Start Failure</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePause}
                disabled={!hasFaults}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {snapshot.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{snapshot.isPaused ? 'Resume' : 'Pause'}</span>
              </button>

              <button
                type="button"
                onClick={onStepWave}
                disabled={!hasFaults || snapshot.currentWave >= snapshot.maxWave}
                title="Advance cascade by one wave"
                className="h-9 px-2.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 rounded-md flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Step</span>
              </button>

              <button
                type="button"
                onClick={onOpenAffected}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Affected ({snapshot.affectedComponentIds.length})</span>
              </button>

              <button
                type="button"
                onClick={onStartRecovery}
                disabled={!hasFaults}
                className="h-9 px-3.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Start Recovery</span>
              </button>

              <button
                type="button"
                onClick={onResetSimulation}
                disabled={!hasFaults}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Exploded View & Layer Visibility */}
        {activeDockTab === 'layers' && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onToggleExploded}
                className={`h-9 px-3.5 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  explodedFactor > 0.1
                    ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{explodedFactor > 0.1 ? 'Collapse Floors' : 'Exploded View'}</span>
              </button>

              <div className="flex items-center gap-2">
                <label htmlFor="explode-range" className="text-xs text-slate-300 whitespace-nowrap">
                  Floor Separation
                </label>
                <input
                  id="explode-range"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={explodedFactor}
                  onChange={(e) => onChangeExplodedFactor(parseFloat(e.target.value))}
                  className="w-32 accent-cyan-400 cursor-pointer"
                />
                <span className="text-xs font-mono-tabular text-cyan-300 w-9">
                  {Math.round(explodedFactor * 100)}%
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleDependencies}
                className={`h-9 px-3.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showDependencies
                    ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40'
                    : 'bg-slate-900 text-slate-400 border border-slate-700'
                }`}
              >
                {showDependencies ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showDependencies ? 'Hide Dependencies' : 'Show Dependencies'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleLabels}
                className={`h-9 px-3.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showLabels
                    ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40'
                    : 'bg-slate-900 text-slate-400 border border-slate-700'
                }`}
              >
                {showLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showLabels ? 'Hide Room Labels' : 'Show Room Labels'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Camera & Navigation Controls */}
        {activeDockTab === 'camera' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onRotateLeft}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rotate Left</span>
              </button>
              <button
                type="button"
                onClick={onRotateRight}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate Right</span>
              </button>

              <div className="h-6 w-px bg-slate-700 mx-1" />

              <button
                type="button"
                onClick={onZoomIn}
                aria-label="Zoom In"
                className="h-9 px-2.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center gap-1 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Zoom +</span>
              </button>
              <button
                type="button"
                onClick={onZoomOut}
                aria-label="Zoom Out"
                className="h-9 px-2.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center gap-1 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
                <span>Zoom -</span>
              </button>

              <div className="h-6 w-px bg-slate-700 mx-1" />

              {/* Pan Controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onPan(-6, 0)}
                  aria-label="Pan Left"
                  className="h-9 w-8 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onPan(0, 6)}
                  aria-label="Pan Forward"
                  className="h-9 w-8 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onPan(0, -6)}
                  aria-label="Pan Back"
                  className="h-9 w-8 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center justify-center cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onPan(6, 0)}
                  aria-label="Pan Right"
                  className="h-9 w-8 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md flex items-center justify-center cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectPreset('campus_overview')}
                className="h-9 px-2.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer whitespace-nowrap"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => onSelectPreset('utility_corridor')}
                className="h-9 px-2.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer whitespace-nowrap"
              >
                Level 1 Utilities
              </button>
              <button
                type="button"
                onClick={() => onSelectPreset('academic_quad')}
                className="h-9 px-2.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer whitespace-nowrap"
              >
                Front Elevation
              </button>
              <button
                type="button"
                onClick={onReplayAssembly}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-amber-300" />
                <span>Replay Assembly</span>
              </button>
              <button
                type="button"
                onClick={onReplayFlythrough}
                className="h-9 px-3 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Replay Flythrough</span>
              </button>
              <button
                type="button"
                onClick={onResetCamera}
                className="h-9 px-3 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Reset Camera</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
