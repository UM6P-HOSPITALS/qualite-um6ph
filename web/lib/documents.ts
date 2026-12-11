// Référentiels du module « Gestion documentaire », partagés par les pages.

export const NATURES = [
  { value: "creation", label: "Création" },
  { value: "modification", label: "Modification" },
  { value: "retrait", label: "Retrait" },
];

// Documents « principaux » et documents associés à une procédure
export const TYPES_PRINCIPAUX = [
  { value: "politique", label: "Politique" },
  { value: "processus", label: "Processus" },
  { value: "tableau_de_bord", label: "Tableau de bord" },
  { value: "procedure", label: "Procédure" },
];

export const TYPES_ASSOCIES = [
  { value: "enregistrement", label: "Enregistrement" },
  { value: "instruction", label: "Instruction" },
  { value: "mode_operatoire", label: "Mode opératoire" },
  { value: "protocole", label: "Protocole" },
  { value: "note_de_service", label: "Note de service" },
  { value: "fiche", label: "Fiche" },
  { value: "plan", label: "Plan" },
];

export const TYPES_DOCUMENT = [...TYPES_PRINCIPAUX, ...TYPES_ASSOCIES];

export function typeLabel(value: string): string {
  return TYPES_DOCUMENT.find((t) => t.value === value)?.label ?? value;
}

export function natureLabel(value: string): string {
  return NATURES.find((n) => n.value === value)?.label ?? value;
}

const STATUTS: Record<string, string> = {
  en_attente_qualite: "En attente du service Qualité",
  en_attente_examen: "En attente du responsable de service",
  rejetee: "Rejetée",
  en_cours_redaction: "En cours de rédaction",
  en_revue_qualite: "En vérification par le service Qualité",
  en_cours_verification: "En cours de vérification",
  verification_validee: "Vérification validée — à soumettre pour signature",
  en_signature: "En cours de signature (document figé)",
  verifie: "Vérifié",
  en_attente_validation: "En attente d'approbation",
  valide: "Approuvé",
  diffuse: "Diffusé",
  obsolete: "Obsolète",
  a_reviser: "À réviser",
};

export function statutLabel(value: string): string {
  return STATUTS[value] ?? value;
}

// Types qui utilisent le modèle Word avec en-tête en tableau (logo | titre |
// code, version, page, DMJ). Les autres utilisent le modèle « autres
// documents » : logo à gauche, « Version : Code » à droite.
export const TYPES_ENTETE_TABLEAU = ["procedure", "protocole", "mode_operatoire"];

// En-tête et tableaux des modèles Word, calculés par le serveur
// (GET /documents/{id}/fiche) — identiques à l'export Word.
export interface FicheIntervenant {
  nom: string;
  fonction: string;
  date: string | null;
  signe: boolean;
}

export interface Fiche {
  titre: string;
  code: string;
  version: string;
  dmj: string | null;
  historique: { date: string | null; motif: string; version: string }[];
  validation: {
    redacteur: FicheIntervenant[];
    verificateur: FicheIntervenant[];
    approbateur: FicheIntervenant[];
  };
  associes: { type_document: string; intitule: string; titre: string; code: string }[];
}

export function formatDate(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleDateString("fr-FR") : "";
}

export interface DocumentAssocie {
  type_document: string;
  intitule: string;
  contenu: string;
}

export interface DocumentDetail {
  id: number;
  intitule: string;
  type_document: string;
  statut: string;
  contenu: string | null;
  service_nom: string | null;
  verrouille: boolean;
  bloque: boolean;
  motif_blocage: string | null;
  version: number;
  date_diffusion: string | null;
  documents_associes: DocumentAssocie[];
  services_diffusion: number[];
  mon_email: string;
  mes_roles: string[];
  mes_signatures: string[];
  redacteurs_ont_signe: boolean;
  approbation_attendue: boolean;
  is_qualite: boolean;
  is_approbateur: boolean;
  redacteurs: string[];
  verificateurs: string[];
  verificateurs_ok: string[];
}

export interface Signature {
  id: number;
  user_email: string;
  role_signataire: string;
  nom_signature: string;
  date: string;
}

export interface Comment {
  id: number;
  user_email: string;
  contenu: string;
  date: string;
}

export function splitEmails(value: string): string[] {
  return value
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Le contenu est enregistré en HTML (éditeur riche). Les anciens documents et
// les modèles par défaut sont en texte brut : on les convertit à l'affichage.
export function texteVersHtml(contenu: string): string {
  const t = contenu.trim();
  if (!t) return "";
  if (t.startsWith("<")) return contenu;
  const html: string[] = [];
  let liste = false;
  for (const brute of contenu.split(/\r?\n/)) {
    const ligne = brute.trim();
    const puce = ligne.match(/^[-•*]\s+(.*)$/);
    if (puce) {
      if (!liste) html.push("<ul>");
      liste = true;
      html.push(`<li><p>${echapper(puce[1])}</p></li>`);
      continue;
    }
    if (liste) {
      html.push("</ul>");
      liste = false;
    }
    if (!ligne) continue;
    if (/^\d\s*(\)|\.(?!\d))\s*\S/.test(ligne)) html.push(`<h2>${echapper(ligne)}</h2>`);
    else if (/^\d+\.\d+\s+\S/.test(ligne)) html.push(`<h3>${echapper(ligne)}</h3>`);
    else html.push(`<p>${echapper(ligne)}</p>`);
  }
  if (liste) html.push("</ul>");
  return html.join("");
}
