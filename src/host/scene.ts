import {
  ArcRotateCamera,
  Color3,
  Color4,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  StandardMaterial,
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

function buildStubScene(engine: Engine): Scene {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.11, 0.16, 1);

  const camera = new ArcRotateCamera('cam', Math.PI / 2, 1.15, 8, Vector3.Zero(), scene);
  camera.lowerRadiusLimit = 4;
  camera.upperRadiusLimit = 14;
  camera.attachControl(engine.getRenderingCanvas() as HTMLCanvasElement, true);

  const light = new HemisphericLight('light', new Vector3(0, 1, 0), scene);
  light.intensity = 0.9;

  const box = MeshBuilder.CreateBox('box', { size: 2 }, scene);
  box.position.y = 1;
  const material = new StandardMaterial('box-mat', scene);
  material.diffuseColor = new Color3(0.93, 0.45, 0.2);
  box.material = material;

  scene.registerBeforeRender(() => {
    box.rotation.y += 0.01;
  });

  return scene;
}
