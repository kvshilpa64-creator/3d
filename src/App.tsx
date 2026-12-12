import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AffectedSystemsDrawer } from './components/AffectedSystemsDrawer';
import { BottomControlDock } from './components/BottomControlDock';
import { BuildingInspectorDrawer } from './components/BuildingInspectorDrawer';
import { ComponentRegistryDrawer } from './components/ComponentRegistryDrawer';
import { DemoLoginPage, DemoUserSession } from './components/DemoLoginPage';
import { ActiveDrawerTab, TopBar } from './components/TopBar';
import { INITIAL_COMPONENTS, INITIAL_DEPENDENCIES } from './engine/campusSeed';
import { evaluateDigitalTwin } from './engine/simulationEngine';
import {
  ActiveFault,
  CameraPreset,
  DependencyEdge,
  DependencyType,
  FailureType,
  InstitutionalComponent,
  SelectionTarget,
} from './engine/types';
import { CampusSceneController, ProjectedLabel } from './scene/CampusSceneController';

function getLabelBadgeText(
  state: InstitutionalComponent['state'],
  impact: InstitutionalComponent['impactLevel']
): { label: string; borderClass: string; textClass: string } {
  if (state === 'failed') {
    if (impact === 'primary') {
      return {
        label: 'PRIMARY FAIL',
        borderClass: 'border-rose-500/90 bg-[#1a0a0e]/95',
        textClass: 'text-rose-300',
      };
    }
    return {
      label: 'CASCADED FAIL',
      borderClass: 'border-orange-500/90 bg-[#1a1008]/95',
      textClass: 'text-orange-300',
    };
  }
  if (state === 'degraded') {
    return {
      label: 'DEGRADED',
      borderClass: 'border-amber-500/85 bg-[#191408]/95',
      textClass: 'text-amber-300',
    };
  }
  if (state === 'recovering') {
    return {
      label: 'RECOVERING',
      borderClass: 'border-teal-400/85 bg-[#081a19]/95',
      textClass: 'text-teal-300',
    };
  }
  if (state === 'recovered') {
    return {
      label: 'RECOVERED',
      borderClass: 'border-emerald-500/85 bg-[#081a12]/95',
      textClass: 'text-emerald-300',
    };
  }
  return {
    label: '',
    borderClass: 'border-slate-700/90 bg-[#0B1120]/90',
    textClass: 'text-slate-200',
  };
}

