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
import { KeepyLogic } from './logic';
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

let logic: KeepyLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let playerMeshes: Array<{ id: string; mesh: Mesh }> = [];
let ballMesh: Mesh | null = null;

function buildScene(s: Scene, playerIds: string[]): void {
  s.clearColor = new Color4(0.07, 0.09, 0.13, 1);
  new ArcRotateCamera('cam', -Math.PI / 2.4, 1.25, 20, new Vector3(0, 2, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const ground = MeshBuilder.CreateBox('ground', { width: 18, depth: 3, height: 0.2 }, s);
  const groundMat = new StandardMaterial('ground-mat', s);
  groundMat.diffuseColor = new Color3(0.2, 0.23, 0.3);
  ground.material = groundMat;
  ground.position.y = -0.1;

  playerMeshes = playerIds.map((id, i) => {
    const mesh = MeshBuilder.CreateSphere(`p-${id}`, { diameter: 1 }, s);
    const mat = new StandardMaterial(`mat-${id}`, s);
    mat.diffuseColor = PALETTE[i % PALETTE.length];
    mesh.material = mat;
    mesh.position.y = 0.5;
    return { id, mesh };
  });

  ballMesh = MeshBuilder.CreateSphere('ball', { diameter: 0.8 }, s);
  const ballMat = new StandardMaterial('ball-mat', s);
  ballMat.diffuseColor = new Color3(0.95, 0.95, 0.95);
  ballMesh.material = ballMat;

  s.registerBeforeRender(() => {
    if (!logic || !ballMesh) return;
    const b = logic.getBroadcast();
    for (const { id, mesh } of playerMeshes) {
      const p = b.players.find((x) => x.id === id);
      if (!p) {
        mesh.setEnabled(false);
        continue;
      }
      mesh.setEnabled(true);
      mesh.position.x = p.x;
      mesh.position.y = 0.5;
    }
    ballMesh.position.x = b.ball.x;
    ballMesh.position.y = b.ball.y;
  });
}

function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const pads = navigator.getGamepads();
  const players = logic.getBroadcast().players;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    const p = players[i];
    if (!pad || !p) continue;
    logic.onInput(p.id, { kind: 'gamepad', payload: { x: pad.axes[0] ?? 0 } });
  }
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new KeepyLogic(c.players);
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
    ballMesh = null;
  },
};

export { schema };
export default game;
