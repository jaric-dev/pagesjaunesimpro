// ------------------------------
// Fonctions partagées entre index.html et partage.html — définies hors
// du DOMContentLoaded pour être utilisables par les deux pages.
// ------------------------------
// Chargement des onglets du Google Sheet (partagé entre index.html et partage.html)
// Lit l'export CSV direct de Google. Remplace OpenSheet (opensheet.elk.sh),
// abandonné le 2026-12-01 parce qu'il renvoyait des données étrangères au Sheet.
// ------------------------------
const BOUSSOLE_SHEET_ID = "1cV5sqtp73WazgB6og_d4aOG4y9HYo3EGePMrBuXAbRs";
// gid = identifiant de chaque onglet (visible dans l'URL du Sheet : ...#gid=XXXX).
// Si un onglet est supprimé puis recréé, son gid change : le mettre à jour ici.
const GIDS_ONGLETS = {
  Impro_Lundi: "147271",
  Impro_Mardi: "631627339",
  Impro_Mercredi: "1174578111",
  Impro_Jeudi: "1263986566",
  Impro_Vendredi: "517287569",
  Impro_Samedi: "558760337",
  Impro_Dimanche: "2110019495",
  Impro_Ponctuel: "1113114614",
  Festivals_Tournois: "111465245"
};

// Découpe un texte CSV en lignes/cellules (gère guillemets, virgules et
// retours de ligne à l'intérieur des cellules, ex. les descriptions)
function parserCSV(texte) {
  const lignes = [];
  let ligne = [], cellule = "", entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"') {
        if (texte[i + 1] === '"') { cellule += '"'; i++; }
        else entreGuillemets = false;
      } else cellule += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === ",") { ligne.push(cellule); cellule = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(cellule); lignes.push(ligne);
      ligne = []; cellule = "";
    } else cellule += c;
  }
  if (cellule !== "" || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
  return lignes;
}

// Renvoie le même format que l'ancien OpenSheet : un tableau d'objets
// {en-tête: valeur affichée}
function chargerOnglet(onglet) {
  const url = `https://docs.google.com/spreadsheets/d/${BOUSSOLE_SHEET_ID}/export?format=csv&gid=${GIDS_ONGLETS[onglet]}`;
  return fetch(url)
    .then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    })
    .then(texte => {
      const [entetes, ...lignes] = parserCSV(texte);
      return lignes
        .filter(l => l.some(v => v.trim() !== ""))
        .map(l => {
          const obj = {};
          entetes.forEach((cle, i) => { if (cle) obj[cle] = l[i] ?? ""; });
          return obj;
        });
    });
}

function parseDate(str) {
  if (!str) return null;
  // Tolère "-" ou "/" comme séparateur (ex: 21-07-2026 ou 21/07/2026)
  // — filet de sécurité contre les fautes de frappe dans le Sheet,
  // qui ne devraient plus faire disparaître un événement silencieusement.
  const parts = str.split(/[-/]/);
  if (parts.length !== 3) return null;
  const [jour, mois, annee] = parts.map(p => parseInt(p, 10));
  if (!jour || !mois || !annee) return null;
  const d = new Date(annee, mois - 1, jour);
  return isNaN(d.getTime()) ? null : d;
}

// Public Cible (2026-12-26) : valeur de la colonne "public" → texte EXACT du
// choix dans le formulaire "Mise à jour" (pour le lien prérempli).
const PUBLIC_REPONSES = {
  "Général": "Public général, à la discrétion des parents",
  "18+": "18 ans et plus (Lieu de diffusion: bar ou endroit interdit aux mineurs)",
  "Enfants": "Pour enfants (spectacle conçu pour un jeune public)"
};

// Mention sous le titre, seulement pour "Enfants" ("18+" sert au filtre
// Caractéristiques, sans affichage). Partagée entre script.js et partage.js.
function publicMentionHtml(ev) {
  return ev.public === "Enfants" ? `<div class="public-badge public-badge--enfants">🎈 Pour enfants</div>` : "";
}

function normalizeEvent(ev, ongletJour) {
  const hors_saison = (ev.prochain_spectacle || "").trim().toLowerCase() === "hors saison";
  const dateStr = hors_saison ? "" : (ev.prochain_spectacle || "").trim();
  const dateObj = parseDate(dateStr);
  // Impro_Ponctuel : le jour de la semaine est calculé automatiquement à
  // partir de la prochaine date connue, plutôt que dépendre de la colonne
  // "jour" remplie à la main dans le Sheet.
  const JOURS_FR_INDEX = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const jourCalcule = (ongletJour === "ponctuel" && dateObj)
    ? JOURS_FR_INDEX[dateObj.getDay()]
    : (ev.jour || ongletJour || "").trim().toLowerCase();
  return {
    titre: (ev.nom || "").trim(),
    types: (ev.type || "").split(",").map(t => t.trim()).filter(Boolean),
    ville: (ev.ville || "").trim(),
    date: dateStr,
    dateObj: dateObj,
    heure: (ev.heure || "").trim(),
    lieu: (ev.lieu || "").trim(),
    adresse: (ev.adresse || "").trim(),
    billetRequis: (ev.billet || "").trim(),
    prix: (ev.prix || "").trim(),
    instagram: (ev.instagram || "").trim(),
    facebook: (ev.facebook || "").trim(),
    site: (ev.Site || ev.site || "").trim(),
    linktree: (ev.linktree || "").trim(),
    logo: (ev.logo || "").trim(),
    description: (ev.description || "").trim(),
    hors_saison: hors_saison,
    date_debut: (ev.date_debut || "").trim(),
    date_fin: (ev.date_fin || "").trim(),
    frequence: (ev["fréquence"] || "").trim(),
    jour: jourCalcule,
    source: ongletJour,
    masquer: (ev.masquer || "").trim(),
    // Calculée par le Sheet (colonne B) : "X" si ce spectacle avait de
    // vraies dates maintenant toutes passées, "-" sinon (aucune date
    // annoncée, ou vidées intentionnellement — signe qu'il va revenir).
    aRetirer: (ev.a_retirer || "").trim(),
    langue: (ev.langue || "").trim(),
    dateLimiteInscriptionStr: (ev.date_limite_inscription || "").trim(),
    auditionPublique: (ev.audition_publique || "").trim(),
    // Pour les spectacles Ponctuel : les 10 colonnes date_spectacle1 à
    // date_spectacle10 contiennent toutes les dates connues de ce
    // spectacle (une seule ligne, plusieurs dates), utilisées pour
    // pré-remplir le formulaire de mise à jour au complet.
    datesMultiplesRaw: Array.from({ length: 10 }, (_, i) => (ev[`date_spectacle${i + 1}`] || "").trim()).filter(Boolean),
    // Optionnel : si rempli, indique que ce spectacle fait partie de la
    // programmation d'un festival (colonne "festival" dans le Sheet)
    festival: (ev.festival || "").trim(),
    // Point de contact interne (colonne "contacts" dans les onglets jour,
    // "contact" dans Impro_Ponctuel — nom incohérent hérité d'avant
    // l'automatisation, géré ici sans le changer dans le Sheet). Pas
    // affiché publiquement, seulement utilisé pour préremplir le champ
    // "Contact Boussole" du lien "Mettre à jour".
    contact: (ev.contacts || ev.contact || "").trim(),
       // Identifiant technique invisible (colonne "id") — utilisé pour le
    // lien "Mettre à jour" prérempli, permet à l'automatisation de
    // retrouver la bonne ligne sans dépendre du titre/ville.
    id: (ev.id || "").trim(),
    // Chantier "date de dernière mise à jour" (2026-09-19) : derniere_maj
    // est stampée automatiquement par l'automatisation (Nouveau/Mise à
    // jour) ou par le déclencheur onEdit pour une édition manuelle —
    // affichée près du lien "Mettre à jour". a_confirmer est une bascule
    // manuelle (comme masquer), affichée comme badge sur la fiche.
    derniereMaj: (ev.derniere_maj || "").trim(),
    aConfirmer: (ev.a_confirmer || "").trim().toLowerCase() === "oui",
    aConfirmerDetails: (ev.a_confirmer_details || "").trim(),
    // Soirée-bénéfice (2026-11-08) : si rempli, la fiche affiche
    // "💝 Au profit de <organisme>" (même mécanique que "festival").
    auProfitDe: (ev.au_profit_de || "").trim(),
       auProfitDeLien: (ev.au_profit_de_lien || "").trim(),
    public: (ev.public || "").trim(),
    // Calendrier de saison (2026-12-15) : chemin de l'image dans le dépôt
    // (ex. calendriers/calendrier-limbo-4963ff26-20261215-114500.jpg).
    // Soirées de relâche (texte "dd-mm-yyyy, dd-mm-yyyy") — préremplies dans
    // le lien "Mettre à jour", sinon une Mise à jour les effaçait (Bug I).
    soirsOff: (ev.soirs_off || "").trim(),
    calendrier: (ev.calendrier || "").trim()
  };
}

// Identifiant stable d'un favori : titre + ville (pas la date, pour
// qu'un spectacle récurrent reste favori semaine après semaine).
function favKey(ev) {
  return `${ev.titre}::${ev.ville}`;
}

// Encodage/décodage de la liste de favoris dans une URL de partage —
// aucun backend requis, le lien est auto-suffisant.
function encoderListePartage(cles) {
  return btoa(encodeURIComponent(cles.join("|")));
}

function decoderListePartage(str) {
  try {
    return decodeURIComponent(atob(str)).split("|").filter(Boolean);
  } catch (err) {
    return [];
  }
}

function buildLienCarte(adresse) {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const encoded = encodeURIComponent(adresse);
  return isIOS
    ? `https://maps.apple.com/?q=${encoded}`
    : `https://www.google.com/maps/search/?api=1&query=${encoded}`;
}

