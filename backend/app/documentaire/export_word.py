"""Export Word (.docx) d'un document à partir des modèles officiels
UM6P Hospitals fournis par le service Qualité (dossier modeles_word/) :

- procedure.docx                  : procédures
- protocole_mode_operatoire.docx  : protocoles et modes opératoires
- autres_documents.docx           : tous les autres types (enregistrement,
                                    fiche, instruction, plan, note de service,
                                    politique, processus, tableau de bord)

On part du vrai fichier Word et on ne fait que le remplir : logo, styles,
numérotation automatique des titres et champs « Page x sur y » sont ceux
du modèle."""

import copy
import io
import re
import unicodedata
from datetime import datetime
from pathlib import Path

from docx import Document as WordDocument
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

from app.documentaire import contenu_html
from app.documentaire.schemas import FicheIntervenantOut, FicheOut

MODELES_DIR = Path(__file__).parent / "modeles_word"

TYPES_MODELE_PROTOCOLE = {"protocole", "mode_operatoire"}

DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

# Sections du corps d'une procédure, dans l'ordre des titres du modèle.
# Les sections 1, 2 et 8 sont des tableaux remplis automatiquement.
SECTIONS_PROCEDURE = [
    "historique",
    "validation",
    "objet",
    "champ",
    "responsabilit",
    "reference",
    "methodologie",
    "documents associ",
]
SECTIONS_REDIGEES = {"objet", "champ", "responsabilit", "reference", "methodologie"}
# Anciens intitulés (premiers documents rédigés avant les modèles officiels)
SYNONYMES_SECTIONS = {"domaine": "champ", "deroulement": "methodologie"}


def nom_modele(type_document: str) -> str:
    if type_document == "procedure":
        return "procedure.docx"
    if type_document in TYPES_MODELE_PROTOCOLE:
        return "protocole_mode_operatoire.docx"
    return "autres_documents.docx"


# ---------------------------------------------------------------------
# Utilitaires python-docx
# ---------------------------------------------------------------------

def _date(d: datetime | None) -> str:
    return d.strftime("%d/%m/%Y") if d else ""


def _normaliser(texte: str) -> str:
    sans_accents = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sans_accents).strip().lower()


def _set_paragraph_text(paragraph: Paragraph, texte: str):
    """Remplace le texte en gardant la mise en forme du premier run."""
    runs = paragraph.runs
    if not runs:
        paragraph.add_run(texte)
        return
    runs[0].text = texte
    for run in runs[1:]:
        run._r.getparent().remove(run._r)


def _set_cell_lines(cell, lignes: list[str], italique: bool = False):
    """Une ligne par paragraphe, avec la mise en forme du premier paragraphe."""
    premier = cell.paragraphs[0]
    for p in cell.paragraphs[1:]:
        p._p.getparent().remove(p._p)
    lignes = lignes or [""]
    _set_paragraph_text(premier, lignes[0])
    paragraphes = [premier]
    for ligne in lignes[1:]:
        nouveau = copy.deepcopy(premier._p)
        paragraphes[-1]._p.addnext(nouveau)
        p = Paragraph(nouveau, premier._parent)
        _set_paragraph_text(p, ligne)
        paragraphes.append(p)
    if italique:
        for p in paragraphes:
            for run in p.runs:
                run.italic = True


def _clone_paragraph(proto, texte: str):
    """Nouveau paragraphe avec les propriétés (style, numérotation, espacement)
    du paragraphe modèle et la police de son premier run."""
    p = copy.deepcopy(proto)
    premier_run = proto.find(qn("w:r"))
    rpr = premier_run.find(qn("w:rPr")) if premier_run is not None else None
    for enfant in list(p):
        if enfant.tag != qn("w:pPr"):
            p.remove(enfant)
    if texte:
        r = OxmlElement("w:r")
        if rpr is not None:
            r.append(copy.deepcopy(rpr))
        t = OxmlElement("w:t")
        t.set(qn("xml:space"), "preserve")
        t.text = texte
        r.append(t)
        p.append(r)
    return p


