import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraPreset,
  DependencyEdge,
  InstitutionalComponent,
  SelectionTarget,
} from '../engine/types';
import { CampusEnvironmentHandle, createCampusEnvironment } from './CampusEnvironment';
import { DependencyNetwork3D } from './DependencyNetwork3D';
import {
  createProceduralTextures,
  detectSoftwareWebGL,
  ProceduralTextures,
} from './materials';
import { getUnitWorldCenterY, SingleBuildingRenderer } from './SingleBuildingRenderer';

export interface ProjectedLabel {
  id: string;
  code: string;
  name: string;
  state: InstitutionalComponent['state'];
  impactLevel: InstitutionalComponent['impactLevel'];
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneCallbacks {
  onSelect: (target: SelectionTarget | null) => void;
  onHover: (componentId: string | null) => void;
  onLabelsUpdated?: (labels: ProjectedLabel[]) => void;
  onAssemblyStateChange?: (state: { active: boolean; phaseText: string }) => void;
  onContextError?: (msg: string) => void;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  campus_overview: { pos: [24, 15, 28], target: [0, 5.8, 0] },
  isometric_north: { pos: [-25, 16, -24], target: [0, 5.8, 0] },
  utility_corridor: { pos: [0, 4.5, 24], target: [0, 2.2, 0] },
  academic_quad: { pos: [0, 10, 32], target: [0, 6.2, 0] },
};

const _projVec = new THREE.Vector3();
const _panRight = new THREE.Vector3();
const _panForward = new THREE.Vector3();
const _panDelta = new THREE.Vector3();

export class CampusSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;
  private environmentHandle: CampusEnvironmentHandle;
  private buildingRenderer: SingleBuildingRenderer;
  private dependencyNetwork: DependencyNetwork3D;
  private envMapTexture: THREE.Texture | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private hoveredComponentId: string | null = null;

  private callbacks: SceneCallbacks;
  private currentComponents: InstitutionalComponent[] = [];
  private currentDependencies: DependencyEdge[] = [];
  private currentSelection: SelectionTarget | null = null;
  private explodedFactor = 0;
  private explodedActual = 0;
  private showDependencies = true;
  private isPaused = false;

  // Demo Login + Sequential Assembly choreography state
  private isIdleBeforeLogin = true;
  private isAssembling = false;
  private assemblyElapsed = 0;
  private readonly assemblyDuration = 6.6;
  private lastAssemblyPhaseText = '';
  private assemblyPosCurve: THREE.CatmullRomCurve3;
  private assemblyTargetCurve: THREE.CatmullRomCurve3;

  private camTransition: {
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  } = {
    pos: new THREE.Vector3(24, 15, 28),
    target: new THREE.Vector3(0, 5.8, 0),
    active: false,
  };

