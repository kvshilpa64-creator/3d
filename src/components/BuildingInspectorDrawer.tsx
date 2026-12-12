import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Layers,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DEPENDENCY_TYPE_LABELS,
  DependencyEdge,
  FAILURE_TYPE_LABELS,
  FailureType,
  InstitutionalComponent,
  SelectionTarget,
} from '../engine/types';

interface BuildingInspectorDrawerProps {
  component: InstitutionalComponent;
  allComponents: InstitutionalComponent[];
  dependencies: DependencyEdge[];
  selection: SelectionTarget;
  explodedFactor: number;
  onSelectFloor: (floorId: string | null, floorLevel?: number) => void;
  onSelectRoom: (floorId: string, roomId: string | null) => void;
  onFocusComponent: (componentId: string, floorLevel?: number) => void;
  onInjectFailure: (componentId: string, failureType: FailureType) => void;
  onApplyRecovery: (componentId: string, recoveryId: string) => void;
  onRevertRecovery: (componentId: string, recoveryId: string) => void;
  onEnableExploded: () => void;
  onClose: () => void;
}

const STATE_LABEL: Record<InstitutionalComponent['state'], { text: string; colorClass: string }> = {
  normal: { text: 'Nominal Operation', colorClass: 'text-emerald-300' },
  degraded: { text: 'Degraded Operation', colorClass: 'text-amber-300' },
  failed: { text: 'Operational Failure', colorClass: 'text-rose-400' },
  recovering: { text: 'Bypass / Recovering', colorClass: 'text-teal-300' },
  recovered: { text: 'Recovered', colorClass: 'text-emerald-300' },
};

