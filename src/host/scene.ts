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

export interface HostSceneHandle {
  dispose(): void;
}

/** Сцена-заглушка хост-оболочки (001); заменяется играми через GameContext. */
export function createHostScene(canvas: HTMLCanvasElement): HostSceneHandle {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.11, 0.16, 1);

  const camera = new ArcRotateCamera('cam', Math.PI / 2, 1.15, 8, Vector3.Zero(), scene);
  camera.lowerRadiusLimit = 4;
  camera.upperRadiusLimit = 14;
  camera.attachControl(canvas, true);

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

  engine.runRenderLoop(() => scene.render());

  const onResize = () => engine.resize();
  window.addEventListener('resize', onResize);

  return {
    dispose() {
      window.removeEventListener('resize', onResize);
      engine.dispose();
    },
  };
}