document.addEventListener("DOMContentLoaded", () => {
  // Ce fichier est aussi chargé par partage.html, pour réutiliser les
  // fonctions partagées définies plus haut. Tout ce qui suit ne concerne
  // que la page principale — on s'arrête ici sur la page de partage, qui
  // a sa propre logique dans partage.js.
  if (document.body.dataset.page === "partage") return;

  // ------------------------------
  // Bouton "+ Ajouter un événement" — vérification de doublon avant le
  // formulaire : la personne écrit le nom de son événement, on lui montre
  // les fiches déjà affichées qui y ressemblent, avec leur lien
  // "Mettre à jour" prérempli. Le href reste en place comme repli (si le
  // JS ou les données ne sont pas chargés, le bouton ouvre le formulaire).
  // ------------------------------
  const ADD_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfmMSS9osdJOvm4btrBbKjPtSMPwjlddoEYU5LSlnxMkKjw3g/viewform";
  const addEventBtn = document.getElementById("add-event-btn");
  const doublonModal = document.getElementById("doublon-modal");
  const doublonNom = document.getElementById("doublon-nom");
  const doublonResultats = document.getElementById("doublon-resultats");
  const doublonContinuer = document.getElementById("doublon-continuer");

  if (addEventBtn) {
    addEventBtn.href = ADD_FORM_URL;
    addEventBtn.addEventListener("click", (e) => {
      if (!doublonModal || !window.eventsData) return; // repli : lien direct
      e.preventDefault();
      doublonNom.value = "";
      doublonResultats.innerHTML = "";
      doublonModal.classList.add("open");
      doublonNom.focus();
    });
  }
  if (doublonContinuer) {
    doublonContinuer.href = ADD_FORM_URL;
    doublonContinuer.addEventListener("click", fermerDoublonModal);
  }

  function fermerDoublonModal() {
    if (doublonModal) doublonModal.classList.remove("open");
  }

  if (doublonModal) {
    doublonModal.addEventListener("click", (e) => {
      if (e.target === doublonModal || e.target.matches(".doublon-close")) fermerDoublonModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermerDoublonModal();
  });

  // Minuscules, sans accents ni ponctuation : "Ligue d'Impro" = "ligue d impro"
  function normaliserNom(str) {
    return (str || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function chercherDoublons(saisie) {
    const terme = normaliserNom(saisie);
    if (terme.length < 3) return [];
    const ressemble = nom => {
      const n = normaliserNom(nom);
      return n && (n.includes(terme) || terme.includes(n));
    };
    const resultats = [];
    const idsVus = new Set();
    (window.eventsData || []).forEach(ev => {
      if (!ressemble(ev.titre)) return;
      const cle = ev.id || favKey(ev);
      if (idsVus.has(cle)) return;
      idsVus.add(cle);
      const details = [ev.ville, JOURS_LABELS[ev.jour], ev.types.join(", ")].filter(Boolean).join(" · ");
      const lien = estAudition(ev) ? buildAuditionUpdateLink(ev) : buildUpdateLink(ev);
      resultats.push({ nom: ev.titre, details, lien });
    });
    (window.festivalsData || []).forEach(f => {
      if (!ressemble(f.nom)) return;
      const cle = f.id || `festival::${f.nom}`;
      if (idsVus.has(cle)) return;
      idsVus.add(cle);
      resultats.push({
        nom: f.nom,
        details: [f.ville, f.type, f.dateDebutStr].filter(Boolean).join(" · "),
        lien: buildFestivalUpdateLink(f)
      });
    });
    return resultats.slice(0, 5);
  }

  if (doublonNom) {
    doublonNom.addEventListener("input", () => {
      const resultats = chercherDoublons(doublonNom.value);
      doublonResultats.innerHTML = "";
      if (!resultats.length) return;
      const intro = document.createElement("p");
      intro.className = "doublon-intro";
      intro.textContent = "⚠️ Cet événement semble déjà affiché. Pour le modifier, utilise plutôt « Mettre à jour » :";
      doublonResultats.appendChild(intro);
      resultats.forEach(r => {
        const item = document.createElement("div");
        item.className = "doublon-item";
        const nom = document.createElement("strong");
        nom.textContent = r.nom;
        const details = document.createElement("span");
        details.textContent = r.details;
        const lien = document.createElement("a");
        lien.href = r.lien;
        lien.target = "_blank";
        lien.rel = "noopener";
        lien.textContent = "Mettre à jour cette fiche →";
        lien.addEventListener("click", fermerDoublonModal);
        item.append(nom, details, lien);
        doublonResultats.appendChild(item);
      });
    });
  }

  // ------------------------------
  // Lightbox — clic sur un logo pour le voir en plein écran
  // ------------------------------
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxClose = document.querySelector(".lightbox-close");
  const eventsContainer = document.getElementById("events");

  function ouvrirLightbox(src, alt) {
    lightboxImg.src = src;
    lightboxImg.alt = alt || "";
    lightbox.classList.add("open");
  }

  function fermerLightbox() {
    lightbox.classList.remove("open");
    lightboxImg.src = "";
  }

  if (eventsContainer) {
    eventsContainer.addEventListener("click", (e) => {
      const img = e.target.closest(".event-logo-wrapper img");
      if (img) ouvrirLightbox(img.src, img.alt);
    });
  }

  if (lightboxClose) lightboxClose.addEventListener("click", fermerLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) fermerLightbox();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermerLightbox();
  });
  
  // ------------------------------
  // Calendrier de saison (2026-12-15) — l'organisateur·rice téléverse
  // l'image de l'horaire depuis la fiche. Le site réduit l'image, la
  // convertit en JPEG et l'envoie à l'application web Apps Script, qui
  // l'enregistre sur GitHub et écrit le chemin dans la colonne
  // "calendrier". Voir claude/plan-calendrier.md.
  // ------------------------------
  const CALENDRIER_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxsIvErzgB2dUE-bsIm3cggWS88No9Av-NktXc9Y2B3sqCLRHVt6ex_Yuc-t8M-mlc8nQ/exec";
  const CALENDRIER_COTE_MAX = 2400; // px — garde le texte lisible (phase 2 : lecture des dates)
  const calendrierModal = document.getElementById("calendrier-modal");
  const calendrierNomFiche = document.getElementById("calendrier-nom-fiche");
  const calendrierFichier = document.getElementById("calendrier-fichier");
  const calendrierApercu = document.getElementById("calendrier-apercu");
  const calendrierMessage = document.getElementById("calendrier-message");
  const calendrierEnvoyer = document.getElementById("calendrier-envoyer");
  const calendrierTitre = document.getElementById("calendrier-titre");
  const calendrierConsigne = document.getElementById("calendrier-consigne");
  let calendrierHoraire = false;    // true : horaire (festival, tournoi, audition), sans lecture des dates
  let calendrierFiche = null;       // fiche (ev) visée
  let calendrierImage = null;       // image prête à envoyer (data URL JPEG)
  let calendrierEnvoiEnCours = false;

  function afficherMessageCalendrier(texte, type) {
    if (!calendrierMessage) return;
    calendrierMessage.textContent = texte || "";
    calendrierMessage.className = "calendrier-message" + (type ? ` calendrier-message--${type}` : "");
    calendrierMessage.hidden = !texte;
  }

  function ouvrirCalendrierModal(ev, horaire) {
    if (!calendrierModal) return;
    calendrierFiche = ev;
    calendrierImage = null;
    calendrierHoraire = !!horaire;
    calendrierNomFiche.textContent = ev.titre;
    // Horaire (2026-12-24) : même fenêtre, autres mots.
    if (calendrierTitre) calendrierTitre.textContent = calendrierHoraire ? "Horaire" : "Calendrier";
    if (calendrierConsigne) {
      calendrierConsigne.textContent = calendrierHoraire
        ? "Choisis l'image de ton horaire. Elle sera accessible sur la fiche par un lien « 📋 Voir l'horaire »."
        : "Choisis l'image de ton calendrier. Elle sera accessible sur la fiche par un lien « 📅 Voir le calendrier ».";
    }
    calendrierEnvoyer.textContent = calendrierHoraire ? "Envoyer l'horaire" : "Envoyer le calendrier";
    calendrierFichier.value = "";
    calendrierFichier.hidden = false;
    calendrierFichier.disabled = false;
    calendrierApercu.hidden = true;
    calendrierApercu.removeAttribute("src");
    calendrierEnvoyer.hidden = false;
    calendrierEnvoyer.disabled = true;
    afficherMessageCalendrier("");
    calendrierNumeroLecture++;
    viderAnalyseCalendrier();
    calendrierModal.classList.add("open");
  }

  function fermerCalendrierModal() {
    if (calendrierEnvoiEnCours) return; // on ne ferme pas pendant l'envoi
    if (calendrierModal) calendrierModal.classList.remove("open");
  }

  if (calendrierModal) {
    calendrierModal.addEventListener("click", (e) => {
      if (e.target === calendrierModal || e.target.matches(".calendrier-close")) fermerCalendrierModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermerCalendrierModal();
  });

  // Réduit l'image (côté le plus long ≤ CALENDRIER_COTE_MAX) et la convertit
  // en JPEG. Fond blanc : une zone transparente d'un PNG deviendrait noire.
  function preparerImageCalendrier(fichier) {
    return new Promise((resolve, reject) => {
      const urlTemporaire = URL.createObjectURL(fichier);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(urlTemporaire);
        const ratio = Math.min(1, CALENDRIER_COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * ratio);
        canvas.height = Math.round(img.naturalHeight * ratio);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        // Filet de sécurité : image encore très lourde → qualité réduite.
        if (dataUrl.length > 6000000) dataUrl = canvas.toDataURL("image/jpeg", 0.7);
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(urlTemporaire);
        reject(new Error("Image illisible"));
      };
      img.src = urlTemporaire;
    });
  }

  if (calendrierFichier) {
    calendrierFichier.addEventListener("change", () => {
      const fichier = calendrierFichier.files[0];
      calendrierImage = null;
      calendrierEnvoyer.disabled = true;
      calendrierApercu.hidden = true;
      afficherMessageCalendrier("");
      if (!fichier) return;
      if (!fichier.type.startsWith("image/")) {
        afficherMessageCalendrier("Ce fichier n'est pas une image.", "erreur");
        return;
      }
      afficherMessageCalendrier("Préparation de l'image…");
      preparerImageCalendrier(fichier)
        .then(dataUrl => {
          calendrierImage = dataUrl;
          calendrierApercu.src = dataUrl;
          calendrierApercu.hidden = false;
          calendrierEnvoyer.disabled = false;
          afficherMessageCalendrier("");
        })
        .catch(() => {
          afficherMessageCalendrier("Cette image n'a pas pu être lue. Essaie une capture d'écran (JPEG ou PNG).", "erreur");
        });
    });
  }

    // ------------------------------
  // Calendrier — phase 3 (2026-12-15) : après l'envoi, l'application web
  // lit les dates de l'image, les compare avec la fiche et propose des
  // corrections. La personne coche celles qu'elle accepte, puis
  // « Appliquer » les écrit directement sur la fiche.
  // ------------------------------
  const calendrierAnalyse = document.getElementById("calendrier-analyse");
  let calendrierJeton = "";
  let calendrierNumeroLecture = 0; // ignore une réponse arrivée après fermeture ou changement de fiche
 
  function creerElementCalendrier(balise, classe, texte) {
    const el = document.createElement(balise);
    if (classe) el.className = classe;
    if (texte) el.textContent = texte; // textContent : le texte lu sur l'image n'est jamais interprété comme du HTML
    return el;
  }
 
  function creerBoutonCalendrier(texte, secondaire, action) {
    const bouton = creerElementCalendrier("button", "calendrier-envoyer" + (secondaire ? " calendrier-envoyer--secondaire" : ""), texte);
    bouton.type = "button";
    bouton.addEventListener("click", action);
    return bouton;
  }
 
  function viderAnalyseCalendrier() {
    calendrierJeton = "";
    if (!calendrierAnalyse) return;
    calendrierAnalyse.replaceChildren();
    calendrierAnalyse.hidden = true;
  }
 
  function lancerLectureCalendrier() {
    if (!calendrierFiche || !calendrierAnalyse) return;
    viderAnalyseCalendrier();
    const numero = ++calendrierNumeroLecture;
    afficherMessageCalendrier("✅ Calendrier enregistré! Lecture des dates en cours… (jusqu'à une minute)", "succes");
    fetch(CALENDRIER_WEBAPP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "analyser", id: calendrierFiche.id })
    })
      .then(r => r.json())
      .then(reponse => { if (numero === calendrierNumeroLecture) afficherAnalyseCalendrier(reponse); })
      .catch(err => {
        console.error("Erreur de lecture du calendrier:", err);
        if (numero === calendrierNumeroLecture) {
          afficherAnalyseCalendrier({ ok: false, reessayer: true, message: "La lecture des dates n'a pas pu se faire. Vérifie ta connexion." });
        }
      });
  }
 
  function afficherAnalyseCalendrier(reponse) {
    viderAnalyseCalendrier();
    calendrierAnalyse.hidden = false;
    afficherMessageCalendrier("✅ Calendrier enregistré! Il apparaîtra sur la fiche d'ici quelques minutes.", "succes");
 
    if (!reponse.ok) {
      calendrierAnalyse.appendChild(creerElementCalendrier("p", "calendrier-message calendrier-message--erreur", reponse.message || "Les dates n'ont pas pu être lues."));
      if (reponse.reessayer) calendrierAnalyse.appendChild(creerBoutonCalendrier("Réessayer la lecture", false, lancerLectureCalendrier));
      // Le calendrier est déjà enregistré : on peut s'arrêter là, sans vérification.
      calendrierAnalyse.appendChild(creerBoutonCalendrier("Terminer sans vérifier les dates", true, () => {
        viderAnalyseCalendrier();
        fermerCalendrierModal();
      }));
      return;
    }
 
    const r = reponse.resume || {};
    if (r.nbJoue) {
      calendrierAnalyse.appendChild(creerElementCalendrier("p", "calendrier-resume",
        `Dates lues : ${r.nbJoue} représentation${r.nbJoue > 1 ? "s" : ""}, du ${r.premiere} au ${r.derniere}` +
        (r.nbRelache ? `, et ${r.nbRelache} relâche${r.nbRelache > 1 ? "s" : ""}.` : ".")));
    }
    [[reponse.avertissements, "calendrier-avertissements"], [reponse.infos, "calendrier-infos"]].forEach(([liste, classe]) => {
      if (!liste || !liste.length) return;
      const ul = creerElementCalendrier("ul", classe);
      liste.forEach(texte => ul.appendChild(creerElementCalendrier("li", "", texte)));
      calendrierAnalyse.appendChild(ul);
    });
 
    const propositions = reponse.propositions || [];
    if (!propositions.length) {
      const aucunAvertissement = !(reponse.avertissements && reponse.avertissements.length);
      calendrierAnalyse.appendChild(creerElementCalendrier("p", "calendrier-resume",
        aucunAvertissement ? "👍 Les dates de la fiche concordent avec le calendrier : rien à corriger." : "Aucune correction proposée."));
      return;
    }
 
    calendrierJeton = reponse.jeton;
    calendrierAnalyse.appendChild(creerElementCalendrier("p", "calendrier-resume", "Corrections proposées (décoche celles qui ne conviennent pas) :"));
    const liste = creerElementCalendrier("div", "calendrier-propositions");
    propositions.forEach(p => {
      const ligne = creerElementCalendrier("label", "calendrier-proposition");
      const caseACocher = document.createElement("input");
      caseACocher.type = "checkbox";
      caseACocher.value = p.id;
      caseACocher.checked = !!p.coche;
      const texte = creerElementCalendrier("span", "");
      texte.appendChild(creerElementCalendrier("strong", "", p.libelle));
      if (p.detail) texte.appendChild(creerElementCalendrier("span", "calendrier-proposition-detail", p.detail));
      ligne.append(caseACocher, texte);
      liste.appendChild(ligne);
    });
    calendrierAnalyse.appendChild(liste);
    calendrierAnalyse.appendChild(creerBoutonCalendrier("Appliquer les corrections", false, appliquerCorrectionsCalendrier));
    calendrierAnalyse.appendChild(creerBoutonCalendrier("Ignorer", true, () => {
      viderAnalyseCalendrier();
      afficherMessageCalendrier("✅ Calendrier enregistré! Aucune correction appliquée à la fiche.", "succes");
    }));
  }
 
  function appliquerCorrectionsCalendrier() {
    if (!calendrierJeton || calendrierEnvoiEnCours) return;
    const choix = Array.from(calendrierAnalyse.querySelectorAll(".calendrier-proposition input:checked")).map(c => c.value);
    if (!choix.length) {
      afficherMessageCalendrier("Coche au moins une correction, ou choisis « Ignorer ».", "erreur");
      return;
    }
    calendrierEnvoiEnCours = true;
    calendrierAnalyse.querySelectorAll("button, input").forEach(el => { el.disabled = true; });
    afficherMessageCalendrier("Mise à jour de la fiche…");
    fetch(CALENDRIER_WEBAPP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "appliquer", jeton: calendrierJeton, choix: choix })
    })
      .then(r => r.json())
      .then(reponse => {
        if (reponse.ok) {
          viderAnalyseCalendrier();
          afficherMessageCalendrier("✅ Fiche mise à jour! Les changements apparaîtront d'ici quelques minutes.", "succes");
        } else {
          afficherMessageCalendrier(reponse.message || "La mise à jour a échoué. Réessaie.", "erreur");
          calendrierAnalyse.querySelectorAll("button, input").forEach(el => { el.disabled = false; });
        }
      })
      .catch(err => {
        console.error("Erreur d'application des corrections:", err);
        afficherMessageCalendrier("La mise à jour a échoué. Vérifie ta connexion et réessaie.", "erreur");
        calendrierAnalyse.querySelectorAll("button, input").forEach(el => { el.disabled = false; });
      })
      .finally(() => { calendrierEnvoiEnCours = false; });
  }
 
 if (calendrierEnvoyer) {
    calendrierEnvoyer.addEventListener("click", () => {
      if (!calendrierImage || !calendrierFiche) return;
      calendrierEnvoiEnCours = true;
      calendrierEnvoyer.disabled = true;
      calendrierFichier.disabled = true;
      afficherMessageCalendrier("Envoi en cours… (quelques secondes)");
      // "text/plain" : évite la vérification préalable (CORS) que
      // l'application web Apps Script ne sait pas traiter.
      fetch(CALENDRIER_WEBAPP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ id: calendrierFiche.id, imageBase64: calendrierImage.split(",")[1] })
      })
        .then(r => r.json())
        .then(reponse => {
          if (reponse.ok) {
                        calendrierEnvoyer.hidden = true;
            calendrierFichier.hidden = true;
            // Horaire : pas de lecture des dates, simple partage de l'image.
            if (calendrierHoraire) afficherMessageCalendrier("✅ Horaire enregistré! Il apparaîtra sur la fiche d'ici quelques minutes.", "succes");
            else lancerLectureCalendrier();
          } else {
            afficherMessageCalendrier(reponse.message || "L'envoi a échoué. Réessaie.", "erreur");
            calendrierEnvoyer.disabled = false;
          }
        })
        .catch(err => {
          console.error("Erreur d'envoi du calendrier:", err);
          afficherMessageCalendrier("L'envoi a échoué. Vérifie ta connexion et réessaie.", "erreur");
          calendrierEnvoyer.disabled = false;
        })
        .finally(() => {
          calendrierEnvoiEnCours = false;
          calendrierFichier.disabled = false;
        });
    });
  }
  // ------------------------------
  // Sélection du jour + plage de dates — les deux se combinent, ne
  // s'excluent plus. "tous" affiche tous les jours de la semaine.
  // ------------------------------
  let currentDay = "lundi";

  const filterDateStart = document.getElementById("filter-date-start");
  const filterDateEnd = document.getElementById("filter-date-end");

  // Pré-remplit "Du" avec la date d'aujourd'hui, au même format JJ-MM-AAAA
  // utilisé partout ailleurs sur le site
  if (filterDateStart) {
    const aujourdhui = new Date();
    const jj = String(aujourdhui.getDate()).padStart(2, "0");
    const mm = String(aujourdhui.getMonth() + 1).padStart(2, "0");
    const aaaa = aujourdhui.getFullYear();
    filterDateStart.value = `${jj}-${mm}-${aaaa}`;
  }

 if (filterDateStart) filterDateStart.addEventListener("change", rafraichirAffichage);
  if (filterDateEnd) filterDateEnd.addEventListener("change", rafraichirAffichage);

  const filterRecherche = document.getElementById("filter-recherche");
  if (filterRecherche) {
    filterRecherche.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (currentDay !== "tous") {
        currentDay = "tous";
        document.querySelectorAll(".day-btn").forEach(btn => {
          btn.classList.toggle("active", btn.dataset.day === "tous");
        });
      }
      rafraichirAffichage();
    });
  }

  // ------------------------------
  // Filtres avancés (Type/Ville/Langue/Hors saison/Plage de dates) — un
  // <details> fermé masque son contenu peu importe le CSS du conteneur,
  // ça dépend uniquement de l'attribut "open". On le synchronise donc
  // avec la largeur d'écran ici (ouvert en tout temps sur desktop).
  // ------------------------------
  const filtresAvances = document.getElementById("filtres-avances");
  if (filtresAvances) {
    const mqDesktop = window.matchMedia("(min-width: 801px)");
    const ajusterFiltresAvances = (e) => { filtresAvances.open = e.matches; };
    ajusterFiltresAvances(mqDesktop);
    mqDesktop.addEventListener("change", ajusterFiltresAvances);
  }

  // ------------------------------
  // Chargement des données (8 onglets Google Sheets via OpenSheet)
  // ------------------------------
  const SHEET_ID = "1cV5sqtp73WazgB6og_d4aOG4y9HYo3EGePMrBuXAbRs";
  const ONGLETS = {
    lundi: "Impro_Lundi",
    mardi: "Impro_Mardi",
    mercredi: "Impro_Mercredi",
    jeudi: "Impro_Jeudi",
    vendredi: "Impro_Vendredi",
    samedi: "Impro_Samedi",
    dimanche: "Impro_Dimanche",
    ponctuel: "Impro_Ponctuel"
  };
  let erreursChargement = 0;
  const requetes = Object.entries(ONGLETS).map(([jour, onglet]) =>
    chargerOnglet(onglet)
      .then(rows => rows.map(ev => normalizeEvent(ev, jour)))
         .catch(err => {
        console.error(`Erreur de chargement de l'onglet ${onglet}:`, err);
        erreursChargement++;
        return [];
      })
  );

  const requeteFestivals = chargerOnglet("Festivals_Tournois")
    .then(rows => rows.map(normalizeFestival))
    .catch(err => {
      console.error("Erreur de chargement de l'onglet Festivals_Tournois:", err);
      return [];
    });

    Promise.all(requetes)
    .then(resultats => {
      window.eventsData = resultats.flat()
        .filter(ev => ev.titre) // ignore lignes vides
        .filter(ev => ev.masquer.toLowerCase() !== "oui"); // ignore lignes masquées

      // Si les 8 onglets ont échoué, c'est presque toujours une absence de
      // connexion (le service worker sert le squelette du site depuis le
      // cache, mais les données en direct ne peuvent jamais venir du
      // cache) — message clair plutôt qu'une grille vide silencieuse.
      if (erreursChargement === Object.keys(ONGLETS).length) {
        afficherMessageHorsLigne();
        return;
      }

      populateFilters();
      wireFilterEvents();
      afficherStats();
      rafraichirAffichage();
    })
    .catch(err => console.error("Erreur de chargement des données:", err));

  requeteFestivals.then(festivals => {
    window.festivalsData = festivals
      .filter(f => f.nom) // ignore lignes vides
      .filter(f => f.masquer.toLowerCase() !== "oui"); // ignore lignes masquées
    afficherStats();
    if (currentDay === "festivals") rafraichirAffichage();
  });
 
  function afficherMessageHorsLigne() {
    const container = document.getElementById("events");
    if (container) {
        container.innerHTML = `<p style="text-align:center; width:100%;">📡 Pas de connexion internet. Connecte-toi pour voir le contenu du site.</p>`;
    }
    const statsEl = document.getElementById("site-stats");
    if (statsEl) statsEl.innerHTML = "";
  }
  // Compte les spectacles distincts (par nom) et les villes distinctes
  // représentées, tous jours et toute saison confondus (pas juste ce qui
  // est affiché à l'écran présentement)
  function afficherStats() {
    const statsEl = document.getElementById("site-stats");
    if (!statsEl || !window.eventsData) return;

    // Un "spectacle" compté ici = Spectacle, Jam ou Match — les auditions
    // sont comptées séparément, dans leur propre statistique.
    const estSpectacleCompte = ev => ev.types.some(t =>
      ["spectacle", "jam", "match"].includes(t.toLowerCase())
    );

    // "À venir" = date connue et non passée — exclut les ligues hors saison
    // (reviendront, mais sans prochaine date confirmée pour l'instant) et
    // les dates déjà passées. Sous-ensemble du total ci-dessous, pour
    // distinguer la scène active en ce moment du total de spectacles
    // actifs recensés (une ligue entre deux saisons compte dans le total
    // mais pas dans "à venir").
    const minuitAujourdhui = new Date();
    minuitAujourdhui.setHours(0, 0, 0, 0);
    const aDateAVenir = ev => ev.dateObj && ev.dateObj >= minuitAujourdhui;

    const spectaclesUniques = new Set(window.eventsData.filter(estSpectacleCompte).map(ev => ev.titre));
    const spectaclesAVenirUniques = new Set(
      window.eventsData.filter(ev => estSpectacleCompte(ev) && aDateAVenir(ev)).map(ev => ev.titre)
    );
    const auditionsUniques = new Set(window.eventsData.filter(estAudition).map(ev => ev.titre));
    const villesUniques = new Set(window.eventsData.map(ev => ev.ville).filter(Boolean));

    // Les données Festivals_Tournois arrivent séparément (window.festivalsData)
    // et peuvent ne pas encore être chargées au premier appel — afficherStats()
    // est rappelée une fois qu'elles arrivent (voir requeteFestivals.then()).
    const festivalsData = window.festivalsData || [];
    const festivalsUniques = new Set(festivalsData.filter(f => f.type.toLowerCase() === "festival").map(f => f.nom));
    const tournoisUniques = new Set(festivalsData.filter(f => f.type.toLowerCase() === "tournoi").map(f => f.nom));

    statsEl.innerHTML = `
      <div class="stat-item"><strong>${spectaclesAVenirUniques.size}</strong> spectacles à venir</div>
      <div class="stat-item"><strong>${spectaclesUniques.size}</strong> spectacles annoncés</div>
      <div class="stat-item"><strong>${auditionsUniques.size}</strong> auditions annoncées</div>
      <div class="stat-item"><strong>${festivalsUniques.size}</strong> festivals annoncés</div>
      <div class="stat-item"><strong>${tournoisUniques.size}</strong> tournois annoncés</div>
      <div class="stat-item"><strong>${villesUniques.size}</strong> villes représentées</div>
    `;
  }

  // ------------------------------
  // Adaptation des données de l'onglet Festivals_Tournois — structure
  // volontairement distincte des spectacles réguliers (plage de dates
  // plutôt qu'un jour unique, date limite d'inscription optionnelle)
  // ------------------------------
  function normalizeFestival(ev) {
    const dateDebutStr = (ev.date_debut || "").trim();
    const dateFinStr = (ev.date_fin || "").trim();
    const dateLimiteStr = (ev.date_limite_inscription || "").trim();
    return {
      nom: (ev.nom || "").trim(),
      description: (ev.description || "").trim(),
      type: (ev.type || "").trim(),
      dateDebutStr,
      dateFinStr,
      dateDebutObj: parseDate(dateDebutStr),
      dateFinObj: parseDate(dateFinStr),
      dateLimiteStr,
      dateLimiteObj: parseDate(dateLimiteStr),
      ville: (ev.ville || "").trim(),
      instagram: (ev.instagram || "").trim(),
      facebook: (ev.facebook || "").trim(),
      site: (ev.site || ev.Site || "").trim(),
      linktree: (ev.linktree || "").trim(),
      logo: (ev.logo || "").trim(),
      masquer: (ev.masquer || "").trim(),
      // Nom de colonne pas encore confirmé pour cet onglet géré
      // manuellement — "contacts" ou "contact" par cohérence avec les
      // autres onglets ; à corriger si le préremplissage ne fonctionne pas.
      contact: (ev.contacts || ev.contact || "").trim(),
      // Identifiant technique invisible (colonne "id", ex-"id_soumis") —
      // utilisé pour le lien "Mettre à jour" prérempli, permet à
      // l'automatisation de retrouver la bonne ligne (voir codegsappscript.gs,
      // trouverLigneParId).
      id: (ev.id || "").trim(),
      // Chantier "date de dernière mise à jour" (2026-09-19) — voir
      // normalizeEvent() pour le détail du mécanisme.
      derniereMaj: (ev.derniere_maj || "").trim(),
      aConfirmer: (ev.a_confirmer || "").trim().toLowerCase() === "oui",
      aConfirmerDetails: (ev.a_confirmer_details || "").trim(),
      // Horaire (2026-12-24) : chemin de l'image dans le dépôt (colonne "calendrier").
      calendrier: (ev.calendrier || "").trim()
    };
  }

  function sortEvents(events) {
    return [...events].sort((a, b) => {
      if (a.hors_saison && !b.hors_saison) return 1;
      if (!a.hors_saison && b.hors_saison) return -1;
      if (a.hors_saison && b.hors_saison) return 0;
      if (!a.dateObj && !b.dateObj) return 0;
      if (!a.dateObj) return 1;
      if (!b.dateObj) return -1;
      return a.dateObj - b.dateObj;
    });
  }

  // ------------------------------
  // Favoris personnels — stockés dans le navigateur (localStorage),
  // aucun compte requis. Un favori identifie un SPECTACLE (titre +
  // ville), pas une date précise : favoriser une ligue reste valide
  // semaine après semaine, peu importe la prochaine date affichée.
  // ------------------------------
