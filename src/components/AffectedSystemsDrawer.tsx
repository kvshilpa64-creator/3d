import React from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, X, AlertTriangle } from 'lucide-react';
import {
  DEPENDENCY_TYPE_LABELS,
  InstitutionalComponent,
  SimulationSnapshot,
} from '../engine/types';

interface AffectedSystemsDrawerProps {
  components: InstitutionalComponent[];
  snapshot: SimulationSnapshot;
  onFocusComponent: (id: string) => void;
  onApplyRecovery: (componentId: string, recoveryId: string) => void;
  onExecuteSystemRecovery: () => void;
  onClose: () => void;
}

export const AffectedSystemsDrawer: React.FC<AffectedSystemsDrawerProps> = ({
  components,
  snapshot,
  onFocusComponent,
  onApplyRecovery,
  onExecuteSystemRecovery,
  onClose,
}) => {
  const affectedComps = components.filter(
    (c) => c.state === 'failed' || c.state === 'degraded' || c.state === 'recovering'
  );
  const recoveredComps = components.filter((c) => c.state === 'recovered');

  return (
    <aside className="fixed top-16 left-4 bottom-36 z-20 w-[390px] max-w-[92vw] bg-[#0B1120]/96 border border-slate-700/90 rounded-xl shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Cascading Impact & Recovery Status
          </h2>
          <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
            {affectedComps.length} Affected · {recoveredComps.length} Recovered ·{' '}
            {snapshot.unresolvedViolationsCount} Unresolved Constraints
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Affected Systems"
          className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
        {snapshot.activeFaults.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
            <div className="text-sm font-medium text-slate-100">
              All Institutional Systems Nominal
            </div>
            <p className="text-xs text-slate-400 max-w-[260px] mx-auto">
              Select a component and start a failure simulation from the bottom dock to trace cascading constraints.
            </p>
          </div>
        ) : (
          <>
            {/* System-wide Recovery CTA */}
            {affectedComps.length > 0 && (
              <button
                type="button"
                onClick={onExecuteSystemRecovery}
                className="w-full h-9 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Execute Guided Recovery on Root & Critical Systems</span>
              </button>
            )}

            {/* Cascading Failure Path */}
            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">
                Modeled Cascading Propagation Path ({snapshot.cascadePaths.length})
              </h3>
              {snapshot.cascadePaths.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Root fault contained or awaiting next propagation wave.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {snapshot.cascadePaths.map((step, idx) => (
                    <div
                      key={`${step.edgeId}-${idx}`}
                      className="p-2.5 rounded-md bg-slate-900/75 border border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                        <span>Wave {step.wave} · {DEPENDENCY_TYPE_LABELS[step.dependencyType]}</span>
                        <span className={step.resultingState === 'failed' ? 'text-rose-400' : 'text-amber-300'}>
                          {step.resultingState}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-100 font-medium flex-wrap">
                        <button
                          type="button"
                          onClick={() => onFocusComponent(step.fromId)}
                          className="hover:text-cyan-300 underline decoration-slate-600 cursor-pointer"
                        >
                          {step.fromName}
                        </button>
                        <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                        <button
                          type="button"
                          onClick={() => onFocusComponent(step.toId)}
                          className="hover:text-cyan-300 underline decoration-slate-600 cursor-pointer"
                        >
                          {step.toName}
                        </button>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Constraint violated: {step.violatedConstraint}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Remaining Unresolved / Affected Components */}
            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">
                Remaining Affected Systems ({affectedComps.length})
              </h3>
              <div className="space-y-2">
                {affectedComps.map((c) => {
                  const firstRec = c.recoveryOptions[0];
                  return (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-md bg-slate-900/80 border border-slate-800 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onFocusComponent(c.id)}
                          className="font-medium text-slate-100 hover:text-cyan-300 text-left truncate cursor-pointer"
                        >
                          {c.code} · {c.name}
                        </button>
                        <span
                          className={`text-[11px] font-medium shrink-0 ${
                            c.impactLevel === 'primary'
                              ? 'text-rose-400'
                              : c.state === 'recovering'
                              ? 'text-teal-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {c.impactLevel === 'primary' ? 'Primary' : `Wave ${c.waveDepth}`} · {c.state}
                        </span>
                      </div>

                      {c.constraints.some((r) => !r.satisfied) && (
                        <div className="text-[11px] text-rose-300 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>
                            {c.constraints.filter((r) => !r.satisfied).length} unresolved constraint(s)
                          </span>
                        </div>
                      )}

                      {firstRec && !c.appliedRecoveryIds.includes(firstRec.id) && (
                        <button
                          type="button"
                          onClick={() => onApplyRecovery(c.id, firstRec.id)}
                          className="w-full h-7 px-2 text-[11px] font-medium bg-slate-800 hover:bg-emerald-600 text-slate-100 rounded transition-colors cursor-pointer"
                        >
                          Recover: {firstRec.label}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recovered Systems */}
            {recoveredComps.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-emerald-300 mb-2">
                  Recovered Systems ({recoveredComps.length})
                </h3>
                <div className="space-y-1">
                  {recoveredComps.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onFocusComponent(c.id)}
                      className="w-full px-2.5 py-1.5 rounded bg-emerald-950/30 border border-emerald-800/50 text-xs text-left flex items-center justify-between cursor-pointer hover:bg-emerald-950/50"
                    >
                      <span className="text-slate-100 truncate">{c.code} · {c.name}</span>
                      <span className="text-emerald-300 text-[11px] shrink-0">Restored</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
