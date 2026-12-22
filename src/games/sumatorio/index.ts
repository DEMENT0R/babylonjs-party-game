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
import { SumatorioLogic } from './logic';
import { schema } from './schema';
import { meta } from './meta';

const PALETTE = [
  new Color3(0.93, 0.45, 0.2),
  new Color3(0.31, 0.78, 0.47),
  new Color3(0.3, 0.56, 0.94),
  new Color3(0.9, 0.79, 0.24),
  new Color3(0.71, 0.36, 0.89),
  new Color3(0.95, 0.42, 0.56),
  new Color3(0.28, 0.85, 0.85),
  new Color3(0.62, 0.68, 0.32),
];

let logic: SumatorioLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let playerMeshes: Array<{ id: string; mesh: Mesh }> = [];
let ring: Mesh | null = null;

function buildScene(s: Scene, playerIds: string[]): void {
  s.clearColor = new Color4(0.05, 0.07, 0.11, 1);
  new ArcRotateCamera('cam', -Math.PI / 2, 1.1, 22, new Vector3(0, 0.5, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const platform = MeshBuilder.CreateCylinder('platform', { diameter: 14, height: 0.4, tessellation: 64 }, s);
  const platformMat = new StandardMaterial('plat-mat', s);
  platformMat.diffuseColor = new Color3(0.2, 0.23, 0.3);
  platform.material = platformMat;
  platform.position.y = -0.2;

  ring = MeshBuilder.CreateTorus('ring', { diameter: 1, thickness: 0.12, tessellation: 64 }, s);
  const ringMat = new StandardMaterial('ring-mat', s);
  ringMat.diffuseColor = new Color3(0.98, 0.55, 0.2);
  ringMat.emissiveColor = new Color3(0.4, 0.16, 0.03);
  ring.material = ringMat;
  ring.position.y = 0.3;
  ring.rotation.x = Math.PI / 2;

  playerMeshes = playerIds.map((id, i) => {
    const mesh = MeshBuilder.CreateSphere(`p-${id}`, { diameter: 1 }, s);
    const mat = new StandardMaterial(`mat-${id}`, s);
    mat.diffuseColor = PALETTE[i % PALETTE.length];
    mesh.material = mat;
    mesh.position.y = 0.5;
    return { id, mesh };
  });

  s.registerBeforeRender(() => {
    if (!logic || !ring) return;
    const radius = logic.currentRingRadius * 2;
    ring.scaling = new Vector3(radius, radius, radius);
    for (const { id, mesh } of playerMeshes) {
      const body = logic.bodiesSnapshot.find((b) => b.id === id);
      if (!body || !body.alive) {
        mesh.setEnabled(false);
        continue;
      }
      mesh.setEnabled(true);
      mesh.position.x = body.x;
      mesh.position.z = body.y;
      mesh.position.y = 0.5;
    }
  });
}

/** Геймпад на хосте — бонус в режиме «ПК + ТВ» (§3.4). */
function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const pads = navigator.getGamepads();
  const bodies = logic.bodiesSnapshot;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    const body = bodies[i];
    if (!pad || !body) continue;
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    logic.setInput(body.id, x, -y);
  }
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new SumatorioLogic(c.players, c.random);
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
    playerMeshes = [];
    ring = null;
    logic = null;
    ctx = null;
  },
};

export { schema };
export default game;
