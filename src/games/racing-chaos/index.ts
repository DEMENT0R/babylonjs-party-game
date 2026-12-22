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
import { RacingLogic } from './logic';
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
const RING_RADIUS = 10;

let logic: RacingLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let racerMeshes: Array<{ id: string; mesh: Mesh }> = [];

function buildScene(s: Scene, playerIds: string[]): void {
  s.clearColor = new Color4(0.08, 0.07, 0.12, 1);
  new ArcRotateCamera('cam', -Math.PI / 2, 1.35, 26, new Vector3(0, 0.5, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const track = MeshBuilder.CreateTorus('track', { diameter: RING_RADIUS * 2, thickness: 0.8, tessellation: 96 }, s);
  const trackMat = new StandardMaterial('track-mat', s);
  trackMat.diffuseColor = new Color3(0.25, 0.25, 0.32);
  track.material = trackMat;
  track.rotation.x = Math.PI / 2;
  track.position.y = 0.2;

  racerMeshes = playerIds.map((id, i) => {
    const mesh = MeshBuilder.CreateSphere(`r-${id}`, { diameter: 0.8 }, s);
    const mat = new StandardMaterial(`mat-${id}`, s);
    mat.diffuseColor = PALETTE[i % PALETTE.length];
    mesh.material = mat;
    mesh.position.y = 0.8;
    return { id, mesh };
  });

  s.registerBeforeRender(() => {
    if (!logic) return;
    const b = logic.getBroadcast();
    for (const { id, mesh } of racerMeshes) {
      const r = b.racers.find((x) => x.id === id);
      if (!r) {
        mesh.setEnabled(false);
        continue;
      }
      mesh.setEnabled(true);
      const angle = (r.s / b.trackLength) * Math.PI * 2;
      mesh.position.x = Math.cos(angle) * RING_RADIUS;
      mesh.position.z = Math.sin(angle) * RING_RADIUS;
    }
  });
}

function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const pads = navigator.getGamepads();
  const racers = logic.getBroadcast().racers;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    const r = racers[i];
    if (!pad || !r) continue;
    if (pad.buttons[0]?.pressed) logic.useItem(r.id);
  }
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new RacingLogic(c.players, c.random);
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
    racerMeshes = [];
  },
};

export { schema };
export default game;
