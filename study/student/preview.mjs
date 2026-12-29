import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import { studentNumber } from './id.mjs'

const args = process.argv.slice(2)
if (!args.length) args.push('student_03_man')
const numbers = args.map(studentNumber)
const output = args.length === 1 ? args[0] : 'students_' + numbers.join('_')
const ids = args.length === 1 && args[0].endsWith('_man') ? ['man-student-base', args[0]] : args
const names = ids.map(id => id === 'man-student-base' ? 'Основа' : id)
const lineup = ids.length > 4
const labels = lineup ? numbers : names
const groups = lineup ? [numbers.slice(0, Math.ceil(ids.length/2)),numbers.slice(Math.ceil(ids.length/2))]
  .map(group => group[0] + '–' + group.at(-1)) : ids.length > 2 ? ['Двое'] : []
const base = 'private/characters/humanoit/'
const data = key => readFileSync(base + key + '-balanced.glb').toString('base64')
const bundle = await build({ configFile: false, publicDir: false, build: {
  write: false, rollupOptions: { input: 'study/student/viewer.js' },
} })
const code = bundle.output[0].code.replaceAll('</script', '<\\/script')
writeFileSync(base + output + '.html', `<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${names.join(' · ')} · ${ids.length === 1 ? 'Примерка' : 'Сравнение школьников'}</title>
<style>
body{margin:0;background:radial-gradient(ellipse at 50% 35%,#5b6572,#1c2331);color:white;font:15px system-ui;overflow:hidden}
canvas{touch-action:none}
nav,p{position:fixed;left:50%;transform:translateX(-50%);border-radius:30px;background:#151b25e6;padding:5px;white-space:nowrap;box-shadow:0 0 0 1px #ffffff33}
nav:first-of-type{top:2%}nav:last-of-type{bottom:2%}p{top:42%;padding:12px 20px}
button{font:inherit;color:inherit;background:transparent;border:0;padding:9px 16px;border-radius:22px;cursor:pointer}
button:hover{background:#ffffff20}button[aria-pressed=true]{background:#ffda9f;color:#251d13}
@media(max-width:730px){nav{width:max-content;max-width:94vw;white-space:normal;text-align:center}button{font-size:13px;padding:8px 7px}}
</style><body><p>Загружаем модели…</p>
<nav hidden aria-label="Модели">${[...labels,...groups,'Вместе'].map(name => '<button>' + name + '</button>').join('')}</nav>
<nav hidden aria-label="Ракурс и движение"><button>Портрет</button><button>В полный рост</button><button>Танец</button></nav>
<!-- ${readFileSync('public/three-LICENSE.txt', 'utf8')} -->
${ids.map(key => '<script type="application/octet-stream">' + data(key) + '</script>').join('\n')}
<script type="module">${code}</script></body></html>`)
