import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';

const OUT = 'public/models/props.gspl';

/** Blender portabel di `.tools`, atau letak lain lewat variabel `BLENDER`. */
const blender = process.env.BLENDER ?? globSync('.tools/blender-*/blender{,.exe}')[0];
if (!blender)
  throw new Error('Blender tidak ditemukan. Ekstrak versi portabelnya ke .tools atau isi variabel BLENDER.');

const args = ['--background', '--factory-startup', '--python-exit-code', '1'];
const made = spawnSync(blender, [...args, '--python', 'scripts/models/build.py', '--', OUT], {
  stdio: ['ignore', 'inherit', 'inherit'],
});
if (made.status !== 0) throw new Error('Model gagal dibuat.');
