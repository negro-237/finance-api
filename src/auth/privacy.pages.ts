function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Ma Kombi</title>
  <style>
    :root { color-scheme: light; font: 100%/1.6 system-ui, sans-serif; color: #163733; background: #f6f2e8; }
    body { margin: 0; padding: clamp(1rem, 5vw, 4rem); }
    main { max-width: 42rem; margin: auto; padding: clamp(1.25rem, 5vw, 3rem); border: 1px solid #ded8ca; border-radius: 1rem; background: #fffdf7; }
    header { font-weight: 750; color: #126158; }
    h1 { margin: .5rem 0 1rem; font-size: clamp(1.8rem, 6vw, 2.5rem); line-height: 1.16; }
    h2 { margin-top: 1.75rem; font-size: 1.2rem; }
    a { color: #126158; font-weight: 650; text-underline-offset: .2em; }
    label { display: block; margin-top: 1rem; font-weight: 650; }
    input, button { font: inherit; }
    input:not([type=checkbox]) { box-sizing: border-box; display: block; width: 100%; padding: .6rem .75rem; border: 1px solid #84958a; border-radius: .4rem; background: white; color: inherit; }
    .confirmation { display: flex; gap: .65rem; align-items: baseline; }
    button { margin-top: 1.25rem; padding: .65rem 1rem; color: white; background: #8c3325; border: 0; border-radius: .5rem; font-weight: 650; cursor: pointer; }
    :focus-visible { outline: 3px solid #a86814; outline-offset: .2rem; }
    .error { padding: .65rem .9rem; border-left: .25rem solid #8c3325; background: #f9e6e0; }
    footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #ded8ca; }
  </style>
</head>
<body><main>
  <header>Ma Kombi</header>
  <h1>${title}</h1>
  ${body}
</main></body>
</html>`;
}

export function deletionPage(contact: string, error?: string): string {
  return layout(
    'Supprimer votre compte Ma Kombi',
    `<p>Cette page permet aux utilisateurs de l’application Ma Kombi, éditée par Negro Services, de supprimer leur compte et les données associées.</p>
    <h2>Comment supprimer votre compte</h2>
    <p><strong>Depuis cette page :</strong></p>
    <ol>
      <li>Saisissez l’adresse e-mail et le mot de passe de votre compte Ma Kombi dans le formulaire ci-dessous.</li>
      <li>Cochez la case de confirmation.</li>
      <li>Appuyez sur « Supprimer mon compte ». La suppression est immédiate.</li>
    </ol>
    <p><strong>Depuis l’application :</strong> ouvrez l’onglet Profil, choisissez « Supprimer mon compte », saisissez votre mot de passe puis confirmez.</p>
    <h2>Données supprimées</h2>
    <p>La suppression est définitive et immédiate. Elle efface de notre base de données :</p>
    <ul>
      <li>votre compte (adresse e-mail, nom, mot de passe haché) ;</li>
      <li>vos comptes financiers et leurs soldes ;</li>
      <li>vos transactions, virements, budgets et catégories personnelles ;</li>
      <li>vos sessions de connexion, qui sont fermées sur tous vos appareils ;</li>
      <li>les identifiants de notification de vos appareils et l’historique des alertes de budget ;</li>
      <li>les codes de vérification et de réinitialisation de mot de passe en cours.</li>
    </ul>
    <h2>Données conservées</h2>
    <p>Aucune donnée de votre compte n’est conservée dans la base active après la suppression. Les journaux techniques du serveur et les sauvegardes peuvent contenir des traces de votre compte jusqu’à leur rotation automatique, après quoi elles sont effacées. Les prestataires (messagerie électronique, Google Firebase Cloud Messaging) conservent leurs propres traces de livraison selon leur politique.</p>
    ${error ? `<p class="error" role="alert">${error}</p>` : ''}
    <form method="post" action="/api/v1/delete-account">
      <label for="email">Adresse e-mail du compte Ma Kombi</label>
      <input id="email" name="email" type="email" autocomplete="username" maxlength="191" required>
      <label for="password">Mot de passe Ma Kombi</label>
      <input id="password" name="password" type="password" autocomplete="current-password" maxlength="1024" required>
      <label class="confirmation"><input name="confirmation" type="checkbox" value="yes" required> Je confirme la suppression définitive de mon compte et de ses données.</label>
      <button type="submit">Supprimer mon compte</button>
    </form>
    <footer>${contact ? `<p>Impossible d’accéder à votre compte ? Contactez ${contact} depuis l’adresse associée au compte.</p>` : ''}
    <a href="/api/v1/privacy">Politique de confidentialité</a></footer>`,
  );
}

export function deletionComplete(): string {
  return layout(
    'Votre compte a été supprimé',
    '<p>Votre compte Ma Kombi et les données associées ont été supprimés de la base active.</p><footer><a href="/api/v1/privacy">Politique de confidentialité</a></footer>',
  );
}

export function privacyPage(contact: string): string {
  return layout(
    'Politique de confidentialité',
    `<p>Ma Kombi est une application, éditée par Negro Services, de suivi de budget et de saisie manuelle des revenus, dépenses et virements entre comptes suivis dans l’application.</p>
    <h2>Données traitées et utilisation</h2>
    <ul>
      <li>Votre adresse e-mail, les noms renseignés et les données de connexion servent à gérer votre compte et à sécuriser l’accès. Les mots de passe sont conservés sous forme de hachage.</li>
      <li>Les comptes financiers, soldes, devises, transactions, descriptions, catégories et budgets que vous saisissez servent à calculer et à synchroniser votre suivi financier.</li>
      <li>Si vous activez les alertes de budget, Ma Kombi associe à votre compte un identifiant d’installation Firebase pour transmettre les notifications à l’appareil concerné. Vous pouvez désactiver ces alertes dans votre profil.</li>
    </ul>
    <h2>Prestataires et sécurité</h2>
    <p>Les données sont traitées sur le serveur de Ma Kombi. Le prestataire de messagerie traite l’adresse e-mail pour acheminer les codes de vérification et de réinitialisation. Google Firebase Cloud Messaging reçoit l’identifiant de l’installation et le contenu technique des alertes pour les livrer. Les notifications contiennent le seuil franchi et une référence au budget. Les échanges de l’application avec le serveur de production utilisent HTTPS.</p>
    <h2>Conservation et suppression</h2>
    <p>Les données de suivi restent dans la base active tant que votre compte existe, sauf si vous les supprimez auparavant. Les codes de vérification et de réinitialisation expirent après dix minutes. Vous pouvez supprimer votre compte depuis le profil de l’application ou depuis notre <a href="/api/v1/delete-account">page de suppression de compte</a>. La confirmation supprime le compte et les données associées de la base active, révoque les sessions et retire les inscriptions aux alertes de Ma Kombi.</p>
    <p>Les journaux techniques, sauvegardes et traces de livraison éventuellement détenus par les prestataires suivent leur cycle de conservation. Vous pouvez nous contacter pour toute question sur ces données.</p>
    ${contact ? `<h2>Contact</h2><p>Pour toute question de confidentialité ou demande liée à vos données, écrivez à ${contact}.</p>` : ''}`,
  );
}
