import {
  ArcRotateCamera,
  Color3,
  Color4,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { MiniGame } from '@/core/contracts/MiniGame';
import type { GameContext } from '@/core/contracts/GameContext';
import { HotBombLogic } from './logic';
import { schema } from './schema';
import { meta } from './meta';

const PALETTE = [
  new Color3(0.93, 0.45, 0.2),
  new Color3(0.3, 0.56, 0.94),
  new Color3(0.9, 0.79, 0.24),
  new Color3(0.71, 0.36, 0.89),
  new Color3(0.95, 0.42, 0.56),
  new Color3(0.28, 0.85, 0.85),
  new Color3(0.62, 0.68, 0.32),
];
const CIRCLE_R = 6;

let logic: HotBombLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let playerMeshes: Array<{ id: string; mesh: Mesh }> = [];
let bombMesh: Mesh | null = null;
let bombButtonPrev = false;

function buildScene(s: Scene, playerIds: string[]): void {
  s.clearColor = new Color4(0.14, 0.05, 0.05, 1);
  new ArcRotateCamera('cam', -Math.PI / 2, 1.3, 18, new Vector3(0, 0.5, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const floor = MeshBuilder.CreateCylinder('floor', { diameter: 15, height: 0.3, tessellation: 48 }, s);
  const floorMat = new StandardMaterial('floor-mat', s);
  floorMat.diffuseColor = new Color3(0.2, 0.16, 0.16);
  floor.material = floorMat;
  floor.position.y = -0.15;

  playerMeshes = playerIds.map((id, i) => {
    const angle = (i / playerIds.length) * Math.PI * 2;
    const mesh = MeshBuilder.CreateSphere(`p-${id}`, { diameter: 1 }, s);
    const mat = new StandardMaterial(`mat-${id}`, s);
    mat.diffuseColor = PALETTE[i % PALETTE.length];
    mesh.material = mat;
    mesh.position.set(Math.cos(angle) * CIRCLE_R, 0.5, Math.sin(angle) * CIRCLE_R);
    return { id, mesh };
  });

  bombMesh = MeshBuilder.CreateSphere('bomb', { diameter: 0.9 }, s);
  const bombMat = new StandardMaterial('bomb-mat', s);
  bombMat.diffuseColor = new Color3(0.95, 0.2, 0.2);
  bombMat.emissiveColor = new Color3(0.6, 0.05, 0.05);
  bombMesh.material = bombMat;

  s.registerBeforeRender(() => {
    if (!logic || !bombMesh) return;
    const b = logic.getBroadcast();
    const holder = playerMeshes.find((m) => m.id === b.bombHolder);
    if (holder) {
      bombMesh.setEnabled(true);
      bombMesh.position.x = holder.mesh.position.x;
      bombMesh.position.z = holder.mesh.position.z;
      bombMesh.position.y = 1.4;
      // пульсация бомбы
      const pulse = 1 + Math.sin(performance.now() / 120) * 0.15;
      bombMesh.scaling.setAll(pulse);
    } else {
      bombMesh.setEnabled(false);
    }
    for (const { id, mesh } of playerMeshes) {
      mesh.setEnabled(b.alive.includes(id));
    }
  });
}

function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const pad = navigator.getGamepads()[0];
  if (!pad) return;
  const pressed = pad.buttons[0]?.pressed ?? false;
  const holder = logic.getBroadcast().bombHolder;
  // бросок только по фронту нажатия, а не на каждый кадр зажатой кнопки
  if (holder && pressed && !bombButtonPrev) logic.onInput(holder, { kind: 'button', payload: {} });
  bombButtonPrev = pressed;
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    bombButtonPrev = false;
    logic = new HotBombLogic(c.players, c.random);
    const scene = c.createScene();
    buildScene(scene, c.players.map((p) => p.id));
  },
  onPlayerJoin(p) {
    logic?.addPlayer(p);
  },
  onPlayerLeave(id) {
    logic?.removePlayer(id);
  },
  onInput(playerId, input) {
    logic?.onInput(playerId, input);
  },
  tick(dt) {
    logic?.tick(dt);
    pollGamepads();
    if (logic?.finished && !ended && ctx) {
      ended = true;
      ctx.requestEnd(logic.getScores(), 'completed');
    }
  },
  getBroadcastState() {
    return logic?.getBroadcast() ?? null;
  },
  getPrivateState(playerId) {
    return logic?.getPrivate(playerId) ?? null;
  },
  end() {
    return { scores: logic?.getScores() ?? {}, reason: 'completed' as const };
  },
  dispose() {
    logic = null;
    ctx = null;
    playerMeshes = [];
    bombMesh = null;
  },
};

export { schema };
export default game;
