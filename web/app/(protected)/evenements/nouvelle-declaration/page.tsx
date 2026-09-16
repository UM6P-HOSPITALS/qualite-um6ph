"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AppHeader from "@/components/AppHeader";
import BackButton from "@/components/BackButton";

interface Service {
  id: number;
  nom: string;
}

const CATEGORIES = [
  "Traitement et médicaments",
  "Usage des dispositifs médicaux",
  "Actes médicaux et chirurgicaux",
  "Soins infirmiers et surveillance",
  "Organisation des soins et gestion des patients",
  "Infection et hygiène",
  "Sécurité et conditions hospitalières",
  "Transfusion et laboratoire",
  "Psychiatrique et comportement du patient",
];

export default function NouvelleDeclarationPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [dateEvenement, setDateEvenement] = useState("");
  const [heureEvenement, setHeureEvenement] = useState("");
  const [lieu, setLieu] = useState("");
  const [serviceId, setServiceId] = useState<number | "">("");
  const [professionnelIdentifiant, setProfessionnelIdentifiant] = useState("");
  const [contactProfessionnel, setContactProfessionnel] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [autreCategorie, setAutreCategorie] = useState("");
  const [description, setDescription] = useState("");
  const [gravite, setGravite] = useState("mineur");
  const [actionsImmediates, setActionsImmediates] = useState("");
  const [error, setError] = useState("");
  const [numeroSuivi, setNumeroSuivi] = useState("");

  const today = new Date().toLocaleDateString("fr-FR");

  useEffect(() => {
    apiFetch("/documents/services")
      .then(setServices)
      .catch((err) => setError(err.message));
  }, []);

  function toggleCategorie(cat: string) {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  async function handleSubmit() {
    setError("");
    setNumeroSuivi("");
    try {
      const finalCategories = [...categories];
      if (autreCategorie.trim()) finalCategories.push(`Autre : ${autreCategorie.trim()}`);

      const dateHeure = heureEvenement
        ? `${dateEvenement}T${heureEvenement}`
        : `${dateEvenement}T00:00`;

      const result = await apiFetch("/events/", {
        method: "POST",
        body: JSON.stringify({
          date_evenement: dateHeure,
          lieu,
          service_id: Number(serviceId),
          professionnel_identifiant: professionnelIdentifiant || null,
          contact_professionnel: contactProfessionnel || null,
          categorie: finalCategories,
          description,
          gravite,
          actions_immediates: actionsImmediates || null,
        }),
      });
      setNumeroSuivi(result.numero_suivi);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <>
      <AppHeader title="Déclaration d'un événement indésirable" />
      <div style={{ maxWidth: 850, margin: "1rem auto 0" }}>
        <BackButton />
      </div>

      <div className="official-form">
        <div className="official-form-header">
          <div className="official-form-logo">
            <img src="/images/logo_um6p_hospitals.png" alt="UM6P Hospitals" />
          </div>
          <div className="official-form-title">
            Formulaire du signalement des événements indésirables
          </div>
          <div className="official-form-meta">
            <div><span>Code :</span><span>QLT-5ENR1</span></div>
            <div><span>Version :</span><span>00</span></div>
            <div><span>Page</span><span>1 sur 1</span></div>
            <div><span>DMJ :</span><span>03/03/2025</span></div>
          </div>
        </div>

        <div className="official-form-body">
          <div className="official-form-row">
            <label>Date du signalement : <span>{today}</span></label>
          </div>

          <h4 className="official-form-section">1. Informations Générales</h4>

          <div className="official-form-row two-col">
            <label>
              Date de l'événement :
              <input type="date" value={dateEvenement} onChange={(e) => setDateEvenement(e.target.value)} required />
            </label>
            <label>
              Heure de l'événement :
              <input type="time" value={heureEvenement} onChange={(e) => setHeureEvenement(e.target.value)} />
            </label>
          </div>

          <div className="official-form-row two-col">
            <label>
              Lieu de survenue :
              <input type="text" value={lieu} onChange={(e) => setLieu(e.target.value)} required />
            </label>
            <label>
              Service concerné :
              <select value={serviceId} onChange={(e) => setServiceId(Number(e.target.value))} required>
                <option value="">--</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>{s.nom}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="official-form-row">
            <label>
              Professionnel ayant identifié l'événement (optionnel) :
              <input type="text" value={professionnelIdentifiant} onChange={(e) => setProfessionnelIdentifiant(e.target.value)} />
            </label>
          </div>

          <div className="official-form-row">
            <label>
              Contact (optionnel) :
              <input type="text" value={contactProfessionnel} onChange={(e) => setContactProfessionnel(e.target.value)} />
            </label>
          </div>

          <h4 className="official-form-section">2. Description de l'événement</h4>

          <p className="official-form-bullet">Catégorie de l'événement :</p>
          <div className="official-form-checkbox-grid">
            {CATEGORIES.map((cat) => (
              <label key={cat}>
                <input type="checkbox" checked={categories.includes(cat)} onChange={() => toggleCategorie(cat)} />
                {cat}
              </label>
            ))}
            <label>
              Autre :
              <input
                type="text"
                value={autreCategorie}
                onChange={(e) => setAutreCategorie(e.target.value)}
                style={{ border: "none", borderBottom: "1px dotted #666", flex: 1, marginLeft: "0.4rem" }}
              />
            </label>
          </div>

          <p className="official-form-bullet">Description factuelle et objective :</p>
          <p className="official-form-hint">
            (Veuillez décrire l'incident dans l'ordre chronologique sans interprétation ni jugement)
          </p>
          <textarea
            className="official-form-lines"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />

          <p className="official-form-bullet" style={{ marginTop: "1.5rem" }}>Gravité de l'événement :</p>
          <div className="official-form-radio-list">
            <label>
              <input type="radio" name="gravite" checked={gravite === "mineur"} onChange={() => setGravite("mineur")} />
              Mineur (peu ou pas d'impact sur le patient)
            </label>
            <label>
              <input type="radio" name="gravite" checked={gravite === "majeur"} onChange={() => setGravite("majeur")} />
              Majeur (nécessite une intervention pour limiter les conséquences)
            </label>
            <label>
              <input type="radio" name="gravite" checked={gravite === "grave"} onChange={() => setGravite("grave")} />
              Grave (met en danger la vie du patient)
            </label>
          </div>

          <h4 className="official-form-section">3. Mesures correctives entreprises :</h4>
          <textarea
            className="official-form-lines"
            rows={2}
            value={actionsImmediates}
            onChange={(e) => setActionsImmediates(e.target.value)}
          />
        </div>

        <div className="official-form-footer disabled">
          <strong>À renseigner par le major du service :</strong>
          <p style={{ fontSize: "0.85rem", color: "#6b7280", marginTop: "0.5rem" }}>
            Cette section sera complétée après la déclaration, depuis la fiche de l'événement.
          </p>
        </div>

        <div className="official-form-actions" style={{ flexDirection: "column", alignItems: "flex-end" }}>
          {error && <p className="error">{error}</p>}
          {numeroSuivi && (
            <p className="success">
              Événement déclaré — numéro de suivi : <strong>{numeroSuivi}</strong>
            </p>
          )}
          <button className="btn-primary" onClick={handleSubmit} style={{ fontFamily: "sans-serif" }}>
            Déclarer l'événement
          </button>
        </div>
      </div>
    </>
  );
}