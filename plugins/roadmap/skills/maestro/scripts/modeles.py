#!/usr/bin/env python3
"""La version de chaque famille de modèles des sessions lancées, source unique côté Maestro.

Au prochain modèle : changer VERSIONS ici et MODEL_VERSIONS de hooks/parse.ts (sa jumelle), puis
`python3 tools/jumelles_cas.py`, et les deux tests à littéraux (`test_modeles.py`, `tests/optimiseur.test.ts`).

Python 3.9 et plus, bibliothèque standard seulement.
"""

VERSIONS = {"opus": "5.6", "sonnet": "5.6"}
IDS = {famille: "claude-%s-%s" % (famille, v.replace(".", "-")) for famille, v in VERSIONS.items()}
NOMS = {famille: "%s %s" % (famille.capitalize(), v) for famille, v in VERSIONS.items()}
