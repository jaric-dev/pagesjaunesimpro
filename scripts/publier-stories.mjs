// ------------------------------
// Publication automatique des stories du jour sur la Page Facebook
// Projets Oh? — lancé chaque matin par la GitHub Action
// .github/workflows/stories-facebook.yml.
//
// 1. Ouvre le vrai site dans un Chrome invisible (Puppeteer), à l'heure
//    de Québec, pour que "aujourd'hui" soit le bon jour.
// 2. Demande à window.storyAuto (script.js) les spectacles du jour et
//    l'image story de chacun — même gabarit que le bouton "📸 Créer une story".
// 3. Publie chaque image en story via l'API Meta : téléversement de la
//    photo sans la publier, puis publication comme story.
//
// Mode test (MODE_TEST=true) : génère les images dans le dossier
// stories-generees/ sans rien publier sur Facebook.
// ------------------------------
import puppeteer from "puppeteer";
import { mkdir, writeFile } from "node:fs/promises";

const URL_SITE = "https://boussole.projetsoh.ca/";
const GRAPH = "https://graph.facebook.com/v25.0";
const PAGE_ID = process.env.FB_PAGE_ID;
const PAGE_TOKEN = process.env.FB_PAGE_TOKEN;
async function lireGraph(chemin, params) {
  const qs = new URLSearchParams({ ...params, access_token: PAGE_TOKEN });
  const reponse = await fetch(`${GRAPH}/${chemin}?${qs}`);
  const json = await reponse.json();
  if (!reponse.ok || json.error) {
    throw new Error(`Erreur Meta (${chemin}) : ${JSON.stringify(json.error || json)}`);
  }
  return json;
}
// Mentions Instagram (2026-11-29) : extrait le nom de compte de la colonne
// "instagram" du Sheet (lien complet, "@compte" ou "compte" seul). Renvoie ""
// si rien d'utilisable (lien vers une publication, page web, etc.).
function nomCompteInstagram(valeur) {
  const v = String(valeur || "").trim();
  if (!v) return "";
  const lien = v.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i);
  const nom = lien ? lien[1] : v.replace(/^@/, "");
  if (!/^[A-Za-z0-9._]{1,30}$/.test(nom)) return "";
  if (["p", "reel", "reels", "stories", "explore", "tv"].includes(nom.toLowerCase())) return "";
  return nom;
}

async function creerConteneurStory(urlImage, compteMentionne) {
  const params = { image_url: urlImage, media_type: "STORIES", access_token: PAGE_TOKEN };
  if (compteMentionne) params.user_tags = JSON.stringify([{ username: compteMentionne }]);
  return appelGraph(`${IG_USER_ID}/media`, new URLSearchParams(params));
}
// Instagram va chercher l'image à une adresse publique, et exige du JPEG :
// on réutilise la copie que Facebook vient d'héberger (servie en JPEG).
async function publierStoryInstagram(photoId, compteMentionne) {
  const infos = await lireGraph(photoId, { fields: "images" });
  const urlImage = infos.images && infos.images[0] && infos.images[0].source;
  if (!urlImage) throw new Error("adresse de l'image Facebook introuvable");

  // Si la mention est refusée (compte inexistant, privé, mal écrit), on
  // publie quand même la story, sans mention, plutôt que de tout perdre.
  let conteneur;
  try {
    conteneur = await creerConteneurStory(urlImage, compteMentionne);
  } catch (err) {
    if (!compteMentionne) throw err;
    console.warn(`⚠️ Mention @${compteMentionne} refusée, story publiée sans mention : ${err.message}`);
    conteneur = await creerConteneurStory(urlImage, "");
  }

  // Attendre qu'Instagram ait fini de récupérer l'image (max ~30 s)
  for (let essai = 0; essai < 10; essai++) {
    const etat = await lireGraph(conteneur.id, { fields: "status_code" });
    if (etat.status_code === "FINISHED") break;
    if (etat.status_code === "ERROR") throw new Error("Instagram n'a pas pu traiter l'image");
    await new Promise(r => setTimeout(r, 3000));
  }

  return appelGraph(`${IG_USER_ID}/media_publish`, new URLSearchParams({
    creation_id: conteneur.id, access_token: PAGE_TOKEN
  }));
}
const MODE_TEST = process.env.MODE_TEST === "true";
// Instagram (2026-11-28) : optionnel — si le secret IG_USER_ID est absent,
// le robot publie seulement sur Facebook, comme avant.
const IG_USER_ID = process.env.IG_USER_ID;