def _remplir_tableau(table: Table, lignes: list[list[str]]):
    """Remplit les lignes de données (après l'en-tête), en ajoutant des
    lignes si nécessaire ; les lignes vides du modèle restent vides."""
    while len(table.rows) - 1 < len(lignes):
        table._tbl.append(copy.deepcopy(table.rows[-1]._tr))
    for i, row in enumerate(table.rows[1:]):
        valeurs = lignes[i] if i < len(lignes) else [""] * len(row.cells)
        for cell, valeur in zip(row.cells, valeurs):
            _set_cell_lines(cell, [valeur])


# ---------------------------------------------------------------------
# En-têtes
# ---------------------------------------------------------------------

def _entete_tableau(doc, fiche_titre: str, code: str, version: str, dmj: datetime | None):
    """Modèles procédure / protocole : tableau logo | titre | code, version, page, DMJ."""
    for section in doc.sections:
        for table in section.header.tables:
            titre_cell = table.rows[0].cells[1]
            _set_paragraph_text(titre_cell.paragraphs[0], fiche_titre)
            for row in table.rows:
                cell = row.cells[-1]
                for p in cell.paragraphs:
                    texte = _normaliser(p.text)
                    if texte.startswith("code"):
                        _set_paragraph_text(p, f"Code : {code}")
                    elif texte.startswith("version"):
                        _set_paragraph_text(p, f"Version : {version}")
                    elif texte.startswith("dmj"):
                        _set_paragraph_text(p, f"DMJ : {_date(dmj)}")
                    # « Page x sur y » : champs Word, laissés tels quels


def _entete_simple(doc, code: str, version: str):
    """Modèle « autres documents » : logo à gauche, « Version : Code » à droite."""
    for section in doc.sections:
        for p in section.header.paragraphs:
            if "version" not in _normaliser(p.text):
                continue
            # Le modèle aligne le texte à droite avec des espaces : on les
            # remplace par un vrai alignement pour que le texte tienne sur la ligne.
            for run in p.runs:
                if not run.text.strip():
                    run._r.getparent().remove(run._r)
            _set_paragraph_text(p, f"Version : {version}    Code : {code}")
            p.alignment = WD_ALIGN_PARAGRAPH.RIGHT


# ---------------------------------------------------------------------
# Corps
# ---------------------------------------------------------------------

def _cle_section(ligne: str) -> str | None:
    """Clé de section si la ligne est un titre de section du modèle
    procédure : « 3) Objet : », « 3. Objet » ou « Objet » (pas « 7.1 … »)."""
    candidat = re.sub(r"^\s*\d\s*(?:\)|\.(?!\d))\s*", "", ligne).strip().rstrip(":").strip()
    if not 0 < len(candidat) <= 40:
        return None
    norm = _normaliser(candidat)
    if norm == "sommaire":
        return "sommaire"
    return next((k for k in SECTIONS_PROCEDURE if norm.startswith(k)), None) or next(
        (v for k, v in SYNONYMES_SECTIONS.items() if norm.startswith(k)), None
    )


def _decouper_sections_html(blocs: list[contenu_html.Bloc]) -> dict[str, list[contenu_html.Bloc]]:
    """Même découpage que _decouper_sections, sur les blocs de l'éditeur riche."""
    sections: dict[str, list[contenu_html.Bloc]] = {}
    courante: str | None = None
    for b in blocs:
        cle = _cle_section(b.texte) if b.kind in ("h2", "h3", "p") else None
        if cle:
            courante = cle
            sections.setdefault(cle, [])
            continue
        if courante is not None:
            sections[courante].append(b)
    if not sections and blocs:
        sections["objet"] = blocs
    return sections