const FAVORIS_KEY = "boussoleFavoris";

  function getFavoris() {
    try {
      const brut = localStorage.getItem(FAVORIS_KEY);
      return brut ? JSON.parse(brut) : [];
    } catch (err) {
      return [];
    }
  }

  function estFavori(ev) {
    return getFavoris().includes(favKey(ev));
  }

  function toggleFavori(ev) {
    const cle = favKey(ev);
    const favoris = getFavoris();
    const index = favoris.indexOf(cle);
    if (index === -1) {
      favoris.push(cle);
    } else {
      favoris.splice(index, 1);
    }
    localStorage.setItem(FAVORIS_KEY, JSON.stringify(favoris));
  }

  // Construit le lien de partage — partage.html lira le paramètre
  // "liste" pour savoir quels spectacles afficher.
  // Lien court (2026-11-24) : les 8 premiers caractères de l'id technique
  // de chaque fiche favorite, séparés par des points (ex. ?f=4963ff26.a1b2c3d4).
  // Repli sur l'ancien format "liste=" si aucune fiche favorite n'a d'id.
  function buildLienPartage() {
    const favoris = getFavoris();
    const basePath = window.location.pathname.replace(/index\.html$/, "");
    const base = `${window.location.origin}${basePath}partage.html`;
    const idsCourts = [...new Set(
      (window.eventsData || [])
        .filter(ev => ev.id && favoris.includes(favKey(ev)))
        .map(ev => ev.id.slice(0, 8))
    )];
    if (idsCourts.length) return `${base}?f=${idsCourts.join(".")}`;
    return `${base}?liste=${encoderListePartage(favoris)}`;
  }

  // ------------------------------
  // Construction du lien pré-rempli vers le formulaire de mise à jour
  // ------------------------------
  const UPDATE_FORM_BASE_URL = "https://docs.google.com/forms/d/e/1FAIpQLSeeG383L2VpTt35NXd0jXH4AvrzhJ96qmkB5olkguPDPA4kzg/viewform";

  // Section "Spectacles et Ligues" du formulaire de mise à jour
  const UPDATE_ENTRIES_SPECTACLE = {
    typeContenu: "630150997", // valeur attendue : "Spectacles et Ligues"
    idTechnique: "421614305", // champ commun "ID technique (NE PAS MODIFIER)"
    nom: "1747047438",
    type: "1447261349",
    description: "1367352150",
    frequence: "1589486784",
    dateDebut: "1986354405",
    dateFin: "775060780",
    datesMultiples: "1984819215",
    lieu: "1649261882",
    adresse: "1328673551",
    ville: "1074437143",
    heure: "1777107234",
    soirOff: "1025434590", // "Soirée(s) de Relâche ?" — préremplie depuis 2026-12-15 (Bug I)
    langue: "523643560",
    billet: "1782382116",
    prix: "987619274",
    instagram: "357239419",
    facebook: "1532376572",
    site: "841564403",
    linktree: "7399501",
    logo: "1504614778",
    contact: "1926843148",
    auProfitDe: "1938634277",
    auProfitDeLien: "1595356125",
    publicCible: "1944362965"
  };

  // Section "Festivals et Tournois" du formulaire de mise à jour
      const UPDATE_ENTRIES_FESTIVAL = {
    typeContenu: "630150997", // valeur attendue : "Festivals et Tournois" (à confirmer)
    idTechnique: "421614305", // champ commun "ID technique (NE PAS MODIFIER)", même entry ID que Spectacle/Audition
    nom: "1383275963",
    type: "486472793",
    description: "555071293",
    dateDebut: "488876264",
    dateFin: "212893064",
    dateLimiteInscription: "1809196406",
    ville: "729949662",
    instagram: "1489298568",
    facebook: "76020231",
    site: "712098918",
    linktree: "4334897",
    logo: "829401794",
    contact: "1620634128"
  };