if (!MODE_TEST && (!PAGE_ID || !PAGE_TOKEN)) {
  console.error("FB_PAGE_ID ou FB_PAGE_TOKEN manquant dans les Secrets du dépôt.");
  process.exit(1);
}

async function appelGraph(chemin, corps) {
  const reponse = await fetch(`${GRAPH}/${chemin}`, { method: "POST", body: corps });
  const json = await reponse.json();
  if (!reponse.ok || json.error) {
    throw new Error(`Erreur Meta (${chemin}) : ${JSON.stringify(json.error || json)}`);
  }
  return json;
}

async function publierStory(pngBuffer, nomFichier, compteMentionne) {
  // Étape 1 : téléverser la photo sans la publier sur le fil de la Page
  const formulaire = new FormData();
  formulaire.append("source", new Blob([pngBuffer], { type: "image/png" }), nomFichier);
  formulaire.append("published", "false");
  formulaire.append("access_token", PAGE_TOKEN);
  const photo = await appelGraph(`${PAGE_ID}/photos`, formulaire);

  // Étape 2 : publier cette photo comme story
  const story = new URLSearchParams({ photo_id: photo.id, access_token: PAGE_TOKEN });
  const resultat = await appelGraph(`${PAGE_ID}/photo_stories`, story);

  // Étape 3 (2026-11-28) : la même image en story Instagram
  if (IG_USER_ID) {
    try {
      const ig = await publierStoryInstagram(photo.id, compteMentionne);
      resultat.instagram_id = ig.id;
    } catch (err) {
      throw new Error(`Facebook OK, mais Instagram en échec : ${err.message}`);
    }
  }
  return resultat;
}

const navigateur = await puppeteer.launch({ args: ["--no-sandbox"] });
let echecs = 0;

try {
  const page = await navigateur.newPage();
  await page.emulateTimezone("America/Toronto");
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(URL_SITE, { waitUntil: "networkidle0", timeout: 90000 });

  // Attendre que les 8 onglets du Sheet soient chargés
  await page.waitForFunction(
    () => window.storyAuto && window.storyAuto.evenementsDuJour() !== null,
    { timeout: 90000 }
  );

  const elements = await page.evaluate(() =>
    window.storyAuto.evenementsDuJour().map(ev => ({ titre: ev.titre, instagram: ev.instagram }))
  );
  const titres = elements.map(e => e.titre);
  console.log(`${titres.length} spectacle(s) aujourd'hui :`, titres);

  if (MODE_TEST) await mkdir("stories-generees", { recursive: true });

  // Ordre aléatoire, pour ne pas toujours mettre les mêmes spectacles en premier
  const ordre = titres.map((_, i) => i);
  for (let j = ordre.length - 1; j > 0; j--) {
    const k = Math.floor(Math.random() * (j + 1));
    [ordre[j], ordre[k]] = [ordre[k], ordre[j]];
  }

  for (const i of ordre) {
    const nomFichier = `story-${i + 1}-${titres[i].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-")}.png`;
    try {
      const dataUrl = await page.evaluate(index => window.storyAuto.genererImage(index), i);
      const png = Buffer.from(dataUrl.split(",")[1], "base64");

      if (MODE_TEST) {
        await writeFile(`stories-generees/${nomFichier}`, png);
        console.log(`✅ [TEST] Image générée : ${nomFichier}`);
      } else {
        const compte = nomCompteInstagram(elements[i].instagram);
        const resultat = await publierStory(png, nomFichier, compte);
        console.log(`✅ Story publiée : ${titres[i]} (Facebook ${resultat.post_id || "?"}${resultat.instagram_id ? ` + Instagram ${resultat.instagram_id}` : ""}${compte ? ` — mention @${compte}` : ""})`);
      }
    } catch (err) {
      echecs++;
      console.error(`❌ Échec pour « ${titres[i]} » :`, err.message);
    }
  }
} finally {
  await navigateur.close();
}

// Un échec fait échouer l'exécution → GitHub envoie un courriel d'avertissement
if (echecs > 0) {
  console.error(`${echecs} story(s) en échec.`);
  process.exit(1);
}