def _decouper_sections(contenu: str) -> dict[str, list[str]]:
    """Répartit le texte rédigé entre les sections du modèle procédure, en
    reconnaissant les titres (« 3) OBJET : », « Objet », …)."""
    sections: dict[str, list[str]] = {}
    courante: str | None = None
    trouve = False
    for ligne in (contenu or "").splitlines():
        cle = _cle_section(ligne)
        if cle:
            courante = cle
            trouve = True
            sections.setdefault(cle, [])
            continue
        if courante is not None:
            sections[courante].append(ligne)
    if not trouve and (contenu or "").strip():
        # Texte libre sans titres : tout va dans « Objet »
        sections["objet"] = contenu.splitlines()
    return sections


def _remplir_procedure(doc, fiche: FicheOut, contenu: str):
    body = doc.element.body
    titres = [p for p in doc.paragraphs if p.style is not None and p.style.name == "Heading 1"]
    tables = doc.tables
    if len(titres) != len(SECTIONS_PROCEDURE) or len(tables) < 3:
        raise RuntimeError("Le modèle Word de procédure ne correspond pas à la structure attendue")

    # 1) Historique des modifications
    _remplir_tableau(
        tables[0], [[_date(h.date), h.motif, h.version] for h in fiche.historique]
    )

    # 2) Validation : lignes Nom / Fonction / Date / Visa, colonnes R / V / A
    colonnes: list[list[FicheIntervenantOut]] = [
        fiche.validation.redacteur,
        fiche.validation.verificateur,
        fiche.validation.approbateur,
    ]
    validation = tables[1]
    for col, intervenants in enumerate(colonnes, start=1):
        _set_cell_lines(validation.rows[1].cells[col], [i.nom for i in intervenants])
        _set_cell_lines(validation.rows[2].cells[col], [i.fonction for i in intervenants])
        _set_cell_lines(validation.rows[3].cells[col], [_date(i.date) for i in intervenants])
        _set_cell_lines(
            validation.rows[4].cells[col],
            ["Signé électroniquement" if i.signe else "" for i in intervenants],
            italique=True,
        )

    # 8) Documents associés
    _remplir_tableau(tables[2], [[a.titre, a.code] for a in fiche.associes])

    # 3) à 7) : texte rédigé (HTML de l'éditeur riche, ou ancien texte brut)
    html = contenu_html.est_html(contenu)
    sections = _decouper_sections_html(contenu_html.parser(contenu)) if html else _decouper_sections(contenu)
    index = {cle: i for i, cle in enumerate(SECTIONS_PROCEDURE)}

    def elements_entre(debut: Paragraph, fin: Paragraph):
        elements = []
        el = debut._p.getnext()
        while el is not None and el is not fin._p:
            elements.append(el)
            el = el.getnext()
        return elements

    # Paragraphes modèles (texte courant, puce, sous-titre numéroté 7.x)
    def premier(elements, style_val):
        for el in elements:
            if el.tag != qn("w:p"):
                continue
            style = el.find(f"{qn('w:pPr')}/{qn('w:pStyle')}")
            val = style.get(qn("w:val")) if style is not None else None
            if (style_val is None and val is None and el.xpath("string(.)").strip()) or (
                style_val is not None and val == style_val
            ):
                return el
        return None

    zone_objet = elements_entre(titres[index["objet"]], titres[index["champ"]])
    zone_refs = elements_entre(titres[index["reference"]], titres[index["methodologie"]])
    zone_methodo = elements_entre(titres[index["methodologie"]], titres[index["documents associ"]])
    proto_texte = premier(zone_objet, None)
    proto_puce = premier(zone_refs, "Paragraphedeliste")
    proto_sous_titre = premier(zone_methodo, "Paragraphedeliste")
    if proto_texte is None:
        proto_texte = OxmlElement("w:p")
    proto_texte = copy.deepcopy(proto_texte)
    proto_puce = copy.deepcopy(proto_puce) if proto_puce is not None else proto_texte
    proto_sous_titre = copy.deepcopy(proto_sous_titre) if proto_sous_titre is not None else proto_texte

    for cle in SECTIONS_REDIGEES:
        titre = titres[index[cle]]
        suivant = titres[index[cle] + 1]
        for el in elements_entre(titre, suivant):
            body.remove(el)

        nouveaux = []
        if html:
            nouveaux = contenu_html.elements_word(
                doc,
                sections.get(cle, []),
                proto_texte=proto_texte,
                proto_puce=proto_puce,
                proto_sous_titre=proto_sous_titre,
                sous_titre_auto=(cle == "methodologie"),
            )
        for ligne in ([] if html else sections.get(cle, [])):
            texte = ligne.strip()
            if not texte:
                continue
            sous_titre = re.match(r"^\d+\.\d+\s*(.*)$", texte)
            puce = re.match(r"^[-•*]\s*(.*)$", texte)
            if cle == "methodologie" and sous_titre:
                # La numérotation 7.x est automatique dans le modèle
                nouveaux.append(_clone_paragraph(proto_sous_titre, sous_titre.group(1)))
            elif puce:
                nouveaux.append(_clone_paragraph(proto_puce, puce.group(1)))
            else:
                nouveaux.append(_clone_paragraph(proto_texte, texte))
        if not nouveaux:
            nouveaux.append(_clone_paragraph(proto_texte, ""))

        ancre = titre._p
        for el in nouveaux:
            ancre.addnext(el)
            ancre = el