export const BuildingInspectorDrawer: React.FC<BuildingInspectorDrawerProps> = ({
  component,
  allComponents,
  dependencies,
  selection,
  explodedFactor,
  onSelectFloor,
  onSelectRoom,
  onFocusComponent,
  onInjectFailure,
  onApplyRecovery,
  onRevertRecovery,
  onEnableExploded,
  onClose,
}) => {
  const [faultType, setFaultType] = useState<FailureType>(
    component.category === 'infrastructure_utility'
      ? 'power_outage'
      : component.category === 'transportation'
      ? 'transport_gridlock'
      : 'structural_lockdown'
  );

  const compMap = new Map(allComponents.map((c) => [c.id, c]));
  const incomingDeps = dependencies.filter((d) => d.targetId === component.id);
  const outgoingDeps = dependencies.filter((d) => d.sourceId === component.id);

  const activeFloor = component.floors.find((f) => f.id === selection.floorId) ?? null;
  const activeRoom =
    activeFloor?.rooms.find((r) => r.id === selection.roomId) ?? null;

  const stateMeta = STATE_LABEL[component.state];

  return (
    <aside className="fixed top-16 right-4 bottom-36 z-20 w-[370px] max-w-[92vw] bg-[#0B1120]/96 border border-slate-700/90 rounded-xl shadow-2xl flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
            <span>{component.code}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{CATEGORY_LABELS[component.category]}</span>
          </div>
          <h2 className="text-base font-semibold text-white mt-0.5 leading-snug">
            {component.name}
          </h2>
          <div className="flex items-center gap-2 text-xs mt-1">
            <span className={`font-medium ${stateMeta.colorClass}`}>{stateMeta.text}</span>
            {component.impactLevel !== 'none' && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-300 capitalize">
                  {component.impactLevel} Impact
                  {component.waveDepth >= 0 ? ` (Wave ${component.waveDepth})` : ''}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onFocusComponent(component.id)}
            title="Focus Camera on Building"
            className="p-1.5 text-slate-400 hover:text-cyan-300 rounded-md hover:bg-slate-800 cursor-pointer"
          >
            <Crosshair className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Inspector"
            className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
        {/* Description & Real Metrics */}
        <div>
          <p className="text-xs text-slate-300 leading-relaxed">{component.description}</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 pt-3 border-t border-slate-800/80 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Power Load</span>
              <span className="font-mono-tabular text-slate-100">{component.metrics.powerLoadKw} kW</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Network</span>
              <span className="font-mono-tabular text-slate-100">{component.metrics.networkMbps} Mbps</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Occupancy</span>
              <span className="font-mono-tabular text-slate-100">
                {component.metrics.occupancy}/{component.metrics.maxCapacity}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Reserve</span>
              <span className="font-mono-tabular text-slate-100">{component.metrics.backupReservePct}%</span>
            </div>
          </div>
        </div>

        {/* Multi-Floor & Room Selection */}
        <div className="pt-3 border-t border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-200">
              Floors & Interior Rooms ({component.floors.length})
            </h3>
            {component.floors.length > 1 && explodedFactor < 0.5 && (
              <button
                type="button"
                onClick={onEnableExploded}
                className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
              >
                <Layers className="w-3 h-3" />
                <span>Explode Floors</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {component.floors.map((floor) => {
              const isSelected = selection.floorId === floor.id;
              const fMeta = STATE_LABEL[floor.state];
              return (
                <div
                  key={floor.id}
                  className={`rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-cyan-500/70 bg-slate-800/80'
                      : 'border-slate-800 bg-slate-900/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFloor(isSelected ? null : floor.id, floor.level);
                      if (!isSelected) onFocusComponent(component.id, floor.level);
                    }}
                    className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {floor.elevationLabel} · {floor.name}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular">
                        {floor.occupancy}/{floor.capacity} occupants ·{' '}
                        <span className={fMeta.colorClass}>{fMeta.text}</span>
                      </div>
                    </div>
                  </button>

                  {isSelected && (
                    <div className="px-3 pb-2.5 pt-1 border-t border-slate-700/60 space-y-1">
                      {floor.rooms.map((room) => {
                        const isRoomSel = selection.roomId === room.id;
                        const rMeta = STATE_LABEL[room.state];
                        return (
                          <button
                            key={room.id}
                            type="button"
                            onClick={() => onSelectRoom(floor.id, isRoomSel ? null : room.id)}
                            className={`w-full px-2.5 py-1.5 rounded text-left text-xs flex items-center justify-between cursor-pointer ${
                              isRoomSel
                                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/50'
                                : 'bg-slate-950/60 text-slate-300 hover:bg-slate-800/80'
                            }`}
                          >
                            <span className="truncate">
                              <span className="font-mono-tabular text-slate-400 mr-1.5">{room.code}</span>
                              {room.name}
                            </span>
                            <span className={`text-[11px] shrink-0 ml-2 ${rMeta.colorClass}`}>
                              {room.state}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {activeRoom && (
            <div className="mt-2.5 p-2.5 rounded-lg bg-slate-900 border border-cyan-500/40 text-xs space-y-1">
              <div className="font-semibold text-cyan-200">
                Selected Room: {activeRoom.name} ({activeRoom.code})
              </div>
              <div className="text-slate-300 font-mono-tabular">
                Type: {activeRoom.roomType} · Capacity: {activeRoom.capacity} · Criticality:{' '}
                {activeRoom.criticality}
              </div>
            </div>
          )}
        </div>

        {/* Constraint Evaluation */}
        <div className="pt-3 border-t border-slate-800">
          <h3 className="text-xs font-semibold text-slate-200 mb-2">
            Evaluated System Constraints ({component.constraints.length})
          </h3>
          {component.constraints.length === 0 ? (
            <p className="text-xs text-slate-400">
              Primary infrastructure source node (no upstream dependency constraints).
            </p>
          ) : (
            <div className="space-y-1.5">
              {component.constraints.map((c) => (
                <div
                  key={c.id}
                  className="px-2.5 py-2 rounded-md bg-slate-900/70 border border-slate-800 text-xs flex items-start gap-2"
                >
                  {c.satisfied ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-slate-100 font-medium">{c.label}</div>
                    <div className="text-[11px] text-slate-400">
                      Requires {DEPENDENCY_TYPE_LABELS[c.requiredDependencyType]} ·{' '}
                      {c.satisfied ? (
                        <span className="text-emerald-300">Satisfied</span>
                      ) : (
                        <span className="text-rose-300">{c.violationReason ?? 'Violated'}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Failure Injection for this Component */}
        <div className="pt-3 border-t border-slate-800">
          <h3 className="text-xs font-semibold text-slate-200 mb-2">
            Failure Simulation on Component
          </h3>
          <div className="flex items-center gap-2">
            <select
              aria-label="Component Failure Type"
              value={faultType}
              onChange={(e) => setFaultType(e.target.value as FailureType)}
              className="flex-1 h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
            >
              {(Object.keys(FAILURE_TYPE_LABELS) as FailureType[]).map((ft) => (
                <option key={ft} value={ft}>
                  {FAILURE_TYPE_LABELS[ft]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onInjectFailure(component.id, faultType)}
              className="h-8 px-3 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-md flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Inject Fault</span>
            </button>
          </div>
        </div>

        {/* Recovery Actions */}
        <div className="pt-3 border-t border-slate-800">
          <h3 className="text-xs font-semibold text-slate-200 mb-2">
            Available Recovery Actions
          </h3>
          <div className="space-y-2">
            {component.recoveryOptions.map((rec) => {
              const applied = component.appliedRecoveryIds.includes(rec.id);
              return (
                <div
                  key={rec.id}
                  className="p-2.5 rounded-md bg-slate-900/70 border border-slate-800 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-slate-100">{rec.label}</span>
                    <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                      {rec.estimatedMinutes}m
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{rec.description}</p>
                  <button
                    type="button"
                    onClick={() =>
                      applied
                        ? onRevertRecovery(component.id, rec.id)
                        : onApplyRecovery(component.id, rec.id)
                    }
                    className={`w-full h-7 text-xs font-medium rounded flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      applied
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                        : 'bg-slate-800 hover:bg-emerald-600 text-slate-100'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{applied ? 'Recovery Active (Click to Revert)' : 'Execute Recovery Action'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Connected Dependencies */}
        <div className="pt-3 border-t border-slate-800">
          <h3 className="text-xs font-semibold text-slate-200 mb-2">
            Modeled Dependencies ({incomingDeps.length} In · {outgoingDeps.length} Out)
          </h3>
          <div className="space-y-1 text-xs">
            {incomingDeps.map((d) => {
              const src = compMap.get(d.sourceId);
              if (!src) return null;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onFocusComponent(src.id)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900/50 hover:bg-slate-800 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="truncate text-slate-300">
                    From <strong className="text-slate-100">{src.code}</strong> ({DEPENDENCY_TYPE_LABELS[d.dependencyType]})
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                    {d.activeState}
                  </span>
                </button>
              );
            })}
            {outgoingDeps.map((d) => {
              const tgt = compMap.get(d.targetId);
              if (!tgt) return null;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onFocusComponent(tgt.id)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900/50 hover:bg-slate-800 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="truncate text-slate-300">
                    Feeds <strong className="text-slate-100">{tgt.code}</strong> ({DEPENDENCY_TYPE_LABELS[d.dependencyType]})
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                    {d.activeState}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