  // Cinematic 3D Flythrough through the single building atrium & golden core sphere
  private flythrough: {
    active: boolean;
    progress: number;
    duration: number;
    posCurve: THREE.CatmullRomCurve3;
    targetCurve: THREE.CatmullRomCurve3;
  };

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private labelFrameCounter = 0;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040508);
    this.scene.fog = new THREE.FogExp2(0x040508, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTexture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.35, 240);
    this.camera.position.set(-34, 21, 36);

    this.assemblyPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-34, 21, 36),
      new THREE.Vector3(-22, 13, 30),
      new THREE.Vector3(-6, 12.5, 29),
      new THREE.Vector3(14, 15.5, 30),
      new THREE.Vector3(24, 15, 28),
    ]);
    this.assemblyTargetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.5, 0),
      new THREE.Vector3(0, 2.8, 0),
      new THREE.Vector3(0, 4.8, 0),
      new THREE.Vector3(0, 6.2, 0),
      new THREE.Vector3(0, 5.8, 0),
    ]);

    this.flythrough = {
      active: false,
      progress: 0,
      duration: 6.2,
      posCurve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(-28, 17, 28),
        new THREE.Vector3(-6, 7.2, 13.5),
        new THREE.Vector3(0, 6.2, 4.6),
        new THREE.Vector3(12, 10.5, 16),
        new THREE.Vector3(24, 15, 28),
      ]),
      targetCurve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 5.8, 0),
        new THREE.Vector3(0, 6.0, 0),
        new THREE.Vector3(0, 6.2, 0),
        new THREE.Vector3(0, 6.0, 0),
        new THREE.Vector3(0, 5.8, 0),
      ]),
    };

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 85;
    this.controls.minPolarAngle = 0.1;
    this.controls.maxPolarAngle = Math.PI / 2.05;
    this.controls.target.set(0, 3.0, 0);
    this.controls.enabled = false;

    this.controls.addEventListener('start', () => {
      this.camTransition.active = false;
      this.flythrough.active = false;
    });

    const hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x090b10, 0.55);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.3);
    keyLight.position.set(28, 42, 24);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5c158, 0.65);
    rimLight.position.set(-30, 22, -26);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.environmentHandle = createCampusEnvironment(this.textures);
    this.scene.add(this.environmentHandle.group);

    this.buildingRenderer = new SingleBuildingRenderer(this.textures, this.isSoftwareGl);
    this.scene.add(this.buildingRenderer.rootGroup);

    this.dependencyNetwork = new DependencyNetwork3D();
    this.scene.add(this.dependencyNetwork.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextError?.('3D WebGL context was interrupted. Attempting recovery.');
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private updateNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.isIdleBeforeLogin || this.isAssembling) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    this.updateNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingRenderer.clickableMeshes, false);

    const nextHover = hits.length > 0 ? (hits[0].object.userData.componentId as string) : null;
    if (nextHover !== this.hoveredComponentId) {
      this.hoveredComponentId = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      this.callbacks.onHover(nextHover);
      this.buildingRenderer.sync(
        this.currentComponents,
        this.currentSelection,
        this.hoveredComponentId,
        this.explodedFactor
      );
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.isIdleBeforeLogin || this.isAssembling) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    this.updateNDC(e);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingRenderer.clickableMeshes, false);

    if (hits.length > 0) {
      const data = hits[0].object.userData as {
        componentId: string;
        floorId: string | null;
        roomId: string | null;
      };
      this.callbacks.onSelect({
        componentId: data.componentId,
        floorId: data.floorId,
        roomId: data.roomId,
      });
    } else {
      this.callbacks.onSelect(null);
    }
  };

  public syncData(
    components: InstitutionalComponent[],
    dependencies: DependencyEdge[],
    selection: SelectionTarget | null,
    options: {
      explodedFactor: number;
      showDependencies: boolean;
      isPaused: boolean;
    }
  ): void {
    this.currentComponents = components;
    this.currentDependencies = dependencies;
    this.currentSelection = selection;
    this.explodedFactor = options.explodedFactor;
    this.showDependencies = options.showDependencies;
    this.isPaused = options.isPaused;

    this.buildingRenderer.sync(
      components,
      selection,
      this.hoveredComponentId,
      this.explodedFactor
    );

    this.dependencyNetwork.sync(
      components,
      dependencies,
      this.showDependencies,
      selection?.componentId ?? null,
      this.explodedActual
    );
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.flythrough.active = false;
    const spec = CAMERA_PRESETS[preset];
    this.camTransition.pos.set(...spec.pos);
    this.camTransition.target.set(...spec.target);
    this.camTransition.active = true;
  }

  public focusComponent(componentId: string): void {
    const comp = this.currentComponents.find((c) => c.id === componentId);
    if (!comp) return;
    this.flythrough.active = false;
    const targetY = getUnitWorldCenterY(comp.floors[0]?.level ?? 1, this.explodedActual);
    this.camTransition.target.set(comp.position[0], targetY, comp.position[1]);
    this.camTransition.pos.set(
      comp.position[0] + (comp.position[0] >= 0 ? 11 : -11),
      targetY + 5.5,
      18
    );
    this.camTransition.active = true;
  }

  public rotateCampus(deltaAzimuthRad: number): void {
    this.flythrough.active = false;
    this.camTransition.active = false;
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), deltaAzimuthRad);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  public zoomCampus(scaleFactor: number): void {
    this.flythrough.active = false;
    this.camTransition.active = false;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const nextLen = THREE.MathUtils.clamp(
      offset.length() * scaleFactor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    offset.setLength(nextLen);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  public panCampus(rightAmount: number, forwardAmount: number): void {
    this.flythrough.active = false;
    this.camTransition.active = false;
    this.camera.getWorldDirection(_panForward);
    _panForward.y = 0;
    if (_panForward.lengthSq() > 0.0001) _panForward.normalize();
    _panRight.crossVectors(_panForward, new THREE.Vector3(0, 1, 0)).normalize();

    _panDelta
      .set(0, 0, 0)
      .addScaledVector(_panRight, rightAmount)
      .addScaledVector(_panForward, forwardAmount);

    this.camera.position.add(_panDelta);
    this.controls.target.add(_panDelta);
    this.controls.update();
  }

  public resetCamera(): void {
    this.flythrough.active = false;
    this.setCameraPreset('campus_overview');
  }

  public replayFlythrough(): void {
    if (this.isIdleBeforeLogin || this.isAssembling) return;
    this.camTransition.active = false;
    this.flythrough.progress = 0;
    this.flythrough.active = true;
  }

  public startAssemblySequence(): void {
    this.isIdleBeforeLogin = false;
    this.isAssembling = true;
    this.assemblyElapsed = 0;
    this.lastAssemblyPhaseText = 'Cinematic Campus Overview';
    this.flythrough.active = false;
    this.camTransition.active = false;
    this.controls.enabled = false;
    this.camera.position.set(-34, 21, 36);
    this.controls.target.set(0, 1.5, 0);
    this.callbacks.onAssemblyStateChange?.({
      active: true,
      phaseText: this.lastAssemblyPhaseText,
    });
  }

  public skipAssemblySequence(): void {
    this.isIdleBeforeLogin = false;
    this.isAssembling = false;
    this.assemblyElapsed = this.assemblyDuration;
    this.lastAssemblyPhaseText = '';
    this.controls.enabled = true;
    this.setCameraPreset('campus_overview');
    this.callbacks.onAssemblyStateChange?.({ active: false, phaseText: '' });
  }

  public setIdleBeforeLogin(idle: boolean): void {
    this.isIdleBeforeLogin = idle;
    this.isAssembling = false;
    this.assemblyElapsed = 0;
    this.lastAssemblyPhaseText = '';
    this.flythrough.active = false;
    this.camTransition.active = false;
    this.controls.enabled = !idle;
    if (idle) {
      this.camera.position.set(-34, 21, 36);
      this.controls.target.set(0, 3.0, 0);
      this.callbacks.onAssemblyStateChange?.({ active: false, phaseText: '' });
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const dt = Math.min(0.1, this.clock.getDelta());
    const elapsed = this.clock.getElapsedTime();

    if (this.isIdleBeforeLogin) {
      const orbitAngle = elapsed * 0.14;
      const radius = 44;
      this.camera.position.set(
        Math.cos(orbitAngle + 2.35) * radius,
        20,
        Math.sin(orbitAngle + 2.35) * radius
      );
      this.controls.target.set(0, 2.5, 0);
    } else if (this.isAssembling) {
      this.assemblyElapsed += dt;
      const progress = Math.min(1, this.assemblyElapsed / this.assemblyDuration);
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;

      this.assemblyPosCurve.getPointAt(eased, this.camera.position);
      this.assemblyTargetCurve.getPointAt(eased, this.controls.target);

      let phaseText = 'Cinematic Campus Overview';
      if (this.assemblyElapsed < 1.05) {
        phaseText = 'Foundation Appearing';
      } else if (this.assemblyElapsed < 2.15) {
        phaseText = 'Ground Floor Rising Into Position';
      } else if (this.assemblyElapsed < 3.1) {
        phaseText = 'Assembling Level 2 · Academic & Faculty';
      } else if (this.assemblyElapsed < 4.05) {
        phaseText = 'Assembling Level 3 · Labs & Examination';
      } else if (this.assemblyElapsed < 4.9) {
        phaseText = 'Assembling Level 4 · Research & Admin';
      } else if (this.assemblyElapsed < 6.1) {
        phaseText = 'Roof Descending Into Place';
      } else {
        phaseText = 'Complete Building Ready · Entering Digital Twin';
      }

      if (phaseText !== this.lastAssemblyPhaseText) {
        this.lastAssemblyPhaseText = phaseText;
        this.callbacks.onAssemblyStateChange?.({ active: true, phaseText });
      }

      if (this.assemblyElapsed >= this.assemblyDuration) {
        this.isAssembling = false;
        this.controls.enabled = true;
        this.lastAssemblyPhaseText = '';
        this.callbacks.onAssemblyStateChange?.({ active: false, phaseText: '' });
      }
    } else if (this.flythrough.active) {
      this.flythrough.progress = Math.min(
        1,
        this.flythrough.progress + dt / this.flythrough.duration
      );
      const t = this.flythrough.progress;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.flythrough.posCurve.getPointAt(eased, this.camera.position);
      this.flythrough.targetCurve.getPointAt(eased, this.controls.target);
      if (this.flythrough.progress >= 1) {
        this.flythrough.active = false;
      }
    } else if (this.camTransition.active) {
      const k = 4.5;
      const alpha = 1 - Math.exp(-k * dt);
      this.camera.position.lerp(this.camTransition.pos, alpha);
      this.controls.target.lerp(this.camTransition.target, alpha);
      if (
        this.camera.position.distanceTo(this.camTransition.pos) < 0.15 &&
        this.controls.target.distanceTo(this.camTransition.target) < 0.15
      ) {
        this.camTransition.active = false;
      }
    }

    this.controls.update();
    this.environmentHandle.animate(elapsed);
    this.explodedActual = this.buildingRenderer.animate(
      dt,
      elapsed,
      this.explodedFactor,
      this.assemblyElapsed,
      this.isAssembling,
      this.isIdleBeforeLogin
    );

    const depsShouldShow = !this.isIdleBeforeLogin && !this.isAssembling && this.showDependencies;
    this.dependencyNetwork.group.visible = depsShouldShow;

    // Keep internal dependency tubes aligned when floors explode/collapse smoothly
    if (depsShouldShow && Math.abs(this.explodedActual - this.explodedFactor) > 0.005) {
      this.dependencyNetwork.sync(
        this.currentComponents,
        this.currentDependencies,
        this.showDependencies,
        this.currentSelection?.componentId ?? null,
        this.explodedActual
      );
    }

    if (depsShouldShow) {
      this.dependencyNetwork.animate(elapsed, this.isPaused);
    }
    this.renderer.render(this.scene, this.camera);

    this.labelFrameCounter++;
    if (this.callbacks.onLabelsUpdated && (this.labelFrameCounter % 2 === 0 || this.isSoftwareGl)) {
      this.emitProjectedLabels();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitProjectedLabels(): void {
    if (this.isIdleBeforeLogin || this.isAssembling) {
      this.callbacks.onLabelsUpdated?.([]);
      return;
    }
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;

    const labels: ProjectedLabel[] = [];
    for (const comp of this.currentComponents) {
      const y = getUnitWorldCenterY(comp.floors[0]?.level ?? 1, this.explodedActual) + 1.05;
      _projVec.set(comp.position[0], y, comp.position[1]);
      _projVec.project(this.camera);

      const inFront = _projVec.z >= -1 && _projVec.z <= 1;
      const sx = ((_projVec.x + 1) / 2) * width;
      const sy = (-(_projVec.y - 1) / 2) * height;
      const onScreen = inFront && sx > 40 && sx < width - 40 && sy > 50 && sy < height - 90;

      labels.push({
        id: comp.id,
        code: comp.code,
        name: comp.name,
        state: comp.state,
        impactLevel: comp.impactLevel,
        x: sx,
        y: sy,
        visible: onScreen,
      });
    }

    this.callbacks.onLabelsUpdated?.(labels);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    window.removeEventListener('resize', this.handleResize);

    this.buildingRenderer.dispose();
    this.dependencyNetwork.dispose();
    this.environmentHandle.dispose();
    this.textures.dispose();
    if (this.envMapTexture) this.envMapTexture.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