def _ajouter_texte(doc, contenu: str, apres: Paragraph | None = None):
    """Corps libre (protocole, autres documents) : un paragraphe par ligne,
    ou les blocs de l'éditeur riche (titres, listes, tableaux…)."""
    if contenu_html.est_html(contenu):
        proto = doc.add_paragraph()
        proto.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        proto.paragraph_format.space_after = Pt(4)
        proto_el = proto._p
        proto_el.getparent().remove(proto_el)
        elements = contenu_html.elements_word(doc, contenu_html.parser(contenu), proto_texte=proto_el)
        body = doc.element.body
        sect = body.find(qn("w:sectPr"))
        ancre = apres._p if apres is not None else None
        for el in elements:
            if ancre is not None:
                ancre.addnext(el)
                ancre = el
            elif sect is not None:
                sect.addprevious(el)
            else:
                body.append(el)
        return

    ancre = apres._p if apres is not None else None
    for ligne in (contenu or "").splitlines():
        texte = ligne.rstrip()
        if not texte.strip() or texte.strip() == "…":
            continue
        p = doc.add_paragraph(texte)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        if ancre is not None:
            ancre.addnext(p._p)
            ancre = p._p


# ---------------------------------------------------------------------
# Point d'entrée
# ---------------------------------------------------------------------

def generer_docx(
    *,
    type_document: str,
    titre: str,
    code: str,
    version: str,
    dmj: datetime | None,
    contenu: str | None,
    fiche: FicheOut | None = None,
) -> bytes:
    doc = WordDocument(str(MODELES_DIR / nom_modele(type_document)))

    if type_document == "procedure":
        _entete_tableau(doc, titre, code, version, dmj)
        _remplir_procedure(doc, fiche, contenu or "")
    elif type_document in TYPES_MODELE_PROTOCOLE:
        _entete_tableau(doc, titre, code, version, dmj)
        _ajouter_texte(doc, contenu or "")
    else:
        _entete_simple(doc, code, version)
        # Le premier paragraphe du modèle (« Enregistrement/ Fiche… ») est le titre
        titre_p = next((p for p in doc.paragraphs if p.text.strip()), None)
        if titre_p is not None:
            _set_paragraph_text(titre_p, titre)
        _ajouter_texte(doc, contenu or "", apres=titre_p)

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def nom_fichier(code: str, titre: str) -> str:
    base = f"{code} - {titre}"
    base = re.sub(r'[\\/:*?"<>|\r\n]+', " ", base).strip()
    return f"{base[:120]}.docx"
