"""Contenu rédigé dans l'éditeur riche (HTML) → blocs → paragraphes et
tableaux Word.

L'éditeur produit un HTML simple : p, h2, h3, ul/ol > li, table > tr > th/td,
strong/b, em/i, u, br, et l'alignement via style="text-align: …".
Les anciens documents (texte brut) ne passent pas par ce module."""

import copy
import re
from dataclasses import dataclass, field

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from lxml import html as lxml_html


@dataclass
class Run:
    texte: str
    gras: bool = False
    italique: bool = False
    souligne: bool = False
    saut: bool = False  # <br>


@dataclass
class Bloc:
    kind: str  # "p" | "h2" | "h3" | "li" | "table"
    runs: list[Run] = field(default_factory=list)
    align: str | None = None
    ordonne: bool = False
    niveau: int = 0
    lignes: list[list[list["Bloc"]]] = field(default_factory=list)  # table : lignes > cellules > blocs
    entete: list[bool] = field(default_factory=list)  # table : ligne d'en-tête ?

    @property
    def texte(self) -> str:
        return "".join("\n" if r.saut else r.texte for r in self.runs).strip()


def est_html(contenu: str | None) -> bool:
    return bool(contenu) and contenu.lstrip().startswith("<")


def _align(el) -> str | None:
    m = re.search(r"text-align:\s*(left|center|right|justify)", el.get("style") or "")
    return m.group(1) if m else None


def _runs(el, gras=False, italique=False, souligne=False) -> list[Run]:
    """Texte et mise en forme d'un élément (récursif sur les balises inline)."""
    runs: list[Run] = []
    if el.text:
        runs.append(Run(el.text, gras, italique, souligne))
    for enfant in el:
        tag = enfant.tag if isinstance(enfant.tag, str) else ""
        if tag == "br":
            runs.append(Run("", saut=True))
        elif tag in ("p", "div", "h1", "h2", "h3", "h4"):
            if runs:
                runs.append(Run("", saut=True))
            runs.extend(_runs(enfant, gras, italique, souligne))
        else:
            runs.extend(
                _runs(
                    enfant,
                    gras or tag in ("strong", "b") or tag in ("th",),
                    italique or tag in ("em", "i"),
                    souligne or tag == "u",
                )
            )
        if enfant.tail:
            runs.append(Run(enfant.tail, gras, italique, souligne))
    return runs


def _blocs_de(el, niveau_liste=0) -> list[Bloc]:
    blocs: list[Bloc] = []
    for enfant in el:
        tag = enfant.tag if isinstance(enfant.tag, str) else ""
        if tag in ("p", "div"):
            blocs.append(Bloc("p", _runs(enfant), _align(enfant)))
        elif tag in ("h1", "h2"):
            blocs.append(Bloc("h2", _runs(enfant), _align(enfant)))
        elif tag in ("h3", "h4", "h5", "h6"):
            blocs.append(Bloc("h3", _runs(enfant), _align(enfant)))
        elif tag in ("ul", "ol"):
            for li in enfant:
                if not isinstance(li.tag, str) or li.tag != "li":
                    continue
                # Texte du <li> (hors sous-listes), puis sous-listes
                copie = copy.deepcopy(li)
                for sous in [c for c in copie if isinstance(c.tag, str) and c.tag in ("ul", "ol")]:
                    copie.remove(sous)
                blocs.append(Bloc("li", _runs(copie), ordonne=(tag == "ol"), niveau=niveau_liste))
                for sous in [c for c in li if isinstance(c.tag, str) and c.tag in ("ul", "ol")]:
                    wrapper = lxml_html.Element("div")
                    wrapper.append(copy.deepcopy(sous))
                    blocs.extend(_blocs_de(wrapper, niveau_liste + 1))
        elif tag == "table":
            lignes, entete = [], []
            for tr in enfant.iter("tr"):
                cellules = []
                est_entete = True
                for cell in tr:
                    if not isinstance(cell.tag, str) or cell.tag not in ("td", "th"):
                        continue
                    est_entete = est_entete and cell.tag == "th"
                    contenu = _blocs_de(cell)
                    if not contenu:
                        contenu = [Bloc("p", _runs(cell))]
                    cellules.append(contenu)
                if cellules:
                    lignes.append(cellules)
                    entete.append(est_entete)
            if lignes:
                blocs.append(Bloc("table", lignes=lignes, entete=entete))
        elif tag in ("blockquote", "section", "article"):
            blocs.extend(_blocs_de(enfant, niveau_liste))
        elif tag:
            r = _runs(enfant)
            if any(x.texte.strip() for x in r):
                blocs.append(Bloc("p", r))
    return blocs


