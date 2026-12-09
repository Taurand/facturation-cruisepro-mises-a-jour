/* Formulaire public d'inscription à une visite de navire.
   Il n'a accès qu'à deux fonctions de la base : lire la visite correspondant au lien, et s'y inscrire. */
(() => {
  const CONFIG = window.CRUISEPRO || {};
  const $ = (id) => document.getElementById(id);
  const montrer = (id, oui = true) => $(id).classList.toggle('cache', !oui);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const dateLongue = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T12:00:00`);
    return `${d.toLocaleDateString('fr-FR', { weekday: 'long' })} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  };
  const jeton = new URLSearchParams(location.search).get('v') || '';
  let visite = null;

  async function appeler(fonction, params) {
    // Aperçu sans base de données (?v=demo) : sert à vérifier la mise en page
    if (jeton === 'demo') {
      await new Promise((ok) => setTimeout(ok, 300));
      return fonction === 'visite_publique'
        ? { marque: 'Celebrity', navire: 'Xcel', date_visite: '2027-06-04', ville: 'Nice', texte_invitation: null, photo_url: null, ouvertes: true, places_restantes: 48,
            passeport_obligatoire: new URLSearchParams(location.search).has('passeport') }
        : { ok: true };
    }
    const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${fonction}`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseAnonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const corps = await r.json().catch(() => null);
    if (!r.ok) throw new Error((corps && corps.message) || 'Le service est momentanément indisponible. Réessayez dans quelques instants.');
    return corps;
  }

  function erreurVisite(message) {
    montrer('chargement', false);
    $('erreur-visite').textContent = message;
    montrer('erreur-visite');
  }

  function texteAuto(v) {
    const navire = [v.marque, v.navire].filter(Boolean).join(' ');
    return `Cruisepro a le plaisir de vous inviter à visiter le ${navire}${v.ville ? ` lors de son escale à ${v.ville}` : ''}${v.date_visite ? ` le ${dateLongue(v.date_visite)}` : ''}.\n\nPour vous inscrire, merci de remplir le formulaire ci-dessous. Les informations de votre pièce d'identité sont demandées par la compagnie pour vous permettre de monter à bord.`;
  }

  async function charger() {
    if (jeton !== 'demo' && !/^[0-9a-f-]{36}$/i.test(jeton)) return erreurVisite("Ce lien d'inscription est incomplet. Vérifiez que vous avez bien copié le lien en entier.");
    try { visite = await appeler('visite_publique', { p_jeton: jeton }); } catch (e) { return erreurVisite(e.message); }
    if (!visite) return erreurVisite("Cette visite n'existe pas ou n'est plus proposée. Vérifiez le lien reçu.");
    montrer('chargement', false);
    const navire = [visite.marque, visite.navire].filter(Boolean).join(' ');
    document.title = `Inscription — Visite du ${navire}`;
    $('titre').textContent = `Visite du ${navire}`;
    const infos = [];
    if (visite.date_visite) infos.push(['📅', dateLongue(visite.date_visite)]);
    if (visite.ville) infos.push(['📍', visite.ville]);
    if (visite.places_restantes !== null && visite.places_restantes !== undefined && visite.ouvertes) {
      infos.push(['👥', visite.places_restantes > 0 ? `${visite.places_restantes} place${visite.places_restantes > 1 ? 's' : ''} disponible${visite.places_restantes > 1 ? 's' : ''}` : 'Complet']);
    }
    $('infos').innerHTML = '';
    for (const [icone, texte] of infos) {
      const s = document.createElement('span');
      s.textContent = `${icone} ${texte}`;
      $('infos').appendChild(s);
    }
    $('invitation').textContent = visite.texte_invitation || texteAuto(visite);
    if (visite.photo_url && /^https:\/\//.test(visite.photo_url)) {
      const img = document.createElement('img');
      img.src = visite.photo_url; img.alt = `Le ${navire}`;
      $('photo').appendChild(img);
      montrer('photo');
    }
    if (visite.passeport_obligatoire) {
      // Seul le passeport est accepté pour cette visite
      const choix = $('type_piece');
      [...choix.options].filter((o) => o.value && o.value !== 'PASSEPORT').forEach((o) => o.remove());
      choix.value = 'PASSEPORT';
      $('aide-piece').innerHTML = '<b>Un passeport est obligatoire pour cette visite</b> (la carte d\'identité n\'est pas acceptée). Il doit être valide le jour de la visite et présenté à l\'embarquement.';
    }
    montrer('visite');
    if (!visite.ouvertes) {
      $('fermee').textContent = 'Les inscriptions à cette visite sont closes.';
      montrer('fermee');
    } else if (visite.places_restantes === 0) {
      $('fermee').textContent = 'Cette visite est complète : il ne reste plus de place.';
      montrer('fermee');
    } else {
      montrer('formulaire');
    }
  }

  function valeur(id) { return $(id).value.trim(); }

  $('formulaire').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('erreur-form');
    montrer('erreur-form', false);
    const manquants = [...$('formulaire').querySelectorAll('[required]')].filter((el) => (el.type === 'checkbox' ? !el.checked : !el.value.trim()));
    $('formulaire').querySelectorAll('.invalide').forEach((el) => el.classList.remove('invalide'));
    manquants.forEach((el) => el.classList.add('invalide'));
    const afficherErreur = (m) => { err.textContent = m; montrer('erreur-form'); err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    if (manquants.length) return afficherErreur($('accord').checked || manquants.length > 1 ? 'Merci de remplir toutes les cases en rouge.' : "Merci de cocher la case d'accord.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valeur('email'))) { $('email').classList.add('invalide'); return afficherErreur('Adresse e-mail invalide.'); }
    const btn = $('envoyer');
    btn.disabled = true; btn.textContent = 'Envoi en cours…';
    try {
      await appeler('inscrire_visite', {
        p_jeton: jeton, p_nom: valeur('nom'), p_prenom: valeur('prenom'), p_agence: valeur('agence'), p_nationalite: valeur('nationalite'),
        p_date_naissance: valeur('date_naissance'), p_type_piece: valeur('type_piece'), p_numero_piece: valeur('numero_piece'),
        p_expiration_piece: valeur('expiration_piece'), p_email: valeur('email'), p_telephone: valeur('telephone'),
      });
      const navire = [visite.marque, visite.navire].filter(Boolean).join(' ');
      $('texte-merci').textContent = `Merci ${valeur('prenom')} ! Votre inscription à la visite du ${navire}${visite.date_visite ? ` du ${dateLongue(visite.date_visite)}` : ''}${visite.ville ? ` à ${visite.ville}` : ''} est bien enregistrée. Notre équipe reviendra vers vous avec les informations pratiques.`;
      montrer('formulaire', false); montrer('visite', false); montrer('merci');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (ex) {
      btn.disabled = false; btn.textContent = "Je m'inscris";
      afficherErreur(ex.message);
    }
  });

  charger();
})();
