import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PointerTap } from './PointerTap';
import {
  formatMeshDisplayName,
  requiredGlbForToggle,
  subLayerToToggleKey,
  type LayerToggleState
} from '../utils/structureLookup';
import type {
  CameraView,
  JointRecord,
  LayerId,
  ManifestNode,
  ModelManifest
} from '../types/anatomy';

export interface ViewerCallbacks {
  onSelectMesh: (nodeName: string) => void;
  onSelectJoint: (jointId: string) => void;
  onLoadingChange: (loadingLayers: LayerId[]) => void;
  onProgress?: (layer: LayerId, ratio: number | null) => void;
  onError: (msg: string, layer?: LayerId) => void;
}

export interface ViewerStateInput {
  layers: LayerToggleState;
  selectedNodes: string[];
  highlightedOriginAttachments: string[];
  highlightedInsertionAttachments: string[];
  hiddenNodes: string[];
  isolate: boolean;
  ghostSkeleton: boolean;
  explode: number;
  autoRotate: boolean;
  view: CameraView;
  resetCounter: number;
  focusCounter: number;
  inspectorOpen: boolean;
  showPins: boolean;
  theme: 'light' | 'dark';
  quality: 'auto' | 'high' | 'balanced';
  xray: number;
  /** Hero landing: warm backdrop, model offset right (desktop) / down (phone). */
  heroMode?: boolean;
}

interface MeshMeta {
  nodeName: string;
  layer: LayerId;
  toggleKey: keyof LayerToggleState;
  baseCenter: THREE.Vector3;
  basePosition: THREE.Vector3;
  baseMaterials: THREE.Material | THREE.Material[];
}

export class AtlasViewer {
  private container: HTMLElement;
  private manifest: ModelManifest;
  private joints: JointRecord[];
  private callbacks: ViewerCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private loader: GLTFLoader;

  private loadedGroups = new Map<LayerId, THREE.Group>();
  private loadingPromises = new Map<LayerId, Promise<void>>();
  private loadingLayers = new Set<LayerId>();
  private nodeMeta = new Map<string, ManifestNode>();
  private meshRegistry = new Map<string, THREE.Mesh[]>();
  private jointPinsGroup = new THREE.Group();
  private jointPinMeshes: THREE.Mesh[] = [];
  private heroMode = false;
  private stageMat: THREE.MeshStandardMaterial | null = null;
  private ringMat: THREE.MeshBasicMaterial | null = null;
  private xrayMat = new THREE.MeshStandardMaterial({
    color: 0xfca5a5, roughness: 0.5, transparent: true, opacity: 0.35,
    depthWrite: false, side: THREE.DoubleSide
  });
  private qualityMode: 'auto' | 'high' | 'balanced' = 'auto';
  private autoPixelRatio = 1.25;

  private highlightMat: THREE.MeshStandardMaterial;
  private ghostBoneMat: THREE.MeshStandardMaterial;
  private originHighlightMat: THREE.MeshStandardMaterial;
  private insertionHighlightMat: THREE.MeshStandardMaterial;

  private tooltipEl: HTMLDivElement;
  private tap = new PointerTap();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private resizeObserver: ResizeObserver;

  private animFrame = 0;
  private disposed = false;
  private dirty = true;
  private lastView = '';
  private lastReset = -1;
  private lastFocus = -1;
  private lastIsolate = false;
  private currentState: ViewerStateInput | null = null;

  private targetCamPos = new THREE.Vector3();
  private targetControlsTarget = new THREE.Vector3(0, 0.88, 0);
  private animatingCamera = false;

  private lastProgress = new Map<LayerId, number>();
  private hoverRaf = 0;
  private handleHover: ((x: number, y: number) => void) | null = null;
  private lastHoverX = -999;
  private lastHoverY = -999;