def parser(contenu: str) -> list[Bloc]:
    racine = lxml_html.fragment_fromstring(contenu, create_parent="div")
    return _blocs_de(racine)


# ---------------------------------------------------------------------
# Écriture Word
# ---------------------------------------------------------------------

ALIGNEMENTS = {
    "left": WD_ALIGN_PARAGRAPH.LEFT,
    "center": WD_ALIGN_PARAGRAPH.CENTER,
    "right": WD_ALIGN_PARAGRAPH.RIGHT,
    "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
}


def paragraphe(proto, bloc: Bloc, *, gras_force=False, prefixe: str = ""):
    """Nouveau w:p : propriétés du paragraphe modèle + runs mis en forme."""
    p = copy.deepcopy(proto)
    premier_run = proto.find(qn("w:r"))
    rpr_proto = premier_run.find(qn("w:rPr")) if premier_run is not None else None
    for enfant in list(p):
        if enfant.tag != qn("w:pPr"):
            p.remove(enfant)

    if bloc.align in ALIGNEMENTS:
        ppr = p.find(qn("w:pPr"))
        if ppr is None:
            ppr = OxmlElement("w:pPr")
            p.insert(0, ppr)
        for jc in ppr.findall(qn("w:jc")):
            ppr.remove(jc)
        jc = OxmlElement("w:jc")
        jc.set(qn("w:val"), {"left": "left", "center": "center", "right": "right", "justify": "both"}[bloc.align])
        ppr.append(jc)

    runs = list(bloc.runs)
    if prefixe:
        runs.insert(0, Run(prefixe))
    # espaces superflus en début / fin de paragraphe
    while runs and not runs[0].saut and not runs[0].texte.strip():
        runs.pop(0)
    if runs and not runs[0].saut:
        runs[0] = Run(runs[0].texte.lstrip(), runs[0].gras, runs[0].italique, runs[0].souligne)

    for run in runs:
        r = OxmlElement("w:r")
        rpr = copy.deepcopy(rpr_proto) if rpr_proto is not None else OxmlElement("w:rPr")
        for nom, actif in (("w:b", run.gras or gras_force), ("w:i", run.italique), ("w:u", run.souligne)):
            for ancien in rpr.findall(qn(nom)):
                rpr.remove(ancien)
            if actif:
                el = OxmlElement(nom)
                if nom == "w:u":
                    el.set(qn("w:val"), "single")
                rpr.append(el)
        if len(rpr):
            r.append(rpr)
        if run.saut:
            r.append(OxmlElement("w:br"))
        else:
            t = OxmlElement("w:t")
            t.set(qn("xml:space"), "preserve")
            t.text = run.texte
            r.append(t)
        p.append(r)
    return p


