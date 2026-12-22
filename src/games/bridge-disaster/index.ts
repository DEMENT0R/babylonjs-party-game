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
import { BridgeLogic } from './logic';
import { schema } from './schema';
import { meta } from './meta';

const MAX_SECTIONS = 20;

let logic: BridgeLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let sectionMeshes: Mesh[] = [];
let mannequin: Mesh | null = null;

function buildScene(s: Scene): void {
  s.clearColor = new Color4(0.08, 0.1, 0.14, 1);
  new ArcRotateCamera('cam', -Math.PI / 2.4, 1.2, 18, new Vector3(0, 1.5, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const ground = MeshBuilder.CreateBox('ground', { width: 22, depth: 4, height: 0.2 }, s);
  const groundMat = new StandardMaterial('ground-mat', s);
  groundMat.diffuseColor = new Color3(0.2, 0.23, 0.3);
  ground.material = groundMat;
  ground.position.y = -0.1;

  const mat = new StandardMaterial('section-mat', s);
  mat.diffuseColor = new Color3(0.55, 0.4, 0.25);
  for (let i = 0; i < MAX_SECTIONS; i++) {
    const sec = MeshBuilder.CreateBox(`sec-${i}`, { width: 1.2, depth: 3, height: 0.25 }, s);
    sec.material = mat;
    sec.setEnabled(false);
    sectionMeshes.push(sec);
  }

  mannequin = MeshBuilder.CreateSphere('mannequin', { diameter: 0.8 }, s);
  const mm = new StandardMaterial('mannequin-mat', s);
  mm.diffuseColor = new Color3(0.9, 0.79, 0.24);
  mannequin.material = mm;
  mannequin.setEnabled(false);

  s.registerBeforeRender(() => {
    if (!logic) return;
    const b = logic.getBroadcast();
    for (let i = 0; i < MAX_SECTIONS; i++) {
      const mesh = sectionMeshes[i];
      if (i < b.sections) {
        mesh.setEnabled(true);
        mesh.position.x = (i - (b.sections - 1) / 2) * 1.2;
        mesh.position.y = 0.2;
      } else {
        mesh.setEnabled(false);
      }
    }
    // наклон моста визуально по lean
    for (let i = 0; i < b.sections; i++) {
      sectionMeshes[i].position.y = 0.2 + (i / Math.max(1, b.sections)) * b.lean * 1.5;
    }
    if (b.testResult && mannequin) {
      mannequin.setEnabled(true);
      mannequin.position.y = b.testResult === 'pass' ? 0.6 : -2;
    }
  });
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new BridgeLogic(c.players);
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
    sectionMeshes = [];
    mannequin = null;
  },
};

export { schema };
export default game;
