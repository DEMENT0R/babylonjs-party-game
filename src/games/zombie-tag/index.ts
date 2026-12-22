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
import { ZombieLogic, type Role } from './logic';
import { schema } from './schema';
import { meta } from './meta';

const HUMAN_COLORS = [
  new Color3(0.93, 0.45, 0.2),
  new Color3(0.3, 0.56, 0.94),
  new Color3(0.9, 0.79, 0.24),
  new Color3(0.71, 0.36, 0.89),
  new Color3(0.95, 0.42, 0.56),
  new Color3(0.28, 0.85, 0.85),
  new Color3(0.62, 0.68, 0.32),
];
const ZOMBIE_COLOR = new Color3(0.25, 0.7, 0.32);

let logic: ZombieLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let playerMeshes: Array<{ id: string; mesh: Mesh }> = [];

function buildScene(s: Scene, playerIds: string[]): void {
  s.clearColor = new Color4(0.07, 0.09, 0.11, 1);
  new ArcRotateCamera('cam', -Math.PI / 2, 1.2, 22, new Vector3(0, 0.5, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const platform = MeshBuilder.CreateCylinder('platform', { diameter: 17, height: 0.4, tessellation: 64 }, s);
  const platformMat = new StandardMaterial('plat-mat', s);
  platformMat.diffuseColor = new Color3(0.2, 0.23, 0.3);
  platform.material = platformMat;
  platform.position.y = -0.2;

  playerMeshes = playerIds.map((id, i) => {
    const mesh = MeshBuilder.CreateSphere(`p-${id}`, { diameter: 1 }, s);
    const mat = new StandardMaterial(`mat-${id}`, s);
    mat.diffuseColor = HUMAN_COLORS[i % HUMAN_COLORS.length];
    mesh.material = mat;
    mesh.position.y = 0.5;
    return { id, mesh };
  });

  s.registerBeforeRender(() => {
    if (!logic) return;
    for (const { id, mesh } of playerMeshes) {
      const body = logic.getBroadcast().bodies.find((b) => b.id === id);
      if (!body) {
        mesh.setEnabled(false);
        continue;
      }
      mesh.setEnabled(true);
      mesh.position.x = body.x;
      mesh.position.z = body.y;
      mesh.position.y = 0.5;
      const mat = mesh.material as StandardMaterial;
      const role: Role = body.role;
      mat.diffuseColor = role === 'zombie' ? ZOMBIE_COLOR : HUMAN_COLORS[playerMeshes.findIndex((m) => m.id === id) % HUMAN_COLORS.length];
      // шаркающая походка: зомби слегка покачивается
      mesh.rotation.y = role === 'zombie' ? Math.sin(performance.now() / 120) * 0.35 : 0;
    }
  });
}

function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const pads = navigator.getGamepads();
  const bodies = logic.getBroadcast().bodies;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    const body = bodies[i];
    if (!pad || !body) continue;
    logic.setInput(body.id, pad.axes[0] ?? 0, -(pad.axes[1] ?? 0));
  }
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new ZombieLogic(c.players, c.random);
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
  },
};

export { schema };
export default game;
