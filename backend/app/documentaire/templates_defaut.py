"""Contenu de départ proposé au rédacteur, repris des modèles Word UM6P
Hospitals fournis par le service Qualité (voir modeles_word/). Utilisé quand
aucun template n'a été créé en base pour un type de document (un template en
base est toujours prioritaire).

L'en-tête (logo, code, version, page, DMJ) et, pour les procédures, les
tableaux « Historique des modifications », « Validation » et « Documents
associés » sont remplis automatiquement par l'application : le rédacteur
ne saisit que le texte des sections 3 à 7."""

_PROCEDURE = """3) OBJET :
La présente procédure a pour finalité de …

4) CHAMPS D'APPLICATION :
Cette procédure s'applique à …

5) RESPONSABILITÉS :
…

6) RÉFÉRENCES :
-
-
-

7) MÉTHODOLOGIE :
7.1 Sous-titre :
…

7.2 Sous-titre :
…

7.3 Sous-titre :
…
"""

# Le modèle Word protocole / mode opératoire n'a que l'en-tête : page libre.
_PROTOCOLE_MODE_OPERATOIRE = ""

_SIMPLE = ""

DEFAULT_TEMPLATES: dict[str, tuple[str, str]] = {
    # type_document: (nom, contenu)
    "procedure": ("Template procédure", _PROCEDURE),
    "protocole": ("Template protocole / mode opératoire", _PROTOCOLE_MODE_OPERATOIRE),
    "mode_operatoire": ("Template protocole / mode opératoire", _PROTOCOLE_MODE_OPERATOIRE),
    "instruction": ("Template autres documents associés", _SIMPLE),
    "enregistrement": ("Template autres documents associés", _SIMPLE),
    "fiche": ("Template autres documents associés", _SIMPLE),
    "plan": ("Template autres documents associés", _SIMPLE),
    "note_de_service": ("Template autres documents associés", _SIMPLE),
    "politique": ("Document simple avec logo", _SIMPLE),
    "processus": ("Document simple avec logo", _SIMPLE),
    "tableau_de_bord": ("Document simple avec logo", _SIMPLE),
}
