// Node lit les modules du plugin : ils s'importent sans extension (`./lecture`), comme les lit le moteur de Claude Code.
// Chargé avant `methode.mjs` par `--import` (RM-911).
import { registerHooks } from 'node:module'

registerHooks({ resolve: (name, context, next) => next(/^\.\.?\/[^.]+$/.test(name) ? `${name}.ts` : name, context) })