export default function App() {
  // Common source of truth for institutional model & simulation
  const [baseComponents, setBaseComponents] = useState<InstitutionalComponent[]>(INITIAL_COMPONENTS);
  const [baseDependencies, setBaseDependencies] = useState<DependencyEdge[]>(INITIAL_DEPENDENCIES);

  const [activeFaults, setActiveFaults] = useState<ActiveFault[]>([]);
  const [appliedRecoveriesByComp, setAppliedRecoveriesByComp] = useState<Record<string, string[]>>({});
  const [waveLimit, setWaveLimit] = useState<number>(0);
  const [simMode, setSimMode] = useState<'normal' | 'failure_cascade' | 'recovery'>('normal');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [lastEventMessage, setLastEventMessage] = useState<string>(
    'All institutional systems operating within nominal constraints.'
  );

  // Demo Login & Cinematic Assembly Sequence state
  const [demoSession, setDemoSession] = useState<DemoUserSession | null>(null);
  const [assemblyState, setAssemblyState] = useState<{ active: boolean; phaseText: string }>({
    active: false,
    phaseText: '',
  });

  // Selection & UI state
  const [selection, setSelection] = useState<SelectionTarget | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveDrawerTab>('none');
  const [explodedFactor, setExplodedFactor] = useState<number>(0);
  const [showDependencies, setShowDependencies] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [contextError, setContextError] = useState<string | null>(null);

  // Simulation target selectors in bottom dock
  const [selectedFaultCompId, setSelectedFaultCompId] = useState<string>('util-substation');
  const [selectedFailureType, setSelectedFailureType] = useState<FailureType>('power_outage');

  // Projected 3D->2D labels from Three.js scene
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

  // Evaluate the digital twin deterministically
  const simulation = useMemo(
    () =>
      evaluateDigitalTwin(
        baseComponents,
        baseDependencies,
        activeFaults,
        appliedRecoveriesByComp,
        waveLimit,
        simMode,
        isRunning,
        isPaused,
        lastEventMessage
      ),
    [
      baseComponents,
      baseDependencies,
      activeFaults,
      appliedRecoveriesByComp,
      waveLimit,
      simMode,
      isRunning,
      isPaused,
      lastEventMessage,
    ]
  );

  // Auto-advance cascade waves smoothly
  useEffect(() => {
    if (!isRunning || isPaused || activeFaults.length === 0) return;
    if (waveLimit >= simulation.snapshot.maxWave) {
      return;
    }
    const timer = window.setTimeout(() => {
      setWaveLimit((w) => w + 1);
    }, 1250);
    return () => window.clearTimeout(timer);
  }, [isRunning, isPaused, activeFaults.length, waveLimit, simulation.snapshot.maxWave]);

  // Three.js Scene Controller lifecycle (mounted once in isolated div)
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneControllerRef = useRef<CampusSceneController | null>(null);

  const handleSceneSelect = useCallback((target: SelectionTarget | null) => {
    setSelection(target);
    if (target) {
      setSelectedFaultCompId(target.componentId);
    }
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = new CampusSceneController(mount, {
      onSelect: handleSceneSelect,
      onHover: () => {},
      onLabelsUpdated: (labels) => setProjectedLabels(labels),
      onAssemblyStateChange: (next) => setAssemblyState(next),
      onContextError: (msg) => setContextError(msg),
    });
    sceneControllerRef.current = controller;

    return () => {
      controller.dispose();
      sceneControllerRef.current = null;
    };
  }, [handleSceneSelect]);

  const handleLogin = useCallback((session: DemoUserSession) => {
    setDemoSession(session);
    setSelection(null);
    setActiveTab('none');
    setExplodedFactor(0);
    setAssemblyState({ active: true, phaseText: 'Cinematic Campus Overview' });
    sceneControllerRef.current?.startAssemblySequence();
  }, []);

  const handleSignOut = useCallback(() => {
    setDemoSession(null);
    setSelection(null);
    setActiveTab('none');
    setExplodedFactor(0);
    setAssemblyState({ active: false, phaseText: '' });
    sceneControllerRef.current?.setIdleBeforeLogin(true);
  }, []);

  // Synchronize OMNIS-X data & simulation state to the 3D scene on every change
  useEffect(() => {
    sceneControllerRef.current?.syncData(
      simulation.components,
      simulation.dependencies,
      selection,
      {
        explodedFactor,
        showDependencies,
        isPaused,
      }
    );
  }, [simulation, selection, explodedFactor, showDependencies, isPaused]);

  // Actions: Failure Injection, Pause/Step/Reset, Recovery
  const injectFailure = useCallback(
    (componentId: string, failureType: FailureType) => {
      const targetComp = baseComponents.find((c) => c.id === componentId);
      setActiveFaults((prev) => {
        const filtered = prev.filter((f) => f.componentId !== componentId);
        return [
          ...filtered,
          {
            id: `fault-${Date.now()}`,
            componentId,
            failureType,
            injectedAtStep: 0,
          },
        ];
      });
      // Clear previous recoveries on the newly faulted node
      setAppliedRecoveriesByComp((prev) => {
        const next = { ...prev };
        delete next[componentId];
        return next;
      });
      setWaveLimit(0);
      setSimMode('failure_cascade');
      setIsRunning(true);
      setIsPaused(false);
      setLastEventMessage(
        `Fault injected at ${targetComp?.code ?? componentId}: propagating constraints.`
      );
      setSelection({ componentId, floorId: null, roomId: null });
      sceneControllerRef.current?.focusComponent(componentId);
    },
    [baseComponents]
  );

  const handleResetSimulation = useCallback(() => {
    setActiveFaults([]);
    setAppliedRecoveriesByComp({});
    setWaveLimit(0);
    setSimMode('normal');
    setIsRunning(false);
    setIsPaused(false);
    setLastEventMessage('Simulation reset. All institutional systems nominal.');
  }, []);

  const handleApplyRecovery = useCallback(
    (componentId: string, recoveryId: string) => {
      const comp = baseComponents.find((c) => c.id === componentId);
      const rec = comp?.recoveryOptions.find((r) => r.id === recoveryId);
      setAppliedRecoveriesByComp((prev) => {
        const existing = prev[componentId] ?? [];
        if (existing.includes(recoveryId)) return prev;
        return { ...prev, [componentId]: [...existing, recoveryId] };
      });
      setSimMode('recovery');
      setLastEventMessage(
        `Recovery applied on ${comp?.code ?? componentId}: ${rec?.label ?? 'Restoring feed'}.`
      );
    },
    [baseComponents]
  );

  const handleRevertRecovery = useCallback((componentId: string, recoveryId: string) => {
    setAppliedRecoveriesByComp((prev) => {
      const existing = prev[componentId] ?? [];
      return {
        ...prev,
        [componentId]: existing.filter((id) => id !== recoveryId),
      };
    });
  }, []);

  const handleGuidedRecovery = useCallback(() => {
    // Prefer recovering primary root fault nodes first; if roots already mitigated, recover remaining degraded/failed nodes
    const nextRecoveries: Record<string, string[]> = { ...appliedRecoveriesByComp };
    let recoveredCount = 0;

    for (const fault of activeFaults) {
      const comp = simulation.components.find((c) => c.id === fault.componentId);
      if (!comp || comp.state === 'recovered') continue;
      const matching =
        comp.recoveryOptions.find(
          (r) => r.mitigatesFailureTypes.includes(fault.failureType) && r.restorationMode === 'full_restore'
        ) ??
        comp.recoveryOptions.find((r) => r.mitigatesFailureTypes.includes(fault.failureType)) ??
        comp.recoveryOptions[0];

      if (matching) {
        const current = nextRecoveries[comp.id] ?? [];
        if (!current.includes(matching.id)) {
          nextRecoveries[comp.id] = [...current, matching.id];
          recoveredCount++;
        }
      }
    }

    if (recoveredCount === 0) {
      // Recover remaining affected downstream components individually
      for (const comp of simulation.components) {
        if (comp.state === 'failed' || comp.state === 'degraded') {
          const rec = comp.recoveryOptions[0];
          if (rec) {
            const current = nextRecoveries[comp.id] ?? [];
            if (!current.includes(rec.id)) {
              nextRecoveries[comp.id] = [...current, rec.id];
              recoveredCount++;
            }
          }
        }
      }
    }

    setAppliedRecoveriesByComp(nextRecoveries);
    setSimMode('recovery');
    setLastEventMessage(
      recoveredCount > 0
        ? `Executed recovery across ${recoveredCount} system${recoveredCount === 1 ? '' : 's'}.`
        : 'All available recovery options are already active.'
    );
  }, [activeFaults, appliedRecoveriesByComp, simulation.components]);

  // Real CRUD handlers synced to 3D campus
  const handleAddComponent = useCallback(
    (comp: InstitutionalComponent, initialUpstreamId?: string, initialDepType?: DependencyType) => {
      setBaseComponents((prev) => [...prev, comp]);
      if (initialUpstreamId && initialDepType) {
        setBaseDependencies((prev) => [
          ...prev,
          {
            id: `dep-${Date.now()}`,
            sourceId: initialUpstreamId,
            targetId: comp.id,
            dependencyType: initialDepType,
            criticality: 'hard',
            label: `${comp.code} Primary Feed`,
            activeState: 'nominal',
          },
        ]);
      }
      setSelection({ componentId: comp.id, floorId: null, roomId: null });
      setTimeout(() => sceneControllerRef.current?.focusComponent(comp.id), 60);
    },
    []
  );

  const handleUpdateComponentName = useCallback(
    (id: string, name: string, floorsCount: number) => {
      const clampedFloors = Math.max(1, Math.min(5, floorsCount));
      setBaseComponents((prev) =>
        prev.map((c) => {
          if (c.id !== id) return c;
          let nextFloors = [...c.floors];
          if (clampedFloors > nextFloors.length) {
            for (let i = nextFloors.length; i < clampedFloors; i++) {
              nextFloors.push({
                id: `${c.id}-f${i + 1}`,
                level: i + 1,
                name: `Level ${i + 1} Wing`,
                elevationLabel: `Floor ${i + 1}`,
                state: 'normal',
                occupancy: 50,
                capacity: 100,
                rooms: [
                  {
                    id: `${c.id}-r${i + 1}-a`,
                    name: `Room ${i + 1}01`,
                    code: `${c.code}-${i + 1}A`,
                    roomType: 'Operations',
                    capacity: 50,
                    state: 'normal',
                    criticality: 'standard',
                  },
                ],
              });
            }
          } else if (clampedFloors < nextFloors.length) {
            nextFloors = nextFloors.slice(0, clampedFloors);
          }
          return { ...c, name: name.trim() || c.name, floors: nextFloors };
        })
      );
    },
    []
  );

  const handleDeleteComponent = useCallback((id: string) => {
    setBaseComponents((prev) => prev.filter((c) => c.id !== id));
    setBaseDependencies((prev) => prev.filter((d) => d.sourceId !== id && d.targetId !== id));
    setActiveFaults((prev) => prev.filter((f) => f.componentId !== id));
    setSelection((prev) => (prev?.componentId === id ? null : prev));
  }, []);

  const handleAddDependency = useCallback((edge: DependencyEdge) => {
    setBaseDependencies((prev) => [...prev, edge]);
  }, []);

  const handleDeleteDependency = useCallback((id: string) => {
    setBaseDependencies((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const selectedComponent = useMemo(
    () =>
      selection
        ? simulation.components.find((c) => c.id === selection.componentId) ?? null
        : null,
    [selection, simulation.components]
  );

  const isInteractiveReady = demoSession !== null && !assemblyState.active;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#040508] select-none">
      {/* Dedicated WebGL Mount Container (never unmounted by React state) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Fallback Banner if WebGL Context interrupted */}
      {contextError && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-rose-950 border border-rose-500 rounded-md text-xs text-rose-100">
          {contextError}
        </div>
      )}

      {/* Stage 1: Demo Login Page */}
      {!demoSession && <DemoLoginPage onLogin={handleLogin} />}

      {/* Stage 2: Sequential Building Assembly Intro Caption */}
      {demoSession && assemblyState.active && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-30 flex items-center gap-4 px-5 py-3 bg-[#0B1120]/96 border border-slate-700/90 rounded-xl shadow-2xl">
          <div className="space-y-0.5">
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-amber-300">
              OMNIS-X · Architectural Assembly
            </div>
            <div className="text-sm font-medium text-slate-100 whitespace-nowrap">
              {assemblyState.phaseText}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <button
            type="button"
            onClick={() => sceneControllerRef.current?.skipAssemblySequence()}
            className="px-3.5 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            Skip Intro
          </button>
        </div>
      )}

      {/* Stage 3: Interactive Digital Twin UI */}
      {isInteractiveReady && (
        <>
          {/* Projected 3D Building Identification Labels */}
          {showLabels && (
            <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
              {projectedLabels.map((lbl) => {
                if (!lbl.visible) return null;
                const isSel = selection?.componentId === lbl.id;
                const badge = getLabelBadgeText(lbl.state, lbl.impactLevel);
                return (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => {
                      setSelection({ componentId: lbl.id, floorId: null, roomId: null });
                      setSelectedFaultCompId(lbl.id);
                    }}
                    style={{
                      transform: `translate3d(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px, 0) translate(-50%, -100%)`,
                    }}
                    className={`pointer-events-auto absolute top-0 left-0 px-2 py-1 rounded border text-[11px] leading-tight transition-colors cursor-pointer whitespace-nowrap ${
                      isSel
                        ? 'border-cyan-400 bg-[#0F172A] text-white shadow-lg'
                        : `${badge.borderClass} text-slate-200 hover:border-cyan-400`
                    }`}
                  >
                    <span className="font-mono-tabular text-[10px] text-slate-400 mr-1.5">
                      {lbl.code}
                    </span>
                    <span className="font-medium">{lbl.name}</span>
                    {badge.label && (
                      <span className={`ml-1.5 font-mono-tabular text-[10px] font-semibold ${badge.textClass}`}>
                        · {badge.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Top Navigation Bar */}
          <TopBar
            totalComponents={simulation.components.length}
            snapshot={simulation.snapshot}
            activeTab={activeTab}
            operatorName={demoSession.operatorName}
            onChangeTab={setActiveTab}
            onQuickPowerOutage={() => injectFailure('util-substation', 'power_outage')}
            onResetSimulation={handleResetSimulation}
            onSignOut={handleSignOut}
          />

          {/* Left Contextual Drawers (Affected Systems / Dependencies / Registry) */}
          {activeTab === 'affected' && (
            <AffectedSystemsDrawer
              components={simulation.components}
              snapshot={simulation.snapshot}
              onFocusComponent={(id) => {
                setSelection({ componentId: id, floorId: null, roomId: null });
                sceneControllerRef.current?.focusComponent(id);
              }}
              onApplyRecovery={handleApplyRecovery}
              onExecuteSystemRecovery={handleGuidedRecovery}
              onClose={() => setActiveTab('none')}
            />
          )}

          {(activeTab === 'registry' || activeTab === 'dependencies') && (
            <ComponentRegistryDrawer
              mode={activeTab}
              components={simulation.components}
              dependencies={simulation.dependencies}
              onAddComponent={handleAddComponent}
              onUpdateComponentName={handleUpdateComponentName}
              onDeleteComponent={handleDeleteComponent}
              onAddDependency={handleAddDependency}
              onDeleteDependency={handleDeleteDependency}
              onFocusComponent={(id) => {
                setSelection({ componentId: id, floorId: null, roomId: null });
                sceneControllerRef.current?.focusComponent(id);
              }}
              onClose={() => setActiveTab('none')}
            />
          )}

          {/* Right Contextual Building / Floor / Room Inspector */}
          {selectedComponent && selection && (
            <BuildingInspectorDrawer
              component={selectedComponent}
              allComponents={simulation.components}
              dependencies={simulation.dependencies}
              selection={selection}
              explodedFactor={explodedFactor}
              onSelectFloor={(floorId, floorLevel) => {
                setSelection({ componentId: selectedComponent.id, floorId, roomId: null });
                if (floorId && floorLevel && explodedFactor < 0.2) {
                  setExplodedFactor(0.85);
                }
              }}
              onSelectRoom={(floorId, roomId) =>
                setSelection({ componentId: selectedComponent.id, floorId, roomId })
              }
              onFocusComponent={(id) =>
                sceneControllerRef.current?.focusComponent(id)
              }
              onInjectFailure={injectFailure}
              onApplyRecovery={handleApplyRecovery}
              onRevertRecovery={handleRevertRecovery}
              onEnableExploded={() => setExplodedFactor(1)}
              onClose={() => setSelection(null)}
            />
          )}

          {/* Collapsible Bottom Control Dock */}
          <BottomControlDock
            components={simulation.components}
            selectedComponentId={selection?.componentId ?? null}
            snapshot={simulation.snapshot}
            explodedFactor={explodedFactor}
            showDependencies={showDependencies}
            showLabels={showLabels}
            selectedFaultCompId={selectedFaultCompId}
            selectedFailureType={selectedFailureType}
            onChangeFaultCompId={setSelectedFaultCompId}
            onChangeFailureType={setSelectedFailureType}
            onStartFailure={() => injectFailure(selectedFaultCompId, selectedFailureType)}
            onTogglePause={() => setIsPaused((p) => !p)}
            onStepWave={() => setWaveLimit((w) => w + 1)}
            onResetSimulation={handleResetSimulation}
            onStartRecovery={handleGuidedRecovery}
            onOpenAffected={() => setActiveTab('affected')}
            onToggleExploded={() => setExplodedFactor((v) => (v > 0.1 ? 0 : 1))}
            onChangeExplodedFactor={setExplodedFactor}
            onToggleDependencies={() => setShowDependencies((v) => !v)}
            onToggleLabels={() => setShowLabels((v) => !v)}
            onRotateLeft={() => sceneControllerRef.current?.rotateCampus(Math.PI / 6)}
            onRotateRight={() => sceneControllerRef.current?.rotateCampus(-Math.PI / 6)}
            onZoomIn={() => sceneControllerRef.current?.zoomCampus(0.82)}
            onZoomOut={() => sceneControllerRef.current?.zoomCampus(1.22)}
            onPan={(dx, dz) => sceneControllerRef.current?.panCampus(dx, dz)}
            onResetCamera={() => sceneControllerRef.current?.resetCamera()}
            onReplayFlythrough={() => sceneControllerRef.current?.replayFlythrough()}
            onReplayAssembly={() => {
              setSelection(null);
              setActiveTab('none');
              setExplodedFactor(0);
              sceneControllerRef.current?.startAssemblySequence();
            }}
            onSelectPreset={(preset: CameraPreset) => sceneControllerRef.current?.setCameraPreset(preset)}
          />
        </>
      )}
    </div>
  );
}
