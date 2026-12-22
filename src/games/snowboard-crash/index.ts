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
import { SnowboardLogic } from './logic';
import { schema } from './schema';
import { meta } from './meta';

const RIDER_COLOR = new Color3(0.93, 0.45, 0.2);
const SNOWMAN_COLOR = new Color3(0.95, 0.95, 0.95);

let logic: SnowboardLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let riderMesh: Mesh | null = null;
let obstacleMeshes: Mesh[] = [];

function buildScene(s: Scene): void {
  s.clearColor = new Color4(0.55, 0.7, 0.85, 1);
  new ArcRotateCamera('cam', -Math.PI / 2, 1.3, 40, new Vector3(0, 2, -20), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const slope = MeshBuilder.CreateBox('slope', { width: 12, depth: 60, height: 0.4 }, s);
  const slopeMat = new StandardMaterial('slope-mat', s);
  slopeMat.diffuseColor = new Color3(0.92, 0.94, 0.98);
  slope.material = slopeMat;
  slope.position.set(0, -0.2, -30);
  slope.rotation.x = -0.06;

  riderMesh = MeshBuilder.CreateSphere('rider', { diameter: 0.9 }, s);
  const riderMat = new StandardMaterial('rider-mat', s);
  riderMat.diffuseColor = RIDER_COLOR;
  riderMesh.material = riderMat;
  riderMesh.position.y = 0.6;

  s.registerBeforeRender(() => {
    if (!logic || !riderMesh) return;
    const b = logic.getBroadcast();
    if (b.rider) {
      riderMesh.setEnabled(true);
      riderMesh.position.x = b.rider.x;
      riderMesh.position.z = -b.rider.distance;
      riderMesh.position.y = b.rider.jumping ? 2.2 : 0.6;
    } else {
      riderMesh.setEnabled(false);
    }
    for (const [i, mesh] of obstacleMeshes.entries()) {
      const o = b.obstacles[i];
      if (o) {
        mesh.setEnabled(true);
        mesh.position.x = o.x;
        mesh.position.z = -o.distance;
      }
    }
  });

  obstacleMeshes = [];
  for (let i = 0; i < 10; i++) {
    const snow = MeshBuilder.CreateSphere(`snow-${i}`, { diameter: 0.8 }, s);
    const m = new StandardMaterial(`snow-mat-${i}`, s);
    m.diffuseColor = SNOWMAN_COLOR;
    snow.material = m;
    snow.position.y = 0.4;
    obstacleMeshes.push(snow);
  }
}

function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const riderId = logic.riderId;
  if (!riderId) return;
  const pad = navigator.getGamepads()[0];
  if (!pad) return;
  logic.onInput(riderId, { kind: 'gamepad', payload: { x: pad.axes[0] ?? 0 } });
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new SnowboardLogic(c.players, c.random);
    const scene = c.createScene();
    buildScene(scene);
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
    riderMesh = null;
    obstacleMeshes = [];
  },
};

export { schema };
export default game;
