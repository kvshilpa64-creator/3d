import * as THREE from 'three';
import {
  DependencyEdge,
  DependencyType,
  EdgeSimulationState,
  InstitutionalComponent,
} from '../engine/types';
import { getUnitWorldCenterY } from './SingleBuildingRenderer';

interface EdgeRenderItem {
  edge: DependencyEdge;
  curve: THREE.CatmullRomCurve3;
  tubeMesh: THREE.Mesh;
  tubeMat: THREE.MeshBasicMaterial;
}

const PULSES_PER_EDGE = 2;
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

function getEdgeColorHex(depType: DependencyType, state: EdgeSimulationState): number {
  if (state === 'propagating_failure') return 0xef4444;
  if (state === 'severed') return 0xf97316;
  if (state === 'recovering') return 0x2dd4bf;
  if (state === 'restored') return 0x10b981;

  switch (depType) {
    case 'power':
      return 0xe5c158;
    case 'network':
      return 0x38bdf8;
    case 'water_hvac':
      return 0x67e8f9;
    case 'access_logistics':
      return 0xfbbf24;
    case 'academic_workflow':
      return 0xcbd5e1;
  }
}

export class DependencyNetwork3D {
  public readonly group = new THREE.Group();
  private edges: EdgeRenderItem[] = [];
  private pulseMesh: THREE.InstancedMesh | null = null;
  private pulseGeo: THREE.SphereGeometry;
  private pulseMat: THREE.MeshBasicMaterial;
  private topologySignature = '';

  constructor() {
    this.group.name = 'InternalDependencyNetwork3D';
    this.pulseGeo = new THREE.SphereGeometry(0.14, 10, 10);
    this.pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    });
  }

  public sync(
    components: InstitutionalComponent[],
    dependencies: DependencyEdge[],
    visible: boolean,
    highlightedComponentId: string | null,
    explodedActual: number
  ): void {
    this.group.visible = visible;

    const compMap = new Map<string, InstitutionalComponent>();
    components.forEach((c) => compMap.set(c.id, c));

    const explodedKey = Math.round(explodedActual * 100);
    const nextSig =
      `${explodedKey}|` +
      dependencies
        .map((d) => {
          const s = compMap.get(d.sourceId);
          const t = compMap.get(d.targetId);
          return `${d.id}:${s?.position[0]},${s?.floors[0]?.level}->${t?.position[0]},${t?.floors[0]?.level}`;
        })
        .join('|');

    if (nextSig !== this.topologySignature) {
      this.rebuildGeometry(compMap, dependencies, explodedActual);
      this.topologySignature = nextSig;
    }

    for (const item of this.edges) {
      const updated = dependencies.find((d) => d.id === item.edge.id);
      if (updated) item.edge = updated;

      const colorHex = getEdgeColorHex(item.edge.dependencyType, item.edge.activeState);
      item.tubeMat.color.setHex(colorHex);

      const isConnected =
        highlightedComponentId !== null &&
        (item.edge.sourceId === highlightedComponentId ||
          item.edge.targetId === highlightedComponentId);

      if (item.edge.activeState === 'propagating_failure') {
        item.tubeMat.opacity = 0.9;
      } else if (item.edge.activeState === 'severed') {
        item.tubeMat.opacity = 0.45;
      } else if (isConnected) {
        item.tubeMat.opacity = 0.85;
      } else if (highlightedComponentId !== null) {
        item.tubeMat.opacity = 0.1;
      } else {
        item.tubeMat.opacity = 0.28;
      }
    }
  }

  private rebuildGeometry(
    compMap: Map<string, InstitutionalComponent>,
    dependencies: DependencyEdge[],
    explodedActual: number
  ): void {
    for (const item of this.edges) {
      this.group.remove(item.tubeMesh);
      item.tubeMesh.geometry.dispose();
      item.tubeMat.dispose();
    }
    this.edges = [];

    if (this.pulseMesh) {
      this.group.remove(this.pulseMesh);
      this.pulseMesh.dispose();
      this.pulseMesh = null;
    }

    const validDeps = dependencies.filter(
      (d) => compMap.has(d.sourceId) && compMap.has(d.targetId)
    );

    validDeps.forEach((edge, idx) => {
      const src = compMap.get(edge.sourceId)!;
      const tgt = compMap.get(edge.targetId)!;

      const srcY = getUnitWorldCenterY(src.floors[0]?.level ?? 1, explodedActual);
      const tgtY = getUnitWorldCenterY(tgt.floors[0]?.level ?? 1, explodedActual);

      const zOffset = ((idx % 5) - 2) * 0.7;
      const start = new THREE.Vector3(src.position[0], srcY, src.position[1] + zOffset);
      const end = new THREE.Vector3(tgt.position[0], tgtY, tgt.position[1] + zOffset * 0.5);

      // Clean architectural conduit routing inside the building
      const mid = new THREE.Vector3()
        .addVectors(start, end)
        .multiplyScalar(0.5);
      mid.z += (idx % 2 === 0 ? 1 : -1) * 1.1;

      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.032, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: getEdgeColorHex(edge.dependencyType, edge.activeState),
        transparent: true,
        opacity: 0.28,
      });

      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      this.group.add(tubeMesh);
      this.edges.push({ edge, curve, tubeMesh, tubeMat });
    });

    const totalPulses = this.edges.length * PULSES_PER_EDGE;
    if (totalPulses > 0) {
      this.pulseMesh = new THREE.InstancedMesh(this.pulseGeo, this.pulseMat, totalPulses);
      this.pulseMesh.frustumCulled = false;
      this.pulseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.pulseMesh);
    }
  }

  public animate(elapsed: number, isPaused: boolean): void {
    if (!this.group.visible || !this.pulseMesh || this.edges.length === 0) return;

    const animTime = isPaused ? 0 : elapsed;

    this.edges.forEach((item, eIdx) => {
      const state = item.edge.activeState;
      const colorHex = getEdgeColorHex(item.edge.dependencyType, state);
      _color.setHex(colorHex);

      let speed = 0.26;
      let pulseScale = 0.88;

      if (state === 'propagating_failure') {
        speed = 0.65;
        pulseScale = 1.45;
      } else if (state === 'severed') {
        speed = 0.05;
        pulseScale = 0.6;
      } else if (state === 'recovering' || state === 'restored') {
        speed = 0.45;
        pulseScale = 1.18;
      }

      for (let p = 0; p < PULSES_PER_EDGE; p++) {
        const instanceIdx = eIdx * PULSES_PER_EDGE + p;
        const t = ((animTime * speed + p / PULSES_PER_EDGE + eIdx * 0.13) % 1 + 1) % 1;
        item.curve.getPointAt(t, _pos);

        if (state === 'severed') {
          const blink = Math.sin(elapsed * 8 + eIdx) > 0 ? pulseScale : 0.01;
          _scale.setScalar(blink);
        } else {
          _scale.setScalar(pulseScale);
        }

        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        this.pulseMesh!.setMatrixAt(instanceIdx, _mat4);
        this.pulseMesh!.setColorAt(instanceIdx, _color);
      }
    });

    this.pulseMesh.instanceMatrix.needsUpdate = true;
    if (this.pulseMesh.instanceColor) {
      this.pulseMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const item of this.edges) {
      item.tubeMesh.geometry.dispose();
      item.tubeMat.dispose();
    }
    this.edges = [];
    if (this.pulseMesh) {
      this.pulseMesh.dispose();
      this.pulseMesh = null;
    }
    this.pulseGeo.dispose();
    this.pulseMat.dispose();
  }
}
