"""Le cloud est-il permis ? La clé `cloud` de ~/.claude/reglages-session.json, « Autoriser le cloud » du volet
Réglages (RM-625). Jumelle de `cloudAllowedIn` de hooks/parse.ts.
"""

import json
import os
import sys

FICHIER = "~/.claude/reglages-session.json"
# Le même texte que CLOUD_OFF_WHY de hooks/depart.ts.
RAISON = "le cloud est coupé (volet Réglages, « Autoriser le cloud ») : tout part en local"
# Le code de retour d'un script qui refuse d'écrire un départ cloud.
CODE = 4


def permis(fichier=None):
    """Faux seulement pour `"cloud": false` au premier niveau ; fichier absent ou illisible : vrai."""
    try:
        with open(os.path.expanduser(fichier or FICHIER), encoding="utf-8") as f:
            reglages = json.load(f)
    except (OSError, ValueError):
        return True
    return not (isinstance(reglages, dict) and reglages.get("cloud") is False)


def refuser(script, voie):
    """Dit le refus et la voie du Mac sur l'erreur standard, et rend CODE."""
    print("%s : %s\nVoie du Mac : %s." % (script, RAISON, voie), file=sys.stderr)
    return CODE