// Section "Audition" du formulaire de mise à jour
  const UPDATE_ENTRIES_AUDITION = {
    typeContenu: "630150997", // valeur attendue : "Audition"
    idTechnique: "421614305", // champ commun "ID technique (NE PAS MODIFIER)"
    nom: "1902398208",
    description: "59675833",
    dateHeure: "1978334466", // champ combiné Date + heure
    lieu: "723146400",
    adresse: "1663893641",
    ville: "1683640709",
    dateLimiteInscription: "381550761",
    auditionPublique: "1810270296",
    langue: "782551135",
    billet: "1802660762",
    prix: "1262326523",
    instagram: "1930296824",
    facebook: "1510341920",
    site: "714323841",
    linktree: "262686603",
    logo: "1209060793",
    contact: "1502997989",
    plusieursJours: "470743948",
    campSelection: "239400010"
    
  };

  function estAudition(ev) {
    return ev.types.some(t => t.toLowerCase() === "audition");
  }

  function buildAuditionUpdateLink(ev) {
    const parts = [];
    const E = UPDATE_ENTRIES_AUDITION;
    const addParam = (key, val) => addParamTo(E, parts, key, val);

    addParam("typeContenu", "Audition");
    addParam("idTechnique", ev.id);
    addParam("nom", ev.titre);
    addParam("description", ev.description);

    // Étape 14 (2026-08-15) : une audition à dates multiples vit dans
    // Impro_Ponctuel (jamais dans un onglet de jour) — datesMultiplesRaw
    // contient alors ses vraies dates. On préremplit "Sur plusieurs
    // jours?" à "Oui" et la liste de dates dans ce cas ; sinon,
    // comportement inchangé (dateHeure combinée, une seule date).
    const estCampSelection = ev.source === "ponctuel" && ev.datesMultiplesRaw.length > 0;
    if (estCampSelection) {
      addParam("plusieursJours", "Oui");
      addParam("campSelection", ev.datesMultiplesRaw.join("\n"));
    } else {
      // Audition d'un seul jour (2026-12-24) : « Non » prérempli, sinon la
      // question restait vide. Date et heure au format exact de Google
      // Forms : « aaaa-mm-jj+HH:MM » (un + à la place de l'espace).
      addParam("plusieursJours", "Non");
      if (ev.date_debut) {
        const heure = (ev.heure || "").trim()
          .replace(/^(\d{1,2})\s*[h:]\s*(\d{2})?.*$/i, (m, h, mn) => `${h.padStart(2, "0")}:${mn || "00"}`);
        const dateHeure = `${toISODate(ev.date_debut)} ${heure}`.trim();
        parts.push(`entry.${E.dateHeure}=${encodeURIComponent(dateHeure).replace(/%20/g, "+").replace(/%3A/g, ":")}`);
      }
    }

    addParam("lieu", ev.lieu);
    addParam("adresse", ev.adresse);
    addParam("ville", ev.ville);
    addParam("dateLimiteInscription", toISODate(ev.dateLimiteInscriptionStr));
    addParam("auditionPublique", ev.auditionPublique);
    addParam("langue", ev.langue);
    addParam("billet", ev.billetRequis);
    addParam("prix", ev.prix);
    addParam("instagram", ev.instagram);
    addParam("facebook", ev.facebook);
    addParam("site", ev.site);
    addParam("linktree", ev.linktree);
    addParam("logo", ev.logo);

    return `${UPDATE_FORM_BASE_URL}?usp=pp_url&${parts.join("&")}`;
  }
  function tronquerTexte(texte, max) {
    if (!texte || texte.length <= max) return texte;
    const coupe = texte.slice(0, max);
    const dernierEspace = coupe.lastIndexOf(" ");
    const propre = dernierEspace > 0 ? coupe.slice(0, dernierEspace) : coupe;
    return propre.trim() + "…";
  }

  function toISODate(str) {
    if (!str) return "";
    const parts = str.split(/[-/]/);
    if (parts.length !== 3) return "";
    const [j, m, a] = parts;
    return `${a}-${m.padStart(2, "0")}-${j.padStart(2, "0")}`;
  }

  function addParamTo(entries, parts, entryKey, value) {
    if (value === undefined || value === null || value === "") return;
    parts.push(`entry.${entries[entryKey]}=${encodeURIComponent(value)}`);
  }

  function buildUpdateLink(ev) {
    const parts = [];
    const E = UPDATE_ENTRIES_SPECTACLE;
    const addParam = (key, val) => addParamTo(E, parts, key, val);

    addParam("typeContenu", "Spectacles et Ligues");
    addParam("idTechnique", ev.id);
    addParam("nom", ev.titre);
    ev.types.forEach(t => parts.push(`entry.${E.type}=${encodeURIComponent(t)}`));
    addParam("description", ev.description);
    addParam("lieu", ev.lieu);
    addParam("adresse", ev.adresse);
    addParam("ville", ev.ville);
    addParam("heure", ev.heure);
    addParam("langue", ev.langue);
    addParam("billet", ev.billetRequis);
    addParam("prix", ev.prix);
    addParam("instagram", ev.instagram);
    addParam("facebook", ev.facebook);
    addParam("site", ev.site);
    addParam("linktree", ev.linktree);
    addParam("logo", ev.logo);
    addParam("auProfitDe", ev.auProfitDe);
    addParam("auProfitDeLien", ev.auProfitDeLien);
    addParam("publicCible", PUBLIC_REPONSES[ev.public]);

    const estIrregulier = ev.frequence.toLowerCase() === "ponctuel" || (ev.source === "ponctuel" && !ev.frequence);

    if (estIrregulier) {
      addParam("frequence", "Irrégulier/Dates multiples");
      // Toutes les dates de ce spectacle vivent dans la même ligne
      // (colonnes date_spectacle1 à date_spectacle9) — on les prend
      // directement, plus besoin de chercher ailleurs dans les données.
      const dates = ev.datesMultiplesRaw.length ? ev.datesMultiplesRaw : (ev.date ? [ev.date] : []);
      const lignes = dates.map(d => `${d} | ${ev.heure} | ${ev.lieu} | ${ev.ville} | ${ev.adresse}`);
      addParam("datesMultiples", lignes.join("\n"));
    } else {
      addParam("frequence", ev.frequence);
      addParam("dateDebut", toISODate(ev.date_debut));
      addParam("dateFin", toISODate(ev.date_fin));
      addParam("soirOff", ev.soirsOff);
    }

    return `${UPDATE_FORM_BASE_URL}?usp=pp_url&${parts.join("&")}`;
  }

  function buildFestivalUpdateLink(f) {
    const parts = [];
    const E = UPDATE_ENTRIES_FESTIVAL;
    const addParam = (key, val) => addParamTo(E, parts, key, val);

    addParam("typeContenu", "Festivals et Tournois");
    addParam("idTechnique", f.id);
    addParam("nom", f.nom);
    addParam("type", f.type);
    addParam("description", f.description);
    addParam("dateDebut", toISODate(f.dateDebutStr));
    addParam("dateFin", toISODate(f.dateFinStr));
    addParam("dateLimiteInscription", toISODate(f.dateLimiteStr));
    addParam("ville", f.ville);
    addParam("instagram", f.instagram);
    addParam("facebook", f.facebook);
    addParam("site", f.site);
    addParam("linktree", f.linktree);
    addParam("logo", f.logo);

    return `${UPDATE_FORM_BASE_URL}?usp=pp_url&${parts.join("&")}`;
  }

  // ------------------------------
  // Export de fiche en image "story" (format vertical, partageable) —
  // capture le gabarit caché #story-template avec html2canvas, pensé
  // pour être envoyé aux groupes annoncés ou publié sur les réseaux.
  // ------------------------------
  let storyObjectUrl = null;

  function construireDonneesStory(item, estFestival) {
    if (estFestival) {
      const plageDates = item.dateFinStr && item.dateFinStr !== item.dateDebutStr
        ? `${item.dateDebutStr} au ${item.dateFinStr}`
        : item.dateDebutStr;
      return {
        logo: item.logo,
        tagsHtml: `<span class="tag ${item.type}">${item.type}</span><span class="tag ville">${item.ville}</span>`,
        titre: item.nom,
        description: item.description,
        meta: plageDates ? [`<li><span class="icon">📅</span> ${plageDates}</li>`] : [],
        deadlineHtml: item.dateLimiteStr
          ? `📌 Date limite d'inscription : <strong>${item.dateLimiteStr}</strong>`
          : "",
        billetHtml: "",
        festivalHtml: "",
        beneficeHtml: ""
      };
    }

    const typeTagsHtml = item.types.map(t => `<span class="tag ${t}">${t}</span>`).join("");
    const langueTagHtml = item.langue ? `<span class="tag ${item.langue}">${item.langue}</span>` : "";
    const tagsHtml = `${typeTagsHtml}<span class="tag ville">${item.ville}</span>${langueTagHtml}`;

    const lieuHtml = item.adresse
      ? `<a href="${buildLienCarte(item.adresse)}">${item.lieu}</a>`
      : item.lieu;

    const meta = [];
    if (item.date) meta.push(`<li><span class="icon">📅</span> ${JOURS_LABELS[item.jour] ? JOURS_LABELS[item.jour] + " · " : ""}${item.date}</li>`);
    if (item.heure) meta.push(`<li><span class="icon">🕒</span> ${item.heure}</li>`);
    if (item.lieu) meta.push(`<li><span class="icon">📍</span> ${lieuHtml}</li>`);

    const estAud = estAudition(item);
    const billetLignes = [];
    if (estAud && item.auditionPublique.toLowerCase() === "oui") billetLignes.push("Audition avec public");
    if (item.billetRequis) billetLignes.push(`Billet requis : <strong>${item.billetRequis}</strong>`);
    if (item.prix) billetLignes.push(`Prix : <strong>${item.prix}</strong>`);
    const billetHtml = (estAud && item.auditionPublique.toLowerCase() === "non")
      ? "Audition sans public"
      : billetLignes.join(" - ");

    return {
      logo: item.logo,
      tagsHtml,
      titre: item.titre,
      description: item.description,
      meta,
      deadlineHtml: (estAud && item.dateLimiteInscriptionStr)
        ? `📌 Date limite d'inscription : <strong>${item.dateLimiteInscriptionStr}</strong>`
        : "",
      billetHtml,
      festivalHtml: item.festival
        ? `🎪 Fait partie de la programmation du <strong>${item.festival}</strong>`
        : "",
      beneficeHtml: item.auProfitDe
        ? `💝 Au profit de <strong>${item.auProfitDe}</strong>`
        : ""
    };
  }

  function remplirGabaritStory(data) {
    const template = document.getElementById("story-template");
    const topEl = document.getElementById("story-top");
    const tagsEl = document.getElementById("story-tags");
    const titreEl = document.getElementById("story-titre");
    const descEl = document.getElementById("story-desc");
    const metaEl = document.getElementById("story-meta");
    const deadlineEl = document.getElementById("story-deadline");
    const billetEl = document.getElementById("story-billet");

    if (data.logo) {
      topEl.style.backgroundImage = `url("${data.logo}")`;
      topEl.hidden = false;
      template.classList.remove("story-template--sans-logo");
    } else {
      topEl.style.backgroundImage = "";
      topEl.hidden = true;
      template.classList.add("story-template--sans-logo");
    }

    tagsEl.innerHTML = data.tagsHtml || "";
    titreEl.textContent = data.titre || "";
    const festivalEl = document.getElementById("story-festival");
    const beneficeEl = document.getElementById("story-benefice");
    festivalEl.innerHTML = data.festivalHtml || "";
    festivalEl.hidden = !data.festivalHtml;
    beneficeEl.innerHTML = data.beneficeHtml || "";
    beneficeEl.hidden = !data.beneficeHtml;
    descEl.textContent = data.description ? tronquerTexte(data.description, 280) : "";
    descEl.hidden = !data.description;
    metaEl.innerHTML = data.meta.join("");
    deadlineEl.innerHTML = data.deadlineHtml || "";
    deadlineEl.hidden = !data.deadlineHtml;
    billetEl.innerHTML = data.billetHtml || "";
    billetEl.hidden = !data.billetHtml;
  }

  function genererStory(item, estFestival, bouton) {
    if (typeof html2canvas === "undefined") {
      alert("La génération d'image n'est pas disponible pour l'instant. Réessaie dans un instant.");
      return;
    }

    const data = construireDonneesStory(item, estFestival);
    remplirGabaritStory(data);

    const texteOriginal = bouton.textContent;
    bouton.disabled = true;
    bouton.textContent = "Génération...";

    const template = document.getElementById("story-template");
    html2canvas(template, { scale: 2, useCORS: true, backgroundColor: "#0a0a0c" })
      .then(canvas => canvas.toBlob(blob => {
        bouton.disabled = false;
        bouton.textContent = texteOriginal;
        if (!blob) return;
        ouvrirStoryModal(blob, data.titre);
      }))
      .catch(err => {
        console.error("Erreur de génération de la story:", err);
        bouton.disabled = false;
        bouton.textContent = texteOriginal;
        alert("La génération de l'image a échoué. Réessaie, ou vérifie que le logo se charge bien.");
      });
  }

  function ouvrirStoryModal(blob, titre) {
    if (storyObjectUrl) URL.revokeObjectURL(storyObjectUrl);
    storyObjectUrl = URL.createObjectURL(blob);

    const modal = document.getElementById("story-modal");
    const img = document.getElementById("story-preview-img");
    const downloadBtn = document.getElementById("story-download-btn");
    const shareBtn = document.getElementById("story-share-btn");

    img.src = storyObjectUrl;
    const nomFichier = `boussole-${(titre || "spectacle").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;

    downloadBtn.onclick = () => {
      const a = document.createElement("a");
      a.href = storyObjectUrl;
      a.download = nomFichier;
      a.click();
    };

    const fichierPartage = new File([blob], nomFichier, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [fichierPartage] })) {
      shareBtn.hidden = false;
      shareBtn.onclick = () => {
        navigator.share({ files: [fichierPartage], title: titre || "La Boussole de l'Impro" }).catch(() => {});
      };
    } else {
      shareBtn.hidden = true;
    }

    modal.classList.add("open");
  }

  function fermerStoryModal() {
    document.getElementById("story-modal").classList.remove("open");
  }

  const storyModal = document.getElementById("story-modal");
  if (storyModal) {
    storyModal.addEventListener("click", (e) => {
      if (e.target.matches(".story-modal-close") || e.target === storyModal) {
        fermerStoryModal();
      }
    });
  }
 
  // ------------------------------
  // Publication automatique des stories (robot GitHub Actions) — permet
  // de générer, sans clic, l'image story de chaque spectacle du jour, avec
  // exactement le même gabarit que le bouton "📸 Créer une story".
  // ------------------------------
  window.storyAuto = {
    evenementsDuJour() {
      if (!window.eventsData) return null;
      const aujourdhui = new Date();
      aujourdhui.setHours(0, 0, 0, 0);
      return window.eventsData.filter(ev =>
        !ev.hors_saison && ev.dateObj && ev.dateObj.getTime() === aujourdhui.getTime()
      );
    },
    genererImage(index) {
      const ev = this.evenementsDuJour()[index];
      remplirGabaritStory(construireDonneesStory(ev, false));
      const template = document.getElementById("story-template");
      return html2canvas(template, { scale: 2, useCORS: true, backgroundColor: "#0a0a0c" })
        .then(canvas => canvas.toDataURL("image/png"));
    }
  };
  const LANGUE_LABELS = { FR: "Français", ENG: "Anglais" };
  function populateFilters() {
    const types = new Set();
    const villes = new Set();
    const langues = new Set();
    window.eventsData.forEach(ev => {
      ev.types.forEach(t => types.add(t));
      if (ev.ville) villes.add(ev.ville);
      if (ev.langue) langues.add(ev.langue);
    });
    fillSelect(document.getElementById("filter-type"), types, "Type : Tous");
    fillSelect(document.getElementById("filter-ville"), villes, "Ville : Toutes");
    fillSelect(document.getElementById("filter-langue"), langues, "Langue : Toutes", v => LANGUE_LABELS[v] || v);
  }
  
  function fillSelect(select, values, placeholder, labelFn) {
    if (!select) return;
    const getLabel = labelFn || (v => v);
    select.innerHTML = `<option value="">${placeholder}</option>`;
    [...values].sort().forEach(v => {
      select.innerHTML += `<option value="${v}">${getLabel(v)}</option>`;
    });
  }

  function wireFilterEvents() {
    // "Pour enfants" et "Soirées-bénéfice" : peu de fiches, donc on montre
    // tous les jours d'un coup, comme pour la recherche (2026-12-28).
    const filtreCaracteristique = document.getElementById("filter-benefice");
    if (filtreCaracteristique) {
      filtreCaracteristique.addEventListener("change", () => {
        if (!["enfants", "benefice"].includes(filtreCaracteristique.value)) return;
        currentDay = "tous";
        document.querySelectorAll(".day-btn").forEach(btn => {
          btn.classList.toggle("active", btn.dataset.day === "tous");
        });
      });
    }
    ["filter-type", "filter-ville", "filter-langue", "filter-hs", "filter-benefice"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", rafraichirAffichage);
    });
  }

  // Applique les filtres communs (type / ville / hors-saison) à un
  // ensemble d'événements déjà pré-filtré (par jour ou par plage de dates)
// Terme de recherche actif, normalisé (minuscules, espaces superflus
  // retirés) — utilisé à la fois pour les spectacles et les festivals.
  function getTermeRecherche() {
    return (document.getElementById("filter-recherche")?.value || "").trim().toLowerCase();
  }

 function appliquerFiltresCommuns(events) {
    const typeFilter = document.getElementById("filter-type")?.value || "";
    const villeFilter = document.getElementById("filter-ville")?.value || "";
    const langueFilter = document.getElementById("filter-langue")?.value || "";
    const hsFilter = document.getElementById("filter-hs")?.value || "";
    const beneficeFilter = document.getElementById("filter-benefice")?.value || "";
    const terme = getTermeRecherche();

    let resultat = events;
    if (typeFilter) resultat = resultat.filter(ev => ev.types.includes(typeFilter));
    if (villeFilter) resultat = resultat.filter(ev => ev.ville === villeFilter);
    if (langueFilter) resultat = resultat.filter(ev => ev.langue === langueFilter);
   if (hsFilter === "hide") resultat = resultat.filter(ev => !ev.hors_saison);
    if (hsFilter === "only") resultat = resultat.filter(ev => ev.hors_saison);
    // Filtre "Caractéristiques" (2026-12-26) : l'id reste "filter-benefice".
    if (beneficeFilter === "enfants") resultat = resultat.filter(ev => ev.public === "Enfants");
    if (beneficeFilter === "benefice") resultat = resultat.filter(ev => ev.auProfitDe);
    if (beneficeFilter === "masquer18") resultat = resultat.filter(ev => ev.public !== "18+");
    if (terme) {
      resultat = resultat.filter(ev =>
        ev.titre.toLowerCase().includes(terme) ||
        ev.description.toLowerCase().includes(terme) ||
        ev.lieu.toLowerCase().includes(terme) ||
        ev.ville.toLowerCase().includes(terme) ||
        ev.festival.toLowerCase().includes(terme) ||
        ev.auProfitDe.toLowerCase().includes(terme)
      );
    }
    return resultat;
  }

  // Barre "Partager mes favoris" — visible seulement dans la vue Mes
  // favoris, et seulement s'il y a au moins un favori à partager.
  function afficherBarrePartage() {
    const bar = document.getElementById("partage-favoris-bar");
    if (!bar) return;

    if (currentDay !== "favoris" || getFavoris().length === 0) {
      bar.innerHTML = "";
      return;
    }

    bar.innerHTML = `<button id="partager-favoris-btn" class="partager-favoris-btn" type="button">🔗 Partager mes favoris</button>`;
    const btn = document.getElementById("partager-favoris-btn");
    const texteDefaut = btn.textContent;
    btn.addEventListener("click", () => {
      navigator.clipboard.writeText(buildLienPartage())
        .then(() => {
          btn.textContent = "Lien copié ✓";
          setTimeout(() => { btn.textContent = texteDefaut; }, 2000);
        })
        .catch(() => {
          btn.textContent = "Erreur, réessaie";
          setTimeout(() => { btn.textContent = texteDefaut; }, 2000);
        });
    });
  }

  // ------------------------------
  // Rendu principal — s'adapte au mode courant (jour ou plage de dates)
  // ------------------------------
  // ------------------------------
  // Rendu principal — combine jour (ou "tous") ET plage de dates,
  // en plus des filtres communs (type / ville / hors-saison)
  // ------------------------------
  function rafraichirAffichage() {
    if (!window.eventsData) return;

    afficherBarrePartage();

    const typeGroup = document.getElementById("type-filter-group");
    const hsGroup = document.getElementById("hs-filter-group");
    const langueGroup = document.getElementById("langue-filter-group");
    const beneficeGroup = document.getElementById("benefice-filter-group");

    if (currentDay === "festivals") {
      // Les filtres Type, Langue et Hors saison ne s'appliquent pas aux
      // festivals/tournois (concepts différents) — on les masque, mais on
      // garde Ville et la plage de dates, qui restent pertinents.
      if (typeGroup) typeGroup.hidden = true;
      if (hsGroup) hsGroup.hidden = true;
      if (langueGroup) langueGroup.hidden = true;
      if (beneficeGroup) beneficeGroup.hidden = true;
      afficherFestivals();
      return;
    }

    if (typeGroup) typeGroup.hidden = false;
    if (hsGroup) hsGroup.hidden = false;
    if (langueGroup) langueGroup.hidden = false;
    if (beneficeGroup) beneficeGroup.hidden = false;
    let base = currentDay === "tous"
      ? window.eventsData
      : currentDay === "favoris"
      ? window.eventsData.filter(ev => estFavori(ev))
      : window.eventsData.filter(ev => ev.jour === currentDay);

    // Règle de base non contournable : un événement à date connue et
    // révolue ne s'affiche plus jamais, peu importe ce que contiennent les
    // champs "Du"/"Au" — même si un visiteur les vide manuellement.
    //
    // Exception : les spectacles à fréquence VRAIMENT récurrente
    // (Hebdomadaire / Bi-Mensuel / Mensuel) qui sont hors saison restent
    // affichés avec le badge "Hors saison" — c'est une info utile (la
    // ligue existe, reviendra plus tard). Mais un spectacle "Unique" ou
    // "Ponctuel" devenu hors saison, lui, ne reviendra jamais : il doit
    // disparaître complètement, pas juste être tagué hors saison.
    const FREQUENCES_RECURRENTES = ["hebdomadaire", "bi-mensuel", "mensuel"];
    const minuitAujourdhui = new Date();
    minuitAujourdhui.setHours(0, 0, 0, 0);
    base = base.filter(ev => {
      if (ev.hors_saison) {
        const estRecurrent = FREQUENCES_RECURRENTES.includes(ev.frequence.toLowerCase());
        // Spectacle Ponctuel hors saison : reste visible (badge "Hors
        // saison") tant que la colonne a_retirer du Sheet ne vaut pas
        // "X" — c'est-à-dire tant qu'il n'a jamais eu de vraie date
        // passée non renouvelée.
        const ponctuelQuiRevient = ev.source === "ponctuel" && ev.aRetirer.toLowerCase() !== "x";
        return estRecurrent || ponctuelQuiRevient;
      }
      if (!ev.dateObj) return true; // date illisible : on ne masque pas par prudence
      return ev.dateObj >= minuitAujourdhui;
    });

    const debut = parseDate((filterDateStart?.value || "").trim());
    const fin = parseDate((filterDateEnd?.value || "").trim());

    if (debut || fin) {
      // Les hors saison n'ont pas de date connue et restent gérés
      // uniquement par leur propre filtre ("Hors saison"), jamais par la
      // plage de dates — sinon ils disparaîtraient silencieusement dès
      // que "Du" contient une valeur par défaut (aujourd'hui).
      base = base.filter(ev => {
        if (ev.hors_saison) return true;
        if (!ev.dateObj) return false;
        if (debut && ev.dateObj < debut) return false;
        if (fin && ev.dateObj > fin) return false;
        return true;
      });
    }

    const terme = getTermeRecherche();
    // Les festivals n'ont ni soirée-bénéfice ni public cible : pas de résultats
    // "bonus" festivals quand un de ces deux filtres est actif.
    const beneficeActif = ["enfants", "benefice"].includes(document.getElementById("filter-benefice")?.value || "");
    const festivalsCorrespondants = (terme && !beneficeActif)
      ? (window.festivalsData || []).filter(f =>
          f.nom.toLowerCase().includes(terme) ||
          f.description.toLowerCase().includes(terme) ||
          f.ville.toLowerCase().includes(terme)
        )
      : [];

    displayEvents(sortEvents(appliquerFiltresCommuns(base)), festivalsCorrespondants);
  }

  window.selectDay = function (day) {
    currentDay = day;
    document.querySelectorAll(".day-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.day === day);
    });
    if (filterRecherche) filterRecherche.value = "";
    // Comme la recherche : choisir un jour annule "Pour enfants" et
    // "Soirées-bénéfice" ("Masquer Bar ou lieu 18 ans et plus" reste actif).
    const filtreCaracteristique = document.getElementById("filter-benefice");
    if (filtreCaracteristique && ["enfants", "benefice"].includes(filtreCaracteristique.value)) filtreCaracteristique.value = "";
    rafraichirAffichage();
  };

  const JOURS_LABELS = {
    lundi: "Lundi", mardi: "Mardi", mercredi: "Mercredi", jeudi: "Jeudi",
    vendredi: "Vendredi", samedi: "Samedi", dimanche: "Dimanche"
  };

  // ------------------------------
  // Affichage du mode Festivals & Tournois
  // ------------------------------
  function afficherFestivals() {
    if (!window.festivalsData) {
      // Les données festivals arrivent en parallèle et peuvent ne pas
      // encore être chargées au moment où on clique sur l'onglet
      document.getElementById("events").innerHTML =
        `<p style="text-align:center; width:100%;">Chargement...</p>`;
      return;
    }

    const villeFilter = document.getElementById("filter-ville")?.value || "";
    const debut = parseDate((filterDateStart?.value || "").trim());
    const fin = parseDate((filterDateEnd?.value || "").trim());
    const terme = getTermeRecherche();

    let events = window.festivalsData;

    if (villeFilter) events = events.filter(f => f.ville === villeFilter);

    if (terme) {
      events = events.filter(f =>
        f.nom.toLowerCase().includes(terme) ||
        f.description.toLowerCase().includes(terme) ||
        f.ville.toLowerCase().includes(terme)
      );
    }

    if (debut || fin) {
      // Un festival "chevauche" la plage si sa fin n'est pas avant le
      // début de la plage, et son début n'est pas après la fin de la plage
      events = events.filter(f => {
        if (!f.dateDebutObj) return true; // dates retirées : festival « À venir », toujours affiché
        const finFestival = f.dateFinObj || f.dateDebutObj;
        if (fin && f.dateDebutObj > fin) return false;
        if (debut && finFestival < debut) return false;
        return true;
      });
    }

    events = [...events].sort((a, b) => {
      if (!a.dateDebutObj && !b.dateDebutObj) return 0;
      if (!a.dateDebutObj) return 1;
      if (!b.dateDebutObj) return -1;
      return a.dateDebutObj - b.dateDebutObj;
    });

    displayFestivals(events);
  }

 // Construit une fiche festival (élément DOM) — utilisée par
  // displayFestivals() (mode "Festivals & Tournois") ET par displayEvents()
  // (résultats de recherche qui incluent des festivals correspondants).
  function construireCarteFestival(f) {
    const card = document.createElement("div");
    card.className = "event-card festival-card";

    const logoHtml = f.logo
      ? `<div class="event-logo-wrapper"><img src="${f.logo}" alt="Logo ${f.nom}" loading="lazy" onerror="this.parentElement.style.display='none'"></div>`
      : "";

    const plageDates = f.dateFinStr && f.dateFinStr !== f.dateDebutStr
      ? `${f.dateDebutStr} au ${f.dateFinStr}`
      : (f.dateDebutStr || "À venir");

    const deadlineHtml = f.dateLimiteStr
      ? `<div class="festival-deadline">📌 Date limite d'inscription : <strong>${f.dateLimiteStr}</strong></div>`
      : "";

    const descriptionHtml = f.description
      ? `<p class="event-description">${tronquerTexte(f.description, 350)}</p>`
      : "";

    const liensSociaux = [];
    if (f.instagram) liensSociaux.push(`<a href="${f.instagram}" target="_blank" rel="noopener">Instagram</a>`);
    if (f.facebook) liensSociaux.push(`<a href="${f.facebook}" target="_blank" rel="noopener">Facebook</a>`);
    if (f.site) liensSociaux.push(`<a href="${f.site}" target="_blank" rel="noopener">Site web</a>`);
    if (f.linktree) liensSociaux.push(`<a href="${f.linktree}" target="_blank" rel="noopener">Linktree</a>`);
    const liensSociauxHtml = liensSociaux.length
      ? `<div class="social-links">${liensSociaux.join("")}</div>`
      : "";

    const derniereMajHtml = f.derniereMaj
      ? `<span class="derniere-maj">🔄 Mis à jour le ${f.derniereMaj}</span>`
      : "";
    const majLienHtml = `<div class="update-link"><a href="${buildFestivalUpdateLink(f)}" target="_blank" rel="noopener">Mettre à jour</a>${derniereMajHtml}</div>`;
    const storyBtnHtml = `<button class="story-link-btn" type="button">📸 Créer une story</button>`;
    const badgeAConfirmerHtml = f.aConfirmer
      ? `<div class="badges"><span class="badge badge-a-confirmer">Information à confirmer${f.aConfirmerDetails ? ` : ${f.aConfirmerDetails}` : ""}</span></div>`
      : "";
    // Horaire (2026-12-24) — image de l'horaire, sans lecture des dates.
    const horaireLienHtml = f.calendrier
      ? `<div class="calendrier-lien-wrapper"><a class="calendrier-lien" href="${f.calendrier}" target="_blank" rel="noopener">📋 Voir l'horaire</a></div>`
      : "";
    const horaireBtnHtml = f.id
      ? `<button class="calendrier-ajout-btn" type="button">📋 ${f.calendrier ? "Remplacer" : "Ajouter"} l'horaire</button>`
      : "";
    
    card.innerHTML = `
      ${logoHtml}
      <div class="event-card-body">
        <div class="tags">
          <span class="tag ${f.type}">${f.type}</span>
          <span class="tag ville">${f.ville}</span>
        </div>
        ${badgeAConfirmerHtml}
        <h3>${f.nom}</h3>
        ${descriptionHtml}
        <ul class="meta-list">
          <li><span class="icon">📅</span> ${plageDates}</li>
        </ul>
        ${horaireLienHtml}
             ${deadlineHtml}
               ${liensSociauxHtml}
        ${majLienHtml}
        ${storyBtnHtml}
        ${horaireBtnHtml}
      </div>
    `;
    const storyBtnFestival = card.querySelector(".story-link-btn");
    if (storyBtnFestival) {
      storyBtnFestival.addEventListener("click", () => genererStory(f, true, storyBtnFestival));
    }
    const horaireBtn = card.querySelector(".calendrier-ajout-btn");
    if (horaireBtn) {
      horaireBtn.addEventListener("click", () => ouvrirCalendrierModal({ id: f.id, titre: f.nom }, true));
    }
    const horaireLien = card.querySelector(".calendrier-lien");
    if (horaireLien) {
      horaireLien.addEventListener("click", (e) => {
        e.preventDefault();
        ouvrirLightbox(horaireLien.href, `Horaire — ${f.nom}`);
      });
    }
    return card;
  }

  function displayFestivals(festivals) {
    const container = document.getElementById("events");
    container.innerHTML = "";

    if (festivals.length === 0) {
      container.innerHTML = `<p style="text-align:center; width:100%;">Aucun festival ou tournoi trouvé avec ces filtres.</p>`;
      return;
    }

    festivals.forEach(f => container.appendChild(construireCarteFestival(f)));
  }