  constructor(
    container: HTMLElement,
    manifest: ModelManifest,
    joints: JointRecord[],
    callbacks: ViewerCallbacks
  ) {
    this.container = container;
    this.manifest = manifest;
    this.joints = joints;
    this.callbacks = callbacks;

    for (const node of manifest.nodes) {
      this.nodeMeta.set(node.nodeName, node);
    }

    const isMobile = container.clientWidth < 768;
    this.renderer = new THREE.WebGLRenderer({
      // MSAA is very expensive on phone GPUs; pixel ratio does the smoothing there.
      antialias: !isMobile,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.autoPixelRatio = isMobile ? 1.25 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.autoPixelRatio));
    this.renderer.setClearColor('#f2e7d3');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D human anatomy viewer. Drag to orbit, pinch or scroll to zoom, tap a muscle, bone, or joint pin to inspect.'
    );
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.02,
      50
    );
    this.camera.position.set(0, 0.9, 3.4); // refined by fitFullBodyDistance below

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.86, 0);
    {
      const d = this.fitFullBodyDistance();
      const dir = new THREE.Vector3(0.36, 0.05, 0.93).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, d);
    }
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.minDistance = 0.14;
    this.controls.maxDistance = 6.5;
    this.controls.maxPolarAngle = Math.PI * 0.96;
    this.controls.addEventListener('change', () => {
      this.dirty = true;
    });

    const hemi = new THREE.HemisphereLight(0xffffff, 0x8f6f5c, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf0, 2.1);
    key.position.set(-1.8, 3.4, 2.8);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xffe4b8, 1.4);
    rim.position.set(2.1, 2.0, -2.5);
    this.scene.add(rim);

    // Subtle studio pedestal
    this.stageMat = new THREE.MeshStandardMaterial({ color: 0xe8d9bd, roughness: 0.72, metalness: 0.08 });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.49, 0.02, 72), this.stageMat);
    stage.position.y = -0.01;
    this.scene.add(stage);

    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x8f6f5c, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.426, 72), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    this.scene.add(ring);

    this.highlightMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.52,
      roughness: 0.38,
      metalness: 0.08,
      side: THREE.DoubleSide
    });

    this.ghostBoneMat = new THREE.MeshStandardMaterial({
      color: 0xa78b72,
      roughness: 0.72,
      metalness: 0.04,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    this.originHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide
    });

    this.insertionHighlightMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide
    });

    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);

    this.scene.add(this.jointPinsGroup);
    this.buildJointPins();

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'viewer-tooltip';
    this.tooltipEl.hidden = true;
    this.tooltipEl.setAttribute('role', 'status');
    container.appendChild(this.tooltipEl);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();
    this.startLoop();
  }

  public setJoints(joints: JointRecord[]): void {
    this.joints = joints;
    this.buildJointPins();
    if (this.currentState) this.applyState(this.currentState);
  }

  private buildJointPins(): void {
    while (this.jointPinsGroup.children.length > 0) {
      const child = this.jointPinsGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    this.jointPinMeshes = [];

    for (const joint of this.joints) {
      const pinGeo = new THREE.SphereGeometry(0.022, 18, 14);
      const pinMat = new THREE.MeshBasicMaterial({
        color: 0xb45309,
        transparent: true,
        opacity: 0.88,
        depthTest: false
      });
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(joint.anchor[0], joint.anchor[1], joint.anchor[2]);
      pin.renderOrder = 20;
      pin.userData = { jointId: joint.id, jointName: joint.name };

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.026, 0.036, 24),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthTest: false
        })
      );
      halo.renderOrder = 19;
      pin.add(halo);

      this.jointPinsGroup.add(pin);
      this.jointPinMeshes.push(pin);
    }
    this.dirty = true;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const onDown = (e: PointerEvent) => {
      this.animatingCamera = false;
      this.tooltipEl.hidden = true;
      this.tap.down(e.pointerId, e.clientX, e.clientY, e.pointerType === 'touch' ? 12 : 6);
    };

    const onMove = (e: PointerEvent) => {
      this.tap.move(e.pointerId, e.clientX, e.clientY);
      if (e.buttons || e.pointerType === 'touch') {
        this.tooltipEl.hidden = true;
        return;
      }
      // Hover raycast at most once per frame and only after real movement:
      // raycasting 1,000+ meshes on every pointermove was a main lag source.
      if (Math.abs(e.clientX - this.lastHoverX) < 4 && Math.abs(e.clientY - this.lastHoverY) < 4) return;
      this.lastHoverX = e.clientX;
      this.lastHoverY = e.clientY;
      if (this.hoverRaf) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      this.hoverRaf = requestAnimationFrame(() => {
        this.hoverRaf = 0;
        this.handleHover?.(clientX, clientY);
      });
    };

    const onLeave = () => { this.tooltipEl.hidden = true; };
    dom.addEventListener('pointerleave', onLeave);

    this.handleHover = (clientX: number, clientY: number) => {
      const hit = this.pickAtClientPos(clientX, clientY);
      if (!hit) {
        this.tooltipEl.hidden = true;
        dom.style.cursor = 'grab';
        return;
      }
      dom.style.cursor = 'pointer';
      const rect = this.container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      this.tooltipEl.textContent = hit.label;
      this.tooltipEl.hidden = false;
      this.tooltipEl.style.left = `${Math.max(8, Math.min(x + 14, rect.width - 240))}px`;
      this.tooltipEl.style.top = `${Math.max(8, Math.min(y + 14, rect.height - 48))}px`;
    };

    const onUp = (e: PointerEvent) => {
      const validTap = this.tap.up(e.pointerId, e.clientX, e.clientY);
      if (!validTap) return;
      const hit = this.pickAtClientPos(e.clientX, e.clientY);
      if (!hit) return;
      this.tooltipEl.hidden = true;
      if (hit.kind === 'joint') {
        this.callbacks.onSelectJoint(hit.jointId);
      } else {
        this.callbacks.onSelectMesh(hit.nodeName);
      }
    };

    const onCancel = (e: PointerEvent) => {
      this.tap.cancel(e.pointerId);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onError('3D graphics context was paused. Please reload to continue.');
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onCancel);
    dom.addEventListener('webglcontextlost', onContextLost);
  }

  private pickAtClientPos(
    clientX: number,
    clientY: number
  ):
    | { kind: 'joint'; jointId: string; label: string }
    | { kind: 'mesh'; nodeName: string; label: string }
    | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Check joint pins first when visible
    if (this.jointPinsGroup.visible && this.jointPinMeshes.length > 0) {
      const pinHits = this.raycaster.intersectObjects(this.jointPinMeshes, false);
      if (pinHits.length > 0) {
        const obj = pinHits[0].object;
        return {
          kind: 'joint',
          jointId: obj.userData.jointId as string,
          label: `Joint: ${obj.userData.jointName as string}`
        };
      }
    }

    const candidates: THREE.Mesh[] = [];
    const sphere = new THREE.Sphere();
    for (const [layerId, group] of this.loadedGroups.entries()) {
      if (!group.visible) continue;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          if (layerId === 'bones' && obj.material === this.ghostBoneMat) return;
          // Cheap sphere test first; triangle raycast only for the shortlist.
          if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
          sphere.copy(obj.geometry.boundingSphere!).applyMatrix4(obj.matrixWorld);
          if (this.raycaster.ray.intersectsSphere(sphere)) candidates.push(obj);
        }
      });
    }

    const hits = this.raycaster.intersectObjects(candidates, false);
    if (hits.length === 0) return null;
    const hitMesh = hits[0].object as THREE.Mesh;
    const meta = hitMesh.userData as MeshMeta;
    const { label, sideLabel } = formatMeshDisplayName(meta.nodeName);
    return {
      kind: 'mesh',
      nodeName: meta.nodeName,
      label: sideLabel ? `${label} (${sideLabel})` : label
    };
  }

  public async ensureLayersLoaded(layers: LayerId[]): Promise<void> {
    const needed = layers.filter((l) => !this.loadedGroups.has(l));
    if (needed.length === 0) return;

    await Promise.all(
      needed.map(async (layerId) => {
        if (this.loadingPromises.has(layerId)) {
          return this.loadingPromises.get(layerId);
        }
        const layerMeta = this.manifest.layers[layerId];
        if (!layerMeta) return;

        this.loadingLayers.add(layerId);
        this.callbacks.onLoadingChange([...this.loadingLayers]);

        const p = (async () => {
          try {
            const gltf = await this.loader.loadAsync(layerMeta.url, (ev) => {
              if (ev.total <= 0) return;
              const ratio = Math.min(1, ev.loaded / ev.total);
              const step = Math.floor(ratio * 10);
              if (this.lastProgress.get(layerId) === step) return;
              this.lastProgress.set(layerId, step);
              this.callbacks.onProgress?.(layerId, ratio);
            });
            if (this.disposed) return;

            const group = gltf.scene;
            group.name = layerId;

            group.traverse((obj) => {
              if (!(obj instanceof THREE.Mesh)) return;
              const ownExtra = obj.userData?.nodeName as string | undefined;
              const parentExtra = obj.parent?.userData?.nodeName as string | undefined;
              const nodeName = ownExtra || parentExtra || obj.name.replace(/_\d+$/, '') || obj.parent?.name || '';
              const mNode = this.nodeMeta.get(nodeName);
              const subLayer = mNode?.subLayer ?? (layerId as ManifestNode['subLayer']);
              const toggleKey = subLayerToToggleKey(layerId, subLayer);
              const box = new THREE.Box3().setFromObject(obj);
              const baseCenter = box.getCenter(new THREE.Vector3());

              const meta: MeshMeta = {
                nodeName,
                layer: layerId,
                toggleKey,
                baseCenter,
                basePosition: obj.position.clone(),
                baseMaterials: obj.material
              };
              obj.userData = meta;
              obj.frustumCulled = true;

              const list = this.meshRegistry.get(nodeName) ?? [];
              list.push(obj);
              this.meshRegistry.set(nodeName, list);
            });

            this.loadedGroups.set(layerId, group);
            this.scene.add(group);
            if (this.currentState) {
              this.applyState(this.currentState);
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : `Failed to load ${layerId}`;
            this.callbacks.onError(`Could not load 3D layer (${layerId}): ${msg}`, layerId);
          } finally {
            this.callbacks.onProgress?.(layerId, null);
            this.loadingLayers.delete(layerId);
            this.loadingPromises.delete(layerId);
            this.callbacks.onLoadingChange([...this.loadingLayers]);
            this.dirty = true;
          }
        })();

        this.loadingPromises.set(layerId, p);
        return p;
      })
    );
  }

  public applyState(state: ViewerStateInput): void {
    this.currentState = state;
    const heroChanged = Boolean(state.heroMode) !== this.heroMode;
    this.heroMode = Boolean(state.heroMode);
    if (heroChanged) {
      // Reframe for hero or back to the full atlas view. Instant: the
      // hero overlay fade covers the change, and a tween from the
      // constructor framing would leave the body misplaced on slow GPUs.
      this.setCameraPreset(state.view, true);
      this.applyHeroViewOffset();
    }

    // Trigger on-demand loading for any newly enabled layer
    const neededLayers = new Set<LayerId>();
    (Object.keys(state.layers) as Array<keyof LayerToggleState>).forEach((key) => {
      if (state.layers[key]) {
        const glb = requiredGlbForToggle(key);
        if (glb) neededLayers.add(glb);
      }
    });
    if (state.isolate && state.ghostSkeleton) {
      neededLayers.add('bones');
    }
    if (
      state.highlightedOriginAttachments.length > 0 ||
      state.highlightedInsertionAttachments.length > 0
    ) {
      neededLayers.add('attachments');
    }
    void this.ensureLayersLoaded([...neededLayers]);

    const selectedSet = new Set(state.selectedNodes);
    const hiddenSet = new Set(state.hiddenNodes);
    const originSet = new Set(state.highlightedOriginAttachments);
    const insertionSet = new Set(state.highlightedInsertionAttachments);
    const attachCount = originSet.size + insertionSet.size;

    this.jointPinsGroup.visible = state.showPins && state.layers.jointPins && !state.isolate;
    this.applyTheme(state.theme);
    this.applyQuality(state.quality);

    for (const [layerId, group] of this.loadedGroups.entries()) {
      const layerHasAnyToggle =
        layerId === 'muscles-superficial'
          ? state.layers['muscles-superficial']
          : layerId === 'muscles-deep'
            ? state.layers['muscles-deep']
            : layerId === 'bones'
              ? state.layers.bones || (state.isolate && state.ghostSkeleton)
              : layerId === 'joints-ligaments'
                ? state.layers['joints-capsules'] || state.layers.ligaments
                : layerId === 'tendons-fascia'
                  ? state.layers.tendons || state.layers.fascia
                  : state.layers.attachments || attachCount > 0;

      group.visible = layerHasAnyToggle || state.isolate;

      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const meta = obj.userData as MeshMeta;
        if (!meta?.nodeName) return;

        const isSelected = selectedSet.has(meta.nodeName);
        const isOrigin = originSet.has(meta.nodeName);
        const isInsertion = insertionSet.has(meta.nodeName);
        const isAttachHighlighted = isOrigin || isInsertion;
        const isHidden = hiddenSet.has(meta.nodeName);

        let visible = !isHidden && Boolean(state.layers[meta.toggleKey]);
        let useGhostBone = false;

        if (state.isolate) {
          if (isSelected || isAttachHighlighted) {
            visible = !isHidden;
          } else if (meta.layer === 'bones' && state.ghostSkeleton) {
            visible = true;
            useGhostBone = true;
          } else {
            visible = false;
          }
        } else if (meta.layer === 'attachments') {
          visible =
            attachCount > 0
              ? isAttachHighlighted
              : Boolean(state.layers.attachments);
        }

        obj.visible = visible;
        if (!visible) return;

        // Material highlight / ghosting
        if (useGhostBone) {
          obj.material = this.ghostBoneMat;
        } else if (
          state.xray > 0.01 &&
          !isSelected &&
          !isAttachHighlighted &&
          (meta.layer === 'muscles-superficial' || meta.layer === 'muscles-deep')
        ) {
          this.xrayMat.opacity = 1 - state.xray * 0.82;
          obj.material = this.xrayMat;
        } else if (isInsertion) {
          obj.material = this.insertionHighlightMat;
        } else if (isOrigin) {
          obj.material = this.originHighlightMat;
        } else if (isSelected) {
          obj.material = this.highlightMat;
        } else {
          obj.material = meta.baseMaterials;
        }

        // Subtle anatomical layer explosion around centerline (preserving quantized basePosition)
        if (state.explode > 0.001 && !state.isolate) {
          const offsetScale =
            meta.layer === 'muscles-superficial'
              ? 0.42
              : meta.layer === 'tendons-fascia'
                ? 0.55
                : meta.layer === 'muscles-deep'
                  ? 0.22
                  : meta.layer === 'joints-ligaments'
                    ? 0.1
                    : 0;
          const dirX = Math.sign(meta.baseCenter.x) * 0.6;
          const dirZ = meta.baseCenter.z >= 0 ? 0.55 : -0.55;
          obj.position.set(
            meta.basePosition.x + dirX * offsetScale * state.explode,
            meta.basePosition.y,
            meta.basePosition.z + dirZ * offsetScale * state.explode
          );
        } else {
          obj.position.copy(meta.basePosition);
        }
      });
    }

    if (state.view !== this.lastView || state.resetCounter !== this.lastReset) {
      this.camera.clearViewOffset();
      this.setCameraPreset(state.view, state.resetCounter !== this.lastReset);
      this.applyHeroViewOffset();
      this.lastView = state.view;
      this.lastReset = state.resetCounter;
    }

    if (
      !this.heroMode &&
      (state.focusCounter !== this.lastFocus || state.isolate !== this.lastIsolate) &&
      state.selectedNodes.length > 0
    ) {
      this.frameNodes(state.selectedNodes, state.inspectorOpen);
      this.lastFocus = state.focusCounter;
      this.lastIsolate = state.isolate;
    } else if (!state.inspectorOpen) {
      this.applyHeroViewOffset();
      this.lastIsolate = state.isolate;
    }

    this.controls.autoRotate = state.autoRotate && !state.isolate;
    this.controls.autoRotateSpeed = 0.75;
    this.dirty = true;
  }

  /**
   * Distance that fits the whole body (y 0.01..1.71) inside the safe area
   * between the top bar and the bottom camera bar, with margin, at any
   * viewport size. Horizontal fit guards narrow portrait screens.
   */
  private fitFullBodyDistance(): number {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const mobile = w < 768;
    const safeTop = mobile ? 76 : 88;
    const safeBottom = mobile ? 104 : 84;
    const usableFrac = Math.max(0.5, (h - safeTop - safeBottom) / h);
    const modelHeight = 1.74; // bounds height 1.70 + margin
    const modelWidth = 0.72;
    const vTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const distForHeight = modelHeight / (2 * vTan * usableFrac);
    const hTan = vTan * (w / h);
    const distForWidth = modelWidth / (2 * hTan * 0.92);
    return Math.max(distForHeight, distForWidth) * 1.03;
  }

  /** Shift the rendered body right (desktop hero copy) or down (phone). */
  private applyHeroViewOffset(): void {
    if (!this.heroMode) {
      this.camera.clearViewOffset();
      return;
    }
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (w < 768) {
      this.camera.setViewOffset(w, h, 0, -Math.round(h * 0.13), w, h);
    } else {
      this.camera.setViewOffset(w, h, -Math.round(w * 0.21), Math.round(h * 0.05), w, h);
    }
  }

  public setCameraPreset(view: CameraView, instant = false): void {
    const w = Math.max(1, this.container.clientWidth);
    const distance =
      this.fitFullBodyDistance() * (this.heroMode ? (w < 768 ? 1.55 : 1.08) : 1);
    const dir =
      view === 'front'
        ? new THREE.Vector3(0, 0.02, 1)
        : view === 'back'
          ? new THREE.Vector3(0, 0.02, -1)
          : view === 'side'
            ? new THREE.Vector3(1, 0.02, 0)
            : new THREE.Vector3(0.36, 0.05, 0.93).normalize();

    const target = new THREE.Vector3(0, this.heroMode ? 0.94 : 0.86, 0);
    const pos = target.clone().addScaledVector(dir, distance);

    if (instant) {
      this.controls.target.copy(target);
      this.camera.position.copy(pos);
      this.controls.update();
      this.animatingCamera = false;
    } else {
      this.targetControlsTarget.copy(target);
      this.targetCamPos.copy(pos);
      this.animatingCamera = true;
    }
    this.dirty = true;
  }

  public frameNodes(nodeNames: string[], inspectorOpen = true): void {
    const box = new THREE.Box3();
    for (const name of nodeNames) {
      const m = this.nodeMeta.get(name);
      if (m) {
        box.expandByPoint(new THREE.Vector3(...m.bounds[0]));
        box.expandByPoint(new THREE.Vector3(...m.bounds[1]));
      }
    }
    if (box.isEmpty()) return;

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (inspectorOpen && w < 768) {
      this.camera.setViewOffset(w, h, 0, Math.round(h * 0.25), w, h);
    } else {
      this.camera.clearViewOffset();
    }

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.12);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const distance = Math.max(0.45, Math.min(3.2, (maxDim / (2 * Math.tan(fovRad / 2))) * (w < 768 ? 2.65 : 2.15)));

    const currentDir = this.camera.position.clone().sub(this.controls.target);
    if (currentDir.lengthSq() < 0.001) currentDir.set(0.3, 0.15, 1);
    currentDir.normalize();

    this.targetControlsTarget.copy(center);
    this.targetCamPos.copy(center).addScaledVector(currentDir, distance);
    this.animatingCamera = true;
    this.dirty = true;
  }

  public framePoint(anchor: [number, number, number]): void {
    const center = new THREE.Vector3(anchor[0], anchor[1], anchor[2]);
    const currentDir = this.camera.position.clone().sub(this.controls.target);
    if (currentDir.lengthSq() < 0.001) currentDir.set(0.3, 0.15, 1);
    currentDir.normalize();
    this.targetControlsTarget.copy(center);
    this.targetCamPos.copy(center).addScaledVector(currentDir, 0.95);
    this.animatingCamera = true;
    this.dirty = true;
  }

  public nudgeOrbit(dTheta: number, dPhi: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dTheta;
    sph.phi = THREE.MathUtils.clamp(sph.phi + dPhi, 0.15, Math.PI - 0.15);
    offset.setFromSpherical(sph);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.dirty = true;
  }

  public zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(offset.length() * factor, 0.18, 6.0);
    offset.setLength(len);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.dirty = true;
  }

  private lastSize = '';
  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const key = `${w}x${h}`;
    if (key === this.lastSize) return; // resize storms: no-op repeats
    this.lastSize = key;
    const isMobile = w < 768 || h < 600;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.qualityMode === 'balanced' ? 1 : this.qualityMode === 'high' ? 2 : isMobile ? 1.25 : 1.5));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyHeroViewOffset();
    this.dirty = true;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      this.animFrame = requestAnimationFrame(tick);
      if (document.hidden) return;

      if (this.animatingCamera) {
        this.camera.position.lerp(this.targetCamPos, 0.14);
        this.controls.target.lerp(this.targetControlsTarget, 0.14);
        if (
          this.camera.position.distanceTo(this.targetCamPos) < 0.01 &&
          this.controls.target.distanceTo(this.targetControlsTarget) < 0.01
        ) {
          this.camera.position.copy(this.targetCamPos);
          this.controls.target.copy(this.targetControlsTarget);
          this.animatingCamera = false;
        }
        this.dirty = true;
      }

      if (this.controls.autoRotate) this.dirty = true;
      // OrbitControls damping only needs update while something is moving.
      if (this.dirty) {
        const before = this.camera.position.clone();
        this.controls.update();
        for (const pin of this.jointPinMeshes) pin.lookAt(this.camera.position);
        this.renderer.render(this.scene, this.camera);
        // Keep rendering while damping momentum still moves the camera.
        this.dirty = this.animatingCamera || this.controls.autoRotate || before.distanceToSquared(this.camera.position) > 1e-6;
      }
    };
    this.animFrame = requestAnimationFrame(tick);
  }

  public applyTheme(theme: 'light' | 'dark'): void {
    const dark = theme === 'dark';
    if (this.heroMode) {
      // Approved hero look: warm charcoal backdrop + amber ring, any theme.
      this.renderer.setClearColor('#171008');
      if (this.stageMat) this.stageMat.color.set(0x2a1a0c);
      if (this.ringMat) this.ringMat.color.set(0xf59e0b);
      // Region preview highlight matches the mockup's amber chest.
      this.highlightMat.color.set(0xf59e0b);
      this.highlightMat.emissive.set(0xb45309);
      this.dirty = true;
      return;
    }
    this.highlightMat.color.set(0xf59e0b);
    this.highlightMat.emissive.set(0xb45309);
    this.renderer.setClearColor(dark ? '#171008' : '#f2e7d3');
    if (this.stageMat) this.stageMat.color.set(dark ? 0x2a1a0c : 0xe8d9bd);
    if (this.ringMat) this.ringMat.color.set(dark ? 0xf59e0b : 0xb45309);
    this.dirty = true;
  }

  public applyQuality(quality: 'auto' | 'high' | 'balanced'): void {
    this.qualityMode = quality;
    const dpr = window.devicePixelRatio || 1;
    const ratio =
      quality === 'high' ? Math.min(dpr, 2) : quality === 'balanced' ? 1 : Math.min(dpr, this.container.clientWidth < 768 ? 1.25 : 1.5);
    if (Math.abs(this.renderer.getPixelRatio() - ratio) > 0.01) {
      this.renderer.setPixelRatio(ratio);
      this.handleResize();
    }
    this.dirty = true;
  }

  /** Re-attempt loading layers that previously failed. */
  public retryLayers(layers: LayerId[]): void {
    for (const layer of layers) this.loadingPromises.delete(layer);
    void this.ensureLayersLoaded(layers);
  }

  /** Render one frame, then capture the canvas as a PNG data URL. */
  public captureScreenshot(): string {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.highlightMat.dispose();
    this.ghostBoneMat.dispose();
    this.originHighlightMat.dispose();
    this.insertionHighlightMat.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.tooltipEl.remove();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