def tableau(doc, bloc: Bloc, proto_cellule):
    """Tableau Word (bordures simples, ligne d'en-tête en gras et grisée)."""
    nb_cols = max(len(l) for l in bloc.lignes)
    t = doc.add_table(rows=len(bloc.lignes), cols=nb_cols)
    try:
        t.style = doc.styles["Table Grid"]
    except KeyError:
        pass
    # Bordures explicites (le style n'existe pas forcément dans le modèle)
    tblPr = t._tbl.tblPr
    bords = OxmlElement("w:tblBorders")
    for cote in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{cote}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "4")
        el.set(qn("w:color"), "000000")
        bords.append(el)
    tblPr.append(bords)
    largeur = OxmlElement("w:tblW")
    largeur.set(qn("w:w"), "5000")
    largeur.set(qn("w:type"), "pct")
    for ancien in tblPr.findall(qn("w:tblW")):
        tblPr.remove(ancien)
    tblPr.append(largeur)

    for i, ligne in enumerate(bloc.lignes):
        entete = bloc.entete[i] if i < len(bloc.entete) else False
        for j in range(nb_cols):
            cell = t.rows[i].cells[j]
            tc = cell._tc
            for p in list(tc.findall(qn("w:p"))):
                tc.remove(p)
            if entete:
                tcPr = tc.get_or_add_tcPr()
                shd = OxmlElement("w:shd")
                shd.set(qn("w:val"), "clear")
                shd.set(qn("w:color"), "auto")
                shd.set(qn("w:fill"), "F3F4F6")
                tcPr.append(shd)
            blocs = ligne[j] if j < len(ligne) else []
            ecrits = False
            for b in blocs:
                if b.kind == "table":
                    continue  # tableaux imbriqués non gérés
                prefixe = "• " if b.kind == "li" and not b.ordonne else ""
                if entete and b.align is None:
                    b = Bloc(b.kind, b.runs, "center", b.ordonne, b.niveau)
                tc.append(paragraphe(proto_cellule, b, gras_force=entete or b.kind in ("h2", "h3"), prefixe=prefixe))
                ecrits = True
            if not ecrits:
                tc.append(OxmlElement("w:p"))
    return t._tbl


def elements_word(doc, blocs: list[Bloc], *, proto_texte, proto_puce=None, proto_titre=None, proto_sous_titre=None,
                  sous_titre_auto=False):
    """Liste d'éléments XML (w:p / w:tbl) à insérer dans le corps.

    - sous_titre_auto : les « 7.1 … » / titres h3 utilisent le paragraphe
      modèle numéroté (la numérotation est automatique dans Word)."""
    puce_native = proto_puce is not None  # le modèle a un paragraphe à puce
    proto_puce = proto_puce if proto_puce is not None else proto_texte
    proto_cellule = copy.deepcopy(proto_texte)
    # Dans les cellules : pas de retrait ni d'espacement hérités du corps
    ppr = proto_cellule.find(qn("w:pPr"))
    if ppr is not None:
        for tag in ("w:ind", "w:numPr", "w:spacing"):
            for el in ppr.findall(qn(tag)):
                ppr.remove(el)

    sortie = []
    compteurs: dict[int, int] = {}
    for b in blocs:
        if b.kind != "li" or not b.ordonne:
            compteurs = {} if b.kind != "li" else compteurs
        if b.kind == "table":
            sortie.append(tableau(doc, b, proto_cellule))
            sortie.append(paragraphe(proto_cellule, Bloc("p", [])))  # espace après le tableau
            continue
        if not b.texte and b.kind != "p":
            continue
        if b.kind == "p" and not b.texte:
            continue
        if b.kind in ("h2", "h3"):
            m = re.match(r"^\s*\d+\.\d+\s*(.*)$", b.texte)
            if sous_titre_auto and proto_sous_titre is not None and (b.kind == "h3" or m):
                runs = [Run(m.group(1))] if m else b.runs
                sortie.append(paragraphe(proto_sous_titre, Bloc("p", runs, b.align)))
            else:
                sortie.append(paragraphe(proto_titre if proto_titre is not None else proto_texte, b, gras_force=True))
        elif b.kind == "li":
            if b.ordonne:
                compteurs[b.niveau] = compteurs.get(b.niveau, 0) + 1
                for n in [k for k in compteurs if k > b.niveau]:
                    del compteurs[n]
                sortie.append(paragraphe(proto_texte, b, prefixe="    " * b.niveau + f"{compteurs[b.niveau]}. "))
            else:
                if b.niveau == 0:
                    sortie.append(paragraphe(proto_puce, b, prefixe="" if puce_native else "•  "))
                else:
                    sortie.append(paragraphe(proto_texte, b, prefixe="    " * b.niveau + "◦ "))
        else:
            m = re.match(r"^\s*\d+\.\d+\s+(.*)$", b.texte)
            if sous_titre_auto and proto_sous_titre is not None and m and len(b.texte) <= 80:
                sortie.append(paragraphe(proto_sous_titre, Bloc("p", [Run(m.group(1))], b.align)))
            else:
                sortie.append(paragraphe(proto_texte, b))
    return sortie