function displayEvents(events, festivalsSupplementaires = []) {
    const container = document.getElementById("events");
    container.innerHTML = "";

    if (events.length === 0 && festivalsSupplementaires.length === 0) {
      const messageVide = currentDay === "favoris"
        ? "Aucun favori pour l'instant. Clique sur le ♡ d'une fiche pour l'ajouter à tes favoris."
        : "Aucun spectacle trouvé avec ces filtres.";
      container.innerHTML = `<p style="text-align:center; width:100%;">${messageVide}</p>`;
      return;
    }

    events.forEach(ev => {
      const card = document.createElement("div");
      card.className = ev.hors_saison ? "event-card event-card--hors-saison" : "event-card";

      const lieuHtml = ev.adresse
        ? `<a href="${buildLienCarte(ev.adresse)}" target="_blank" rel="noopener">${ev.lieu}</a>`
        : ev.lieu;

      const billetLignes = [];
      if (estAudition(ev) && ev.auditionPublique.toLowerCase() === "oui") {
        billetLignes.push("Audition avec public");
      }
      if (ev.billetRequis) billetLignes.push(`Billet requis : <strong>${ev.billetRequis}</strong>`);
      if (ev.prix) billetLignes.push(`Prix : <strong>${ev.prix}</strong>`);
      const billetTexte = (estAudition(ev) && ev.auditionPublique.toLowerCase() === "non")
        ? `<div class="billet-requis">Audition sans public</div>`
        : (billetLignes.length ? `<div class="billet-requis">${billetLignes.join(" - ")}</div>` : "");

      const liensSociaux = [];
      if (ev.instagram) liensSociaux.push(`<a href="${ev.instagram}" target="_blank" rel="noopener">Instagram</a>`);
      if (ev.facebook) liensSociaux.push(`<a href="${ev.facebook}" target="_blank" rel="noopener">Facebook</a>`);
      if (ev.site) liensSociaux.push(`<a href="${ev.site}" target="_blank" rel="noopener">Site web</a>`);
      if (ev.linktree) liensSociaux.push(`<a href="${ev.linktree}" target="_blank" rel="noopener">Linktree</a>`);
      const liensSociauxHtml = liensSociaux.length
        ? `<div class="social-links">${liensSociaux.join("")}</div>`
        : "";

            const derniereMajHtml = ev.derniereMaj
        ? `<span class="derniere-maj">🔄 Mis à jour le ${ev.derniereMaj}</span>`
        : "";
      const majLienHtml = `<div class="update-link"><a href="${estAudition(ev) ? buildAuditionUpdateLink(ev) : buildUpdateLink(ev)}" target="_blank" rel="noopener">Mettre à jour</a>${derniereMajHtml}</div>`;
      const storyBtnHtml = `<button class="story-link-btn" type="button">📸 Créer une story</button>`;
      const logoHtml = ev.logo
        ? `<div class="event-logo-wrapper"><img src="${ev.logo}" alt="Logo ${ev.titre}" loading="lazy" onerror="this.parentElement.style.display='none'"></div>`
        : "";

      const typeTagsHtml = ev.types.map(t => `<span class="tag ${t}">${t}</span>`).join("");
      const langueTagHtml = ev.langue ? `<span class="tag ${ev.langue}">${ev.langue}</span>` : "";

     const descriptionHtml = ev.description
        ? `<p class="event-description">${tronquerTexte(ev.description, 350)}</p>`
        : "";

      const badges = [];
      if (ev.hors_saison) badges.push(`<span class="badge badge-hors-saison">Hors saison</span>`);
      if (ev.aConfirmer) badges.push(`<span class="badge badge-a-confirmer">Information à confirmer${ev.aConfirmerDetails ? ` : ${ev.aConfirmerDetails}` : ""}</span>`);
      const badgesHtml = badges.length ? `<div class="badges">${badges.join("")}</div>` : "";

      const deadlineHtml = (estAudition(ev) && ev.dateLimiteInscriptionStr)
        ? `<div class="festival-deadline">📌 Date limite d'inscription : <strong>${ev.dateLimiteInscriptionStr}</strong></div>`
        : "";

      // Soirée-bénéfice (2026-11-08) — miroir de la mention festival. Le
      // lien reçoit "https://" s'il a été soumis sans (ex. "www.organisme.org"),
      // sinon le navigateur le traiterait comme un lien interne au site.
      const lienBenefice = ev.auProfitDeLien && !/^https?:\/\//i.test(ev.auProfitDeLien)
        ? `https://${ev.auProfitDeLien}`
        : ev.auProfitDeLien;
      const nomBeneficiaireHtml = lienBenefice
        ? `<a href="${lienBenefice}" target="_blank" rel="noopener">${ev.auProfitDe}</a>`
        : ev.auProfitDe;
      const beneficeHtml = ev.auProfitDe
        ? `<div class="benefice-badge">💝 Au profit de <strong>${nomBeneficiaireHtml}</strong></div>`
        : "";
      // Calendrier de saison (2026-12-15) ; pour une audition, « horaire »
      // (2026-12-24). Le bouton exige un id pour retrouver la fiche.
      const estHoraire = estAudition(ev);
      const calendrierLienHtml = ev.calendrier
        ? `<div class="calendrier-lien-wrapper"><a class="calendrier-lien" href="${ev.calendrier}" target="_blank" rel="noopener">${estHoraire ? "📋 Voir l'horaire" : "📅 Voir le calendrier"}</a></div>`
        : "";
      // Pas pour un spectacle unique (une seule date) : pas de saison à montrer.
      // Une audition (souvent « Unique ») peut quand même avoir un horaire.
      const estUnique = ev.frequence.toLowerCase() === "unique";
      const calendrierBtnHtml = (ev.id && (estHoraire || !estUnique))
        ? `<button class="calendrier-ajout-btn" type="button">${estHoraire ? "📋" : "📅"} ${ev.calendrier ? "Remplacer" : "Ajouter"} ${estHoraire ? "l'horaire" : "le calendrier"}</button>`
        : "";
      const favoriActif = estFavori(ev);
      const favoriBtnHtml = `<button class="favori-btn${favoriActif ? " favori-btn--actif" : ""}" type="button" aria-label="${favoriActif ? "Retirer des favoris" : "Ajouter aux favoris"}">${favoriActif ? "♥" : "♡"}</button>`;

      card.innerHTML = `
        ${favoriBtnHtml}
        ${logoHtml}
        <div class="event-card-body">
          <div class="tags">
            ${typeTagsHtml}
            <span class="tag ville">${ev.ville}</span>
            ${langueTagHtml}
          </div>
          ${badgesHtml}
          <h3>${ev.titre}</h3>
          ${ev.festival ? `<div class="festival-badge">🎪 Fait partie de la programmation du <strong>${ev.festival}</strong></div>` : ""}
          ${beneficeHtml}
          ${publicMentionHtml(ev)}
          ${descriptionHtml}
          <ul class="meta-list">
            <li><span class="icon">📅</span> ${JOURS_LABELS[ev.jour] ? JOURS_LABELS[ev.jour] + " · " : ""}${ev.date || "À venir"}</li>
            ${ev.heure ? `<li><span class="icon">🕒</span> ${ev.heure}</li>` : ""}
            <li><span class="icon">📍</span> ${lieuHtml}</li>
           
        </ul>
          ${calendrierLienHtml}
          ${deadlineHtml}
          ${billetTexte}
          ${liensSociauxHtml}
          ${majLienHtml}
          ${storyBtnHtml}
          ${calendrierBtnHtml}
        </div>
      `;
      const favoriBtn = card.querySelector(".favori-btn");
      if (favoriBtn) {
        favoriBtn.addEventListener("click", () => {
          toggleFavori(ev);
          rafraichirAffichage();
        });
      }
      const storyBtn = card.querySelector(".story-link-btn");
      if (storyBtn) {
        storyBtn.addEventListener("click", () => genererStory(ev, false, storyBtn));
      }
      const calendrierBtn = card.querySelector(".calendrier-ajout-btn");
      if (calendrierBtn) {
        calendrierBtn.addEventListener("click", () => ouvrirCalendrierModal(ev, estHoraire));
      }
      const calendrierLien = card.querySelector(".calendrier-lien");
      if (calendrierLien) {
        calendrierLien.addEventListener("click", (e) => {
          e.preventDefault();
          ouvrirLightbox(calendrierLien.href, `${estHoraire ? "Horaire" : "Calendrier"} — ${ev.titre}`);
        });
      }
      container.appendChild(card);
    });

    festivalsSupplementaires.forEach(f => container.appendChild(construireCarteFestival(f)));
  }
});
