import { growTrees } from './growTrees';

const nursery = growTrees();
const meshes = nursery.forms.flatMap(({ full, simple }) => [full, simple]);
const buffers = [
  ...meshes.flatMap((mesh) => Object.values(mesh).map(({ buffer }) => buffer)),
  ...[...nursery.leaves, ...nursery.flat].map(({ data }) => data.buffer),
];
postMessage(nursery, { transfer: buffers });
