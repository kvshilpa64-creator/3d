import {
  ActiveFault,
  CascadePathStep,
  ConstraintRule,
  DependencyEdge,
  DependencyType,
  FailureImpactLevel,
  FailureType,
  InstitutionalComponent,
  OperationalState,
  SimulationSnapshot,
} from './types';

function failureTypesToAffectedDependencyTypes(failureType: FailureType): DependencyType[] {
  switch (failureType) {
    case 'power_outage':
      return ['power'];
    case 'network_collapse':
      return ['network'];
    case 'hvac_thermal':
    case 'water_disruption':
      return ['water_hvac'];
    case 'transport_gridlock':
      return ['access_logistics'];
    case 'structural_lockdown':
      return ['power', 'network', 'water_hvac', 'access_logistics', 'academic_workflow'];
  }
}

export interface SimulationOutput {
  components: InstitutionalComponent[];
  dependencies: DependencyEdge[];
  snapshot: SimulationSnapshot;
}

/**
 * Pure, deterministic constraint-based cascading failure & recovery evaluator.
 * Computes propagation waves from active faults across modeled DependencyEdge graph
 * and evaluates each component's ConstraintRules up to `waveLimit`.
 */
export function evaluateDigitalTwin(
  baseComponents: InstitutionalComponent[],
  baseDependencies: DependencyEdge[],
  activeFaults: ActiveFault[],
  appliedRecoveriesByComp: Record<string, string[]>,
  waveLimit: number,
  mode: 'normal' | 'failure_cascade' | 'recovery',
  isRunning: boolean,
  isPaused: boolean,
  lastEventMessage?: string
): SimulationOutput {
  // Clone structures cleanly
  const components: InstitutionalComponent[] = baseComponents.map((comp) => ({
    ...comp,
    appliedRecoveryIds: appliedRecoveriesByComp[comp.id] ?? [],
    floors: comp.floors.map((f) => ({
      ...f,
      state: 'normal' as OperationalState,
      rooms: f.rooms.map((r) => ({ ...r, state: 'normal' as OperationalState })),
    })),
    constraints: comp.constraints.map((c) => ({ ...c, satisfied: true, violationReason: undefined })),
    state: 'normal' as OperationalState,
    impactLevel: 'none' as FailureImpactLevel,
    waveDepth: -1,
    activeFailureType: null,
  }));

  const compMap = new Map<string, InstitutionalComponent>();
  components.forEach((c) => compMap.set(c.id, c));

  const dependencies: DependencyEdge[] = baseDependencies.map((d) => ({
    ...d,
    activeState: 'nominal',
  }));

  if (activeFaults.length === 0) {
    return {
      components,
      dependencies,
      snapshot: {
        isRunning: false,
        isPaused: false,
        currentWave: 0,
        maxWave: 0,
        mode: 'normal',
        activeFaults: [],
        cascadePaths: [],
        affectedComponentIds: [],
        recoveredComponentIds: [],
        unresolvedViolationsCount: 0,
        lastEventMessage: lastEventMessage ?? 'All institutional systems operating within nominal constraints.',
      },
    };
  }

  const faultByComp = new Map<string, ActiveFault>();
  activeFaults.forEach((f) => faultByComp.set(f.componentId, f));

  // Helper: check if component has a recovery that mitigates a specific failureType or dependencyType
  const getAppliedRecoveries = (comp: InstitutionalComponent) =>
    comp.recoveryOptions.filter((r) => comp.appliedRecoveryIds.includes(r.id));

  const isRootFaultMitigated = (comp: InstitutionalComponent, failureType: FailureType): 'none' | 'bypass' | 'full' => {
    const applied = getAppliedRecoveries(comp);
    let best: 'none' | 'bypass' | 'full' = 'none';
    for (const r of applied) {
      if (r.mitigatesFailureTypes.includes(failureType)) {
        if (r.restorationMode === 'full_restore') return 'full';
        best = 'bypass';
      }
    }
    return best;
  };

  const isDependencyBypassedOnTarget = (comp: InstitutionalComponent, depType: DependencyType): boolean => {
    const applied = getAppliedRecoveries(comp);
    return applied.some((r) => r.mitigatesDependencyTypes.includes(depType));
  };

  // Wave 0: Evaluate root faults
  const waveAssigned = new Map<string, number>();
  for (const fault of activeFaults) {
    const comp = compMap.get(fault.componentId);
    if (!comp) continue;
    comp.activeFailureType = fault.failureType;
    comp.waveDepth = 0;
    waveAssigned.set(comp.id, 0);

    const mitigation = isRootFaultMitigated(comp, fault.failureType);
    if (mitigation === 'full') {
      comp.state = 'recovered';
      comp.impactLevel = 'primary';
    } else if (mitigation === 'bypass') {
      comp.state = 'recovering';
      comp.impactLevel = 'primary';
    } else {
      comp.state = 'failed';
      comp.impactLevel = 'primary';
    }
  }

  // Track cascade paths and compute full propagation up to waveLimit
  const cascadePaths: CascadePathStep[] = [];
  let maxDiscoveredWave = 0;

  // Compute wave-by-wave BFS propagation
  let currentWave = 0;
  const maxPossibleWaves = components.length + 2;

  while (currentWave < maxPossibleWaves) {
    let anyChangedInNextWave = false;
    const nextWave = currentWave + 1;

    // Evaluate every component that is not already a root fault based on upstream states
    for (const comp of components) {
      if (faultByComp.has(comp.id)) continue;

      const incomingEdges = dependencies.filter((e) => e.targetId === comp.id);
      if (incomingEdges.length === 0) continue;

      // Determine whether each incoming edge is compromised by an upstream node discovered at <= currentWave
      const edgeHealthMap = new Map<string, { healthy: boolean; upstreamWave: number; sourceComp: InstitutionalComponent; edge: DependencyEdge }>();

      for (const edge of incomingEdges) {
        const src = compMap.get(edge.sourceId);
        if (!src) continue;

        const srcWave = waveAssigned.get(src.id);
        let edgeHealthy = true;

        if (srcWave !== undefined && srcWave <= currentWave) {
          // Check if src failure affects this edge's dependencyType
          const srcFault = faultByComp.get(src.id);
          const srcActiveFailureBlocksEdge =
            srcFault !== undefined &&
            failureTypesToAffectedDependencyTypes(srcFault.failureType).includes(edge.dependencyType);

          if (src.state === 'failed') {
            if (srcFault) {
              edgeHealthy = !srcActiveFailureBlocksEdge;
            } else {
              edgeHealthy = false;
            }
          } else if (src.state === 'degraded') {
            // Degraded upstream node compromises hard or matching dependencies
            if (srcFault && srcActiveFailureBlocksEdge) {
              edgeHealthy = false;
            } else if (!srcFault && edge.criticality === 'hard') {
              edgeHealthy = false;
            }
          } else if (src.state === 'recovering') {
            // Partial bypass: soft dependencies still strained unless target also mitigates
            if (edge.criticality === 'hard' && srcFault && srcActiveFailureBlocksEdge) {
              // Backup/bypass on source keeps hard power/network partially alive if recovery is bypass_redundancy
              edgeHealthy = true;
            }
          }
        }

        // Check if target component itself has an active local bypass for this dependencyType
        if (!edgeHealthy && isDependencyBypassedOnTarget(comp, edge.dependencyType)) {
          edgeHealthy = true;
        }

        edgeHealthMap.set(edge.id, {
          healthy: edgeHealthy,
          upstreamWave: srcWave ?? -1,
          sourceComp: src,
          edge,
        });
      }

      // Evaluate constraints for this component
      let hasFailedConstraint = false;
      let hasDegradedConstraint = false;
      let earliestCauseWave = Infinity;
      const violatedSteps: CascadePathStep[] = [];

      const evaluatedConstraints: ConstraintRule[] = comp.constraints.map((rule) => {
        const relevant = Array.from(edgeHealthMap.values()).filter(
          (item) => item.edge.dependencyType === rule.requiredDependencyType
        );
        if (relevant.length === 0) {
          return { ...rule, satisfied: true, violationReason: undefined };
        }
        const healthyCount = relevant.filter((r) => r.healthy).length;
        const ratio = healthyCount / relevant.length;
        const satisfied = ratio >= rule.minimumHealthyRatio;

        if (!satisfied) {
          const broken = relevant.filter((r) => !r.healthy);
          for (const b of broken) {
            if (b.upstreamWave >= 0 && b.upstreamWave < earliestCauseWave) {
              earliestCauseWave = b.upstreamWave;
            }
            violatedSteps.push({
              fromId: b.sourceComp.id,
              fromName: b.sourceComp.name,
              toId: comp.id,
              toName: comp.name,
              dependencyType: b.edge.dependencyType,
              edgeId: b.edge.id,
              wave: (b.upstreamWave >= 0 ? b.upstreamWave : currentWave) + 1,
              resultingState: rule.failureImpact === 'fail' ? 'failed' : 'degraded',
              violatedConstraint: rule.label,
            });
          }
          if (rule.failureImpact === 'fail') hasFailedConstraint = true;
          else hasDegradedConstraint = true;

          return {
            ...rule,
            satisfied: false,
            violationReason: `Upstream ${broken.map((b) => b.sourceComp.code).join(', ')} disrupted`,
          };
        }

        return { ...rule, satisfied: true, violationReason: undefined };
      });

      const targetWave = earliestCauseWave < Infinity ? earliestCauseWave + 1 : nextWave;
      if (violatedSteps.length > 0) {
        maxDiscoveredWave = Math.max(maxDiscoveredWave, targetWave);
      }

      // Only apply state changes up to waveLimit so animated wave progression works!
      if (violatedSteps.length > 0 && targetWave <= waveLimit) {
        const prevState = comp.state;
        const newState: OperationalState = hasFailedConstraint ? 'failed' : hasDegradedConstraint ? 'degraded' : 'normal';
        comp.constraints = evaluatedConstraints;
        comp.state = newState;
        comp.waveDepth = targetWave;
        comp.impactLevel = targetWave === 1 ? 'secondary' : 'tertiary';

        if (!waveAssigned.has(comp.id)) {
          waveAssigned.set(comp.id, targetWave);
          anyChangedInNextWave = true;
        } else if (prevState !== newState) {
          anyChangedInNextWave = true;
        }

        for (const step of violatedSteps) {
          if (!cascadePaths.some((p) => p.edgeId === step.edgeId && p.toId === step.toId)) {
            cascadePaths.push(step);
          }
        }
      } else if (violatedSteps.length === 0 && comp.appliedRecoveryIds.length > 0) {
        // Component had recovery applied and all constraints are now satisfied
        comp.constraints = evaluatedConstraints;
        comp.state = 'recovered';
        comp.impactLevel = 'secondary';
        comp.waveDepth = 1;
      }
    }

    if (!anyChangedInNextWave && currentWave >= waveLimit) {
      break;
    }
    currentWave++;
    if (currentWave > maxDiscoveredWave + 1 && currentWave > waveLimit) {
      break;
    }
  }

  // Update floor & room states based on parent component state and constraint criticality
  for (const comp of components) {
    comp.floors = comp.floors.map((floor) => {
      let floorState: OperationalState = comp.state;
      if (comp.state === 'degraded') {
        // High-criticality floors stay degraded, standard floors stay degraded if high load
        floorState = 'degraded';
      }
      const rooms = floor.rooms.map((room) => {
        let roomState: OperationalState = floorState;
        if (comp.state === 'degraded' && room.criticality === 'standard') {
          roomState = 'degraded';
        }
        if (comp.state === 'recovering' && room.criticality === 'high') {
          roomState = 'recovered';
        }
        return { ...room, state: roomState };
      });
      return { ...floor, state: floorState, rooms };
    });
  }

  // Update dependency edge simulation states for 3D animated pulses
  for (const edge of dependencies) {
    const src = compMap.get(edge.sourceId);
    const tgt = compMap.get(edge.targetId);
    if (!src || !tgt) continue;

    const srcFault = faultByComp.get(src.id);
    const matchesFaultType = srcFault
      ? failureTypesToAffectedDependencyTypes(srcFault.failureType).includes(edge.dependencyType)
      : true;

    const targetBypassed = isDependencyBypassedOnTarget(tgt, edge.dependencyType);

    if ((src.state === 'failed' || src.state === 'degraded') && matchesFaultType) {
      if (targetBypassed || tgt.state === 'recovered') {
        edge.activeState = 'restored';
      } else if (tgt.waveDepth === waveLimit && tgt.waveDepth > 0) {
        edge.activeState = 'propagating_failure';
      } else if (tgt.state === 'failed' || tgt.state === 'degraded') {
        edge.activeState = 'severed';
      } else {
        edge.activeState = 'propagating_failure';
      }
    } else if (src.state === 'recovering') {
      edge.activeState = 'recovering';
    } else if (src.state === 'recovered' || tgt.state === 'recovered') {
      edge.activeState = 'restored';
    } else {
      edge.activeState = 'nominal';
    }
  }

  const affectedComponentIds = components
    .filter((c) => c.state === 'failed' || c.state === 'degraded' || c.state === 'recovering')
    .map((c) => c.id);

  const recoveredComponentIds = components
    .filter((c) => c.state === 'recovered')
    .map((c) => c.id);

  const unresolvedViolationsCount = components.reduce(
    (sum, c) => sum + c.constraints.filter((r) => !r.satisfied).length + (c.state === 'failed' && c.activeFailureType ? 1 : 0),
    0
  );

  return {
    components,
    dependencies,
    snapshot: {
      isRunning,
      isPaused,
      currentWave: Math.min(waveLimit, maxDiscoveredWave),
      maxWave: maxDiscoveredWave,
      mode,
      activeFaults,
      cascadePaths,
      affectedComponentIds,
      recoveredComponentIds,
      unresolvedViolationsCount,
      lastEventMessage:
        lastEventMessage ??
        (affectedComponentIds.length > 0
          ? `${affectedComponentIds.length} institutional system${affectedComponentIds.length === 1 ? '' : 's'} impacted across wave ${Math.min(waveLimit, maxDiscoveredWave)}.`
          : recoveredComponentIds.length > 0
          ? `Recovery active: ${recoveredComponentIds.length} system${recoveredComponentIds.length === 1 ? '' : 's'} restored.`
          : 'All institutional systems nominal.'),
    },
  };
}
