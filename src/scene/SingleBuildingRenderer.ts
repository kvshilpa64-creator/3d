import * as THREE from 'three';
import {
  InstitutionalComponent,
  OperationalState,
  SelectionTarget,
} from '../engine/types';
import { getStateVisualColors, ProceduralTextures } from './materials';

export const BUILDING_WIDTH = 24;
export const BUILDING_DEPTH = 14;
export const BASE_ELEVATION = 0.25;
export const FLOOR_HEIGHT = 3.0;
export const FLOOR_EXPLODE_GAP = 3.1;

interface SubRoomRef {
  roomId: string;
  wireMat: THREE.LineBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
}

interface UnitModuleRef {
  componentId: string;
  floorLevel: number;
  group: THREE.Group;
  fillMat: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
  orbMesh: THREE.Mesh;
  orbMat: THREE.MeshBasicMaterial;
  subRooms: SubRoomRef[];
  localPos: [number, number];
}

interface FloorDeckRef {
  level: number;
  group: THREE.Group;
  baseY: number;
  slabMat: THREE.MeshStandardMaterial;
  slabWireMat: THREE.LineBasicMaterial;
  colWireMat: THREE.LineBasicMaterial;
  nodeMat: THREE.MeshBasicMaterial;
}

export function getUnitWorldCenterY(floorLevel: number, explodedActual: number): number {
  const idx = Math.max(0, floorLevel - 1);
  return BASE_ELEVATION + idx * (FLOOR_HEIGHT + FLOOR_EXPLODE_GAP * explodedActual) + 1.25;
}

