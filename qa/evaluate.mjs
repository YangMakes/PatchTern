import groups from './queries.json' with { type: 'json' }
import { intent } from '../docs/core/intent.js'
let correct = 0,
  total = 0
const lang = { zh: [0, 0], en: [0, 0] }
for (const [goal, questions] of Object.entries(groups)) {
  for (const q of questions) {
    const name = /[\u3400-\u9fff]/.test(q) ? 'zh' : 'en'
    const predicted = intent(q)
    total++
    lang[name][1]++
    if (goal === predicted) {
      correct++
      lang[name][0]++
    } else console.log(goal, predicted, q)
  }
}
console.log({ correct, total, lang })
