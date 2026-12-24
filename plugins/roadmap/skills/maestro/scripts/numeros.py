#!/usr/bin/env python3
"""Les numéros de task des scripts de Maestro (#813) : nus (`815`) ou préfixés par le projet (`RM-815`).

Une seule grammaire, celle de `audit.py` (importée, jamais recopiée). Au-dedans, la clé d'une task reste son numéro en
chaîne (« 815 ») : `lire_ligne` et les lecteurs de ligne rendent `id:RM-815` comme `815`. Ce que les scripts ÉCRIVENT
pour nommer une task passe par `etiquette(numero, prefixe)` : `RM-815` avec un préfixe déclaré, `#815` sans.

Python 3.9 et plus, bibliothèque standard seulement."""

import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "..", "audit", "scripts"))
import audit  # noqa: E402

ref_tache, numero_local, etiquette, valeur_id = audit.ref_tache, audit.numero_local, audit.etiquette, audit.valeur_id
prefixe_du_projet = audit.prefixe_du_projet
# Le morceau de regex qui précède un numéro : un préfixe de projet facultatif.
PRE = r"(?:[A-Z]{2,4}-)?"


def numero(texte):
    """Le numéro (« 815 ») d'une référence nue ou préfixée (`#815`, `id:RM-815`), le texte tel quel sinon (« - », vide)."""
    ref = ref_tache(texte)
    return ref[1] if ref else texte


class NumeroEtranger(ValueError):
    """La référence porte le préfixe d'un autre projet."""


def refuser_etranger(lu, n, prefixe):
    """NumeroEtranger si `lu`, le préfixe lu devant le numéro `n` (ou None), n'est pas `prefixe`, celui du projet
    (RM-829) : `AB-820` n'est pas la 820 d'un projet RM. Sans préfixe déclaré, tout passe (lecture tolérante, #813)."""
    if lu and prefixe and lu != prefixe:
        raise NumeroEtranger("%s est une task d'un autre projet, celui-ci numérote en %s" % (etiquette(n, lu), prefixe))


def numero_du_projet(texte, prefixe):
    """`numero(texte)`, mais NumeroEtranger, qui le dit, quand la référence est celle d'un autre projet."""
    ref = ref_tache(texte)
    if ref:
        refuser_etranger(ref[0], ref[1], prefixe)
    return numero(texte)


def normaliser_champs(cles, prefixe=None):
    """Les champs `id`, `parent` et `après` d'une ligne lue, ramenés à des numéros (`RM-12,13` → `12,13`)."""
    def local(x):  # RM-840 : une référence d'un autre projet que `prefixe` reste telle quelle (« AB-12 »)
        try:
            return numero_du_projet(x, prefixe)
        except NumeroEtranger:
            return x
    for k in ("id", "parent", "après"):
        if cles.get(k):
            cles[k] = ",".join(local(x.strip()) for x in cles[k].split(","))
    return cles