function easeOutCubic(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export class SingleBuildingRenderer {
  public readonly rootGroup = new THREE.Group();
  public clickableMeshes: THREE.Object3D[] = [];

  private foundationGroup = new THREE.Group();
  private foundationMat!: THREE.MeshStandardMaterial;
  private foundationWireMat!: THREE.LineBasicMaterial;
  private shadowMat!: THREE.MeshBasicMaterial;

  private floorDecks = new Map<number, FloorDeckRef>();
  private unitModules = new Map<string, UnitModuleRef>();
  private roofGroup = new THREE.Group();
  private roofWireMat!: THREE.LineBasicMaterial;
  private coreOrbMesh!: THREE.Mesh;
  private coreOrbMat!: THREE.MeshBasicMaterial;
  private coreAuraMesh!: THREE.Mesh;
  private coreAuraMat!: THREE.MeshBasicMaterial;

  private disposables: Array<{ dispose: () => void }> = [];
  private dynamicDisposables: Array<{ dispose: () => void }> = [];
  private structureSignature = '';
  private currentExplodedActual = 0;
  private maxLevel = 4;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;

  private overallHasPrimaryFail = false;
  private overallHasCascade = false;
  private overallHasRecovery = false;

  constructor(textures: ProceduralTextures, isSoftwareGl: boolean) {
    this.textures = textures;
    this.isSoftwareGl = isSoftwareGl;
    this.rootGroup.name = 'SingleApartmentBuilding';
    this.buildStaticBase();
  }

  private buildStaticBase(): void {
    // 1. Foundation Group (Radial Shadow + Smoked Plinth + Glowing Perimeter Frame)
    const shadowGeo = new THREE.PlaneGeometry(BUILDING_WIDTH * 1.35, BUILDING_DEPTH * 1.45);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, this.shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.02;
    this.foundationGroup.add(shadowMesh);

    const plinthGeo = new THREE.BoxGeometry(BUILDING_WIDTH + 0.8, 0.24, BUILDING_DEPTH + 0.8);
    this.foundationMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e15,
      roughness: 0.65,
      metalness: 0.35,
      transparent: true,
      opacity: 0.85,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, this.foundationMat);
    plinthMesh.position.y = 0.12;
    this.foundationGroup.add(plinthMesh);

    const plinthEdges = new THREE.EdgesGeometry(plinthGeo);
    this.foundationWireMat = new THREE.LineBasicMaterial({
      color: 0xe5c158,
      transparent: true,
      opacity: 0.85,
    });
    const plinthWire = new THREE.LineSegments(plinthEdges, this.foundationWireMat);
    plinthWire.position.y = 0.12;
    this.foundationGroup.add(plinthWire);

    this.rootGroup.add(this.foundationGroup);
    this.disposables.push(
      shadowGeo,
      this.shadowMat,
      plinthGeo,
      this.foundationMat,
      plinthEdges,
      this.foundationWireMat
    );

    // 2. Central luminous core sphere inside the atrium
    const coreGeo = new THREE.SphereGeometry(
      1.15,
      this.isSoftwareGl ? 14 : 26,
      this.isSoftwareGl ? 14 : 26
    );
    this.coreOrbMat = new THREE.MeshBasicMaterial({
      color: 0xe5c158,
      transparent: true,
      opacity: 0.88,
    });
    this.coreOrbMesh = new THREE.Mesh(coreGeo, this.coreOrbMat);
    this.coreOrbMesh.position.set(0, 6.2, 0);
    this.rootGroup.add(this.coreOrbMesh);

    const auraGeo = new THREE.SphereGeometry(
      1.95,
      this.isSoftwareGl ? 12 : 22,
      this.isSoftwareGl ? 12 : 22
    );
    this.coreAuraMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.coreAuraMesh = new THREE.Mesh(auraGeo, this.coreAuraMat);
    this.coreAuraMesh.position.copy(this.coreOrbMesh.position);
    this.rootGroup.add(this.coreAuraMesh);
    this.disposables.push(coreGeo, this.coreOrbMat, auraGeo, this.coreAuraMat);
  }

  private clearDynamicStructure(): void {
    this.floorDecks.forEach((f) => this.rootGroup.remove(f.group));
    this.floorDecks.clear();
    this.unitModules.clear();
    this.rootGroup.remove(this.roofGroup);
    this.roofGroup = new THREE.Group();
    this.clickableMeshes = [];
  }

  private disposeDynamic(): void {
    this.clearDynamicStructure();
    this.dynamicDisposables.forEach((d) => d.dispose());
    this.dynamicDisposables = [];
  }

  private rebuildStructure(components: InstitutionalComponent[]): void {
    this.disposeDynamic();

    this.maxLevel = Math.max(
      4,
      ...components.map((c) => c.floors[0]?.level ?? 1)
    );

    const nodeOrbGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this.dynamicDisposables.push(nodeOrbGeo);

    for (let lvl = 1; lvl <= this.maxLevel; lvl++) {
      const floorGroup = new THREE.Group();
      const baseY = BASE_ELEVATION + (lvl - 1) * FLOOR_HEIGHT;
      floorGroup.position.y = baseY;

      const slabGeo = new THREE.BoxGeometry(BUILDING_WIDTH, 0.14, BUILDING_DEPTH);
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0x0b0d14,
        roughness: 0.5,
        metalness: 0.35,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const slabMesh = new THREE.Mesh(slabGeo, slabMat);
      slabMesh.position.y = 0.07;
      floorGroup.add(slabMesh);

      const slabEdgesGeo = new THREE.EdgesGeometry(slabGeo);
      const slabWireMat = new THREE.LineBasicMaterial({
        color: 0xe5c158,
        transparent: true,
        opacity: 0.72,
      });
      const slabWire = new THREE.LineSegments(slabEdgesGeo, slabWireMat);
      slabWire.position.y = 0.07;
      floorGroup.add(slabWire);

      const colWireMat = new THREE.LineBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.38,
      });
      const nodeMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.9,
      });

      const colHeight = FLOOR_HEIGHT - 0.14;
      const colPts: THREE.Vector3[] = [];
      const xSteps = [
        -BUILDING_WIDTH / 2 + 0.15,
        -BUILDING_WIDTH / 6,
        BUILDING_WIDTH / 6,
        BUILDING_WIDTH / 2 - 0.15,
      ];
      const zSteps = [-BUILDING_DEPTH / 2 + 0.15, BUILDING_DEPTH / 2 - 0.15];

      for (const cx of xSteps) {
        for (const cz of zSteps) {
          colPts.push(
            new THREE.Vector3(cx, 0.14, cz),
            new THREE.Vector3(cx, 0.14 + colHeight, cz)
          );
          const orb = new THREE.Mesh(nodeOrbGeo, nodeMat);
          orb.position.set(cx, 0.14 + colHeight * 0.5, cz);
          floorGroup.add(orb);
        }
      }
      const colGeo = new THREE.BufferGeometry().setFromPoints(colPts);
      const colLines = new THREE.LineSegments(colGeo, colWireMat);
      floorGroup.add(colLines);

      this.dynamicDisposables.push(
        slabGeo,
        slabMat,
        slabEdgesGeo,
        slabWireMat,
        colGeo,
        colWireMat,
        nodeMat
      );

      this.rootGroup.add(floorGroup);
      this.floorDecks.set(lvl, {
        level: lvl,
        group: floorGroup,
        baseY,
        slabMat,
        slabWireMat,
        colWireMat,
        nodeMat,
      });
    }

    for (const comp of components) {
      const lvl = comp.floors[0]?.level ?? 1;
      const deck = this.floorDecks.get(lvl);
      if (!deck) continue;

      const unitGroup = new THREE.Group();
      unitGroup.position.set(comp.position[0], 0.16, comp.position[1]);

      const [uw, ud] = comp.footprint;
      const uh = FLOOR_HEIGHT - 0.55;

      const boxGeo = new THREE.BoxGeometry(uw, uh, ud);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0x0f141e,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const boxMesh = new THREE.Mesh(boxGeo, fillMat);
      boxMesh.position.y = uh / 2;
      boxMesh.userData = {
        componentId: comp.id,
        floorId: comp.floors[0]?.id ?? null,
        roomId: null,
      };
      unitGroup.add(boxMesh);
      this.clickableMeshes.push(boxMesh);

      const boxEdgesGeo = new THREE.EdgesGeometry(boxGeo);
      const wireMat = new THREE.LineBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.62,
      });
      const boxWire = new THREE.LineSegments(boxEdgesGeo, wireMat);
      boxWire.position.y = uh / 2;
      unitGroup.add(boxWire);

      const subRooms: SubRoomRef[] = [];
      const rooms = comp.floors[0]?.rooms ?? [];
      const rCount = Math.max(1, rooms.length);
      const subD = (ud - 1.2) / rCount - 0.35;
      const subW = uw - 1.0;
      const subH = uh * 0.72;

      rooms.forEach((rm, rIdx) => {
        const rz = -(ud - 1.2) / 2 + (rIdx + 0.5) * ((ud - 1.2) / rCount);
        const rGeo = new THREE.BoxGeometry(Math.max(1.2, subW), subH, Math.max(1.2, subD));
        const rFill = new THREE.MeshBasicMaterial({
          color: 0x111827,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        });
        const rMesh = new THREE.Mesh(rGeo, rFill);
        rMesh.position.set(0, 0.16 + subH / 2, rz);
        rMesh.userData = {
          componentId: comp.id,
          floorId: comp.floors[0]?.id ?? null,
          roomId: rm.id,
        };
        unitGroup.add(rMesh);
        this.clickableMeshes.push(rMesh);

        const rEdgeGeo = new THREE.EdgesGeometry(rGeo);
        const rWireMat = new THREE.LineBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.45,
        });
        const rWire = new THREE.LineSegments(rEdgeGeo, rWireMat);
        rWire.position.copy(rMesh.position);
        unitGroup.add(rWire);

        this.dynamicDisposables.push(rGeo, rFill, rEdgeGeo, rWireMat);
        subRooms.push({ roomId: rm.id, wireMat: rWireMat, fillMat: rFill });
      });

      const orbGeo = new THREE.SphereGeometry(0.28, 14, 14);
      const orbMat = new THREE.MeshBasicMaterial({
        color: 0xe5c158,
        transparent: true,
        opacity: 0.92,
      });
      const orbMesh = new THREE.Mesh(orbGeo, orbMat);
      orbMesh.position.set(0, uh * 0.52, 0);
      unitGroup.add(orbMesh);

      this.dynamicDisposables.push(boxGeo, fillMat, boxEdgesGeo, wireMat, orbGeo, orbMat);

      deck.group.add(unitGroup);
      this.unitModules.set(comp.id, {
        componentId: comp.id,
        floorLevel: lvl,
        group: unitGroup,
        fillMat,
        wireMat,
        orbMesh,
        orbMat,
        subRooms,
        localPos: [comp.position[0], comp.position[1]],
      });
    }

    // Build Roof Deck + Twin Golden Wireframe Penthouse Enclosures
    const roofY = BASE_ELEVATION + this.maxLevel * FLOOR_HEIGHT;
    this.roofGroup.position.y = roofY;

    const roofSlabGeo = new THREE.BoxGeometry(BUILDING_WIDTH + 0.3, 0.16, BUILDING_DEPTH + 0.3);
    const roofSlabMat = new THREE.MeshStandardMaterial({
      color: 0x0a0c12,
      roughness: 0.5,
      metalness: 0.4,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const roofSlab = new THREE.Mesh(roofSlabGeo, roofSlabMat);
    roofSlab.position.y = 0.08;
    this.roofGroup.add(roofSlab);

    this.roofWireMat = new THREE.LineBasicMaterial({
      color: 0xe5c158,
      transparent: true,
      opacity: 0.85,
    });
    const roofEdges = new THREE.EdgesGeometry(roofSlabGeo);
    const roofWire = new THREE.LineSegments(roofEdges, this.roofWireMat);
    roofWire.position.y = 0.08;
    this.roofGroup.add(roofWire);
    this.dynamicDisposables.push(roofSlabGeo, roofSlabMat, roofEdges, this.roofWireMat);

    const addPenthouse = (pw: number, ph: number, pd: number, px: number, pz: number) => {
      const pGeo = new THREE.BoxGeometry(pw, ph, pd);
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x080a0f,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.position.set(px, 0.16 + ph / 2, pz);
      this.roofGroup.add(pMesh);

      const pEdge = new THREE.EdgesGeometry(pGeo);
      const pWire = new THREE.LineSegments(pEdge, this.roofWireMat);
      pWire.position.copy(pMesh.position);
      this.roofGroup.add(pWire);
      this.dynamicDisposables.push(pGeo, pMat, pEdge);
    };

    addPenthouse(7.4, 2.0, 6.2, -5.2, -0.5);
    addPenthouse(6.8, 1.75, 5.8, 5.2, 0.5);

    this.rootGroup.add(this.roofGroup);
  }

  public sync(
    components: InstitutionalComponent[],
    selection: SelectionTarget | null,
    hoveredComponentId: string | null,
    explodedFactor: number
  ): void {
    const sig = components
      .map((c) => `${c.id}:${c.floors[0]?.level ?? 1}:${c.position[0]},${c.position[1]}:${c.floors[0]?.rooms.length ?? 0}`)
      .join('|');

    if (sig !== this.structureSignature) {
      this.rebuildStructure(components);
      this.structureSignature = sig;
    }

    let anyPrimaryFail = false;
    let anyCascadeFail = false;
    let anyRecovering = false;

    const floorWorstState = new Map<number, { state: OperationalState; primary: boolean }>();

    for (const comp of components) {
      const lvl = comp.floors[0]?.level ?? 1;
      if (comp.state === 'failed' && comp.impactLevel === 'primary') anyPrimaryFail = true;
      else if (comp.state === 'failed' || comp.state === 'degraded') anyCascadeFail = true;
      else if (comp.state === 'recovering' || comp.state === 'recovered') anyRecovering = true;

      const prevFloor = floorWorstState.get(lvl);
      const rank = (s: OperationalState, primary: boolean) =>
        s === 'failed' && primary ? 5 : s === 'failed' ? 4 : s === 'degraded' ? 3 : s === 'recovering' ? 2 : s === 'recovered' ? 1 : 0;

      if (!prevFloor || rank(comp.state, comp.impactLevel === 'primary') > rank(prevFloor.state, prevFloor.primary)) {
        floorWorstState.set(lvl, { state: comp.state, primary: comp.impactLevel === 'primary' });
      }

      const mod = this.unitModules.get(comp.id);
      if (!mod) continue;

      const isSelected = selection?.componentId === comp.id;
      const isHovered = hoveredComponentId === comp.id;
      const palette = getStateVisualColors(comp.state, comp.impactLevel);

      mod.wireMat.color.setHex(
        isSelected ? 0xffffff : comp.state === 'normal' ? (isHovered ? 0xfef08a : 0xe5c158) : palette.accentHex
      );
      mod.wireMat.opacity = isSelected ? 1.0 : comp.state === 'normal' ? (isHovered ? 0.9 : 0.62) : 0.95;

      mod.fillMat.color.setHex(isSelected ? 0x1e293b : palette.glassTintHex);
      mod.fillMat.opacity = isSelected ? 0.36 : comp.state === 'normal' ? (isHovered ? 0.25 : 0.14) : 0.32;

      mod.orbMat.color.setHex(isSelected ? 0xffffff : palette.accentHex);

      mod.subRooms.forEach((sr) => {
        const isRoomSel = isSelected && selection?.roomId === sr.roomId;
        sr.wireMat.color.setHex(
          isRoomSel ? 0xffffff : comp.state === 'normal' ? 0x94a3b8 : palette.secondaryWireHex
        );
        sr.wireMat.opacity = isRoomSel ? 1.0 : 0.45;
        sr.fillMat.opacity = isRoomSel ? 0.42 : 0.12;
      });
    }

    this.overallHasPrimaryFail = anyPrimaryFail;
    this.overallHasCascade = anyCascadeFail;
    this.overallHasRecovery = anyRecovering;

    this.floorDecks.forEach((deck, lvl) => {
      const worst = floorWorstState.get(lvl);
      const isFloorSelected = components.some(
        (c) => c.id === selection?.componentId && (c.floors[0]?.level ?? 1) === lvl
      );

      if (worst && worst.state !== 'normal') {
        const fp = getStateVisualColors(worst.state, worst.primary ? 'primary' : 'secondary');
        deck.slabWireMat.color.setHex(isFloorSelected ? 0xffffff : fp.accentHex);
        deck.slabWireMat.opacity = 0.88;
        deck.nodeMat.color.setHex(fp.accentHex);
      } else {
        deck.slabWireMat.color.setHex(isFloorSelected ? 0xfef08a : 0xe5c158);
        deck.slabWireMat.opacity = isFloorSelected ? 0.95 : 0.68;
        deck.nodeMat.color.setHex(0xfacc15);
      }
      deck.colWireMat.opacity = explodedFactor > 0.2 ? 0.5 : 0.35;
    });

    if (anyPrimaryFail) {
      this.coreOrbMat.color.setHex(0xef4444);
      this.coreAuraMat.color.setHex(0xef4444);
      this.roofWireMat.color.setHex(0xf97316);
    } else if (anyCascadeFail) {
      this.coreOrbMat.color.setHex(0xf97316);
      this.coreAuraMat.color.setHex(0xf97316);
      this.roofWireMat.color.setHex(0xf59e0b);
    } else if (anyRecovering) {
      this.coreOrbMat.color.setHex(0x10b981);
      this.coreAuraMat.color.setHex(0x2dd4bf);
      this.roofWireMat.color.setHex(0x34d399);
    } else {
      this.coreOrbMat.color.setHex(0xe5c158);
      this.coreAuraMat.color.setHex(0xfacc15);
      this.roofWireMat.color.setHex(0xe5c158);
    }
  }

  /**
   * Animates both sequential architectural assembly (foundation -> ground floor rise -> upper floors one by one -> roof down)
   * AND interactive exploded-view separation once assembled!
   */
  public animate(
    dt: number,
    elapsed: number,
    explodedTarget: number,
    assemblyElapsed: number,
    isAssembling: boolean,
    isIdleBeforeLogin: boolean
  ): number {
    this.currentExplodedActual = THREE.MathUtils.damp(
      this.currentExplodedActual,
      isAssembling || isIdleBeforeLogin ? 0 : explodedTarget,
      6.5,
      dt
    );

    if (isIdleBeforeLogin) {
      // On Demo Login Screen: Foundation blueprint gently visible while floors await sign-in
      this.foundationGroup.visible = true;
      this.foundationGroup.scale.set(1, 1, 1);
      this.foundationWireMat.opacity = 0.55 + Math.sin(elapsed * 2) * 0.15;
      this.foundationMat.opacity = 0.7;
      this.shadowMat.opacity = 0.65;

      this.floorDecks.forEach((deck) => {
        deck.group.visible = false;
      });
      this.roofGroup.visible = false;
      this.coreOrbMesh.visible = false;
      this.coreAuraMesh.visible = false;
      return 0;
    }

    if (isAssembling) {
      // Phase 1 (0.0s -> 1.1s): Foundation appears and scales smoothly into place
      const foundT = easeOutCubic(assemblyElapsed / 1.05);
      this.foundationGroup.visible = foundT > 0.01;
      const fScale = 0.72 + 0.28 * foundT;
      this.foundationGroup.scale.set(fScale, 1, fScale);
      this.foundationMat.opacity = 0.85 * foundT;
      this.foundationWireMat.opacity = 0.85 * foundT;
      this.shadowMat.opacity = 0.78 * foundT;

      // Phase 2 (1.05s -> 2.15s): Ground Floor (Level 1) rises up into position
      // Phase 3 (2.15s -> 5.15s): Upper Floors (Levels 2..N) assemble one by one from above
      const upperFloorStart = 2.15;
      const perUpperDuration = 0.95;

      this.floorDecks.forEach((deck, lvl) => {
        if (lvl === 1) {
          const gT = easeOutCubic((assemblyElapsed - 1.05) / 1.1);
          deck.group.visible = gT > 0.01;
          deck.group.position.y = THREE.MathUtils.lerp(deck.baseY - 3.6, deck.baseY, gT);
          const s = 0.92 + 0.08 * gT;
          deck.group.scale.set(s, gT, s);
        } else {
          const startAt = upperFloorStart + (lvl - 2) * perUpperDuration;
          const uT = easeOutCubic((assemblyElapsed - startAt) / perUpperDuration);
          deck.group.visible = uT > 0.01;
          deck.group.position.y = THREE.MathUtils.lerp(deck.baseY + 5.2, deck.baseY, uT);
          const s = 0.94 + 0.06 * uT;
          deck.group.scale.set(s, 0.4 + 0.6 * uT, s);
        }
      });

      // Core Orb illuminates during upper floor assembly
      const coreStart = upperFloorStart + 0.8;
      const coreT = easeOutCubic((assemblyElapsed - coreStart) / 1.4);
      this.coreOrbMesh.visible = coreT > 0.02;
      this.coreAuraMesh.visible = coreT > 0.02;
      this.coreOrbMesh.position.y = BASE_ELEVATION + (this.maxLevel * FLOOR_HEIGHT) * 0.5;
      this.coreAuraMesh.position.copy(this.coreOrbMesh.position);
      this.coreOrbMesh.scale.setScalar(Math.max(0.01, coreT));
      this.coreAuraMesh.scale.setScalar(Math.max(0.01, coreT));

      // Phase 4 (5.05s -> 6.25s): Roof comes down into place
      const roofStart = upperFloorStart + (this.maxLevel - 1) * perUpperDuration - 0.1;
      const roofT = easeOutCubic((assemblyElapsed - roofStart) / 1.2);
      const targetRoofY = BASE_ELEVATION + this.maxLevel * FLOOR_HEIGHT;
      this.roofGroup.visible = roofT > 0.01;
      this.roofGroup.position.y = THREE.MathUtils.lerp(targetRoofY + 9.0, targetRoofY, roofT);
      this.roofGroup.scale.set(0.95 + 0.05 * roofT, 1, 0.95 + 0.05 * roofT);

      return 0;
    }

    // Normal Interactive Mode (completed assembly)
    this.foundationGroup.visible = true;
    this.foundationGroup.scale.set(1, 1, 1);
    this.foundationMat.opacity = 0.85;
    this.foundationWireMat.opacity = 0.85;
    this.shadowMat.opacity = 0.78;

    this.floorDecks.forEach((deck, lvl) => {
      deck.group.visible = true;
      deck.group.scale.set(1, 1, 1);
      const idx = lvl - 1;
      deck.group.position.y = deck.baseY + idx * FLOOR_EXPLODE_GAP * this.currentExplodedActual;
    });

    const extraRoof = Math.max(0, this.maxLevel) * FLOOR_EXPLODE_GAP * this.currentExplodedActual;
    this.roofGroup.visible = true;
    this.roofGroup.scale.set(1, 1, 1);
    this.roofGroup.position.y = BASE_ELEVATION + this.maxLevel * FLOOR_HEIGHT + extraRoof;

    this.coreOrbMesh.visible = true;
    this.coreAuraMesh.visible = true;
    const totalH = this.maxLevel * FLOOR_HEIGHT + extraRoof;
    this.coreOrbMesh.position.y = BASE_ELEVATION + totalH * 0.5;
    this.coreAuraMesh.position.copy(this.coreOrbMesh.position);

    const pulse = this.overallHasPrimaryFail
      ? 1.0 + Math.sin(elapsed * 6.5) * 0.16
      : this.overallHasCascade
      ? 1.0 + Math.sin(elapsed * 4.2) * 0.1
      : this.overallHasRecovery
      ? 1.0 + Math.sin(elapsed * 2.5) * 0.07
      : 1.0 + Math.sin(elapsed * 1.6) * 0.04;

    this.coreOrbMesh.scale.setScalar(pulse);
    this.coreAuraMesh.scale.setScalar(pulse * 1.08);

    this.unitModules.forEach((mod) => {
      mod.orbMesh.scale.setScalar(1.0 + Math.sin(elapsed * 2.5 + mod.localPos[0]) * 0.08);
    });

    return this.currentExplodedActual;
  }

  public dispose(): void {
    this.disposeDynamic();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}
