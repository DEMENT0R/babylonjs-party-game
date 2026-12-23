import {
  ArcRotateCamera,
  Color3,
  Color4,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';

/** Один движок, сменные сцены: заглушка лобби ↔ сцена активной игры (§8.4). */
export class SceneManager {
  readonly engine: Engine;
  private active: Scene | null = null;
  private stub: Scene | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true);
    this.engine.runRenderLoop(() => this.active?.render());
    window.addEventListener('resize', this.onResize);
  }

  showStub(): void {
    this.releaseActive();
    this.stub = buildStubScene(this.engine);
    this.active = this.stub;
  }

  /** Игра получает новую изолированную сцену на общем движке. */
  newGameScene(): Scene {
    this.releaseActive();
    const scene = new Scene(this.engine);
    this.active = scene;
    return scene;
  }

  /** Хост убирает игровую сцену после конца игры. */
  clearGameScene(scene: Scene): void {
    if (this.active === scene) this.active = null;
    scene.dispose();
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.engine.dispose();
  }

  private releaseActive(): void {
    if (this.stub) {
      this.stub.dispose();
      this.stub = null;
    }
    this.active = null;
  }

  private readonly onResize = () => this.engine.resize();
}

interface Floater {
  mesh: Mesh;
  baseY: number;
  phase: number;
  spinY: number;
  spinX: number;
}

const ACCENTS = ['#f28c38', '#4fd1c5', '#e5533c', '#7aa2f7', '#f7c948'];

function buildStubScene(engine: Engine): Scene {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.07, 0.09, 0.15, 1);

  const camera = new ArcRotateCamera('cam', Math.PI / 2, 1.1, 10, Vector3.Zero(), scene);
  camera.lowerRadiusLimit = 5;
  camera.upperRadiusLimit = 18;
  camera.attachControl(engine.getRenderingCanvas() as HTMLCanvasElement, true);

  const light = new HemisphericLight('light', new Vector3(0, 1, 0), scene);
  light.intensity = 0.95;

  const group = new TransformNode('lobby-group', scene);

  const makeShape = (index: number, scene: Scene): Mesh => {
    switch (index % 5) {
      case 0:
        return MeshBuilder.CreateBox(`floater-${index}`, { size: 1.4 }, scene);
      case 1:
        return MeshBuilder.CreateSphere(`floater-${index}`, { diameter: 1.5, segments: 14 }, scene);
      case 2:
        return MeshBuilder.CreateTorus(`floater-${index}`, { diameter: 1.3, thickness: 0.5, tessellation: 18 }, scene);
      case 3:
        return MeshBuilder.CreateCylinder(`floater-${index}`, { diameter: 1.2, height: 1.7 }, scene);
      default:
        return MeshBuilder.CreateIcoSphere(`floater-${index}`, { radius: 0.85, subdivisions: 1 }, scene);
    }
  };

  const positions = [
    new Vector3(3.2, 1.2, 0),
    new Vector3(-3.4, 0.4, 1),
    new Vector3(0.5, -2.6, 2.2),
    new Vector3(-1.4, 2.8, -1.6),
    new Vector3(2.4, -0.8, -2.4),
  ];

  const floaters: Floater[] = positions.map((pos, i) => {
    const mesh = makeShape(i, scene);
    const material = new StandardMaterial(`floater-mat-${i}`, scene);
    material.diffuseColor = Color3.FromHexString(ACCENTS[i % ACCENTS.length]);
    material.specularColor = Color3.Black();
    mesh.material = material;
    mesh.position = pos;
    mesh.parent = group;
    return { mesh, baseY: pos.y, phase: i * 1.3, spinY: 0.004 + i * 0.002, spinX: 0.003 + i * 0.002 };
  });

  let t = 0;
  scene.registerBeforeRender(() => {
    t += 0.01;
    group.rotation.y += 0.0035;
    for (const f of floaters) {
      f.mesh.rotation.y += f.spinY;
      f.mesh.rotation.x += f.spinX;
      f.mesh.position.y = f.baseY + Math.sin(t + f.phase) * 0.35;
    }
  });

  return scene;
}
