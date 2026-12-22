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
import { TowerLogic } from './logic';
import { schema } from './schema';
import { meta } from './meta';

const MAX_BLOCKS = 40;
const BLOCK_HEIGHT = 0.5;

let logic: TowerLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;
let blockMeshes: Mesh[] = [];
let sliderMesh: Mesh | null = null;

function buildScene(s: Scene): void {
  s.clearColor = new Color4(0.09, 0.11, 0.16, 1);
  new ArcRotateCamera('cam', -Math.PI / 2.6, 1.15, 14, new Vector3(0, 2, 0), s);
  const light = new HemisphericLight('light', new Vector3(0, 1, 0), s);
  light.intensity = 0.95;

  const ground = MeshBuilder.CreateBox('ground', { width: 6, depth: 6, height: 0.2 }, s);
  const groundMat = new StandardMaterial('ground-mat', s);
  groundMat.diffuseColor = new Color3(0.2, 0.23, 0.3);
  ground.material = groundMat;
  ground.position.y = -0.1;

  const mat = new StandardMaterial('block-mat', s);
  mat.diffuseColor = new Color3(0.93, 0.45, 0.2);
  for (let i = 0; i < MAX_BLOCKS; i++) {
    const block = MeshBuilder.CreateBox(`block-${i}`, { width: 1.6, depth: 1.6, height: BLOCK_HEIGHT }, s);
    block.material = mat;
    block.setEnabled(false);
    blockMeshes.push(block);
  }

  sliderMesh = MeshBuilder.CreateBox('slider', { width: 0.2, depth: 1.6, height: 0.3 }, s);
  const sliderMat = new StandardMaterial('slider-mat', s);
  sliderMat.diffuseColor = new Color3(0.95, 0.95, 0.95);
  sliderMesh.material = sliderMat;
  sliderMesh.position.y = 3;

  s.registerBeforeRender(() => {
    if (!logic || !sliderMesh) return;
    const b = logic.getBroadcast();
    sliderMesh.position.x = b.sliderPos * 2;
    let lean = 0;
    for (let i = 0; i < MAX_BLOCKS; i++) {
      const mesh = blockMeshes[i];
      if (i < b.blocks.length) {
        lean += b.blocks[i];
        mesh.setEnabled(true);
        mesh.position.x = lean * 1.6;
        mesh.position.y = i * BLOCK_HEIGHT + BLOCK_HEIGHT / 2;
      } else {
        mesh.setEnabled(false);
      }
    }
  });
}

function pollGamepads(): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads || !logic) return;
  const pad = navigator.getGamepads()[0];
  if (!pad) return;
  const current = logic.getBroadcast().currentPlayer;
  if (current && pad.buttons[0]?.pressed) logic.onInput(current, { kind: 'button', payload: {} });
}

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new TowerLogic(c.players);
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
    blockMeshes = [];
    sliderMesh = null;
  },
};

export { schema };
export default game;
