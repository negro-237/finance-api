type UserRow = {
  firstName: string | null;
  lastName: string | null;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
};

const date = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

function escapeText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function usersPage(
  users: UserRow[],
  total: number,
  page: number,
  lastPage: number,
) {
  const rows = users
    .map(({ firstName, lastName, email, emailVerified, createdAt }) => {
      const name = [firstName, lastName].filter(Boolean).join(' ').trim();
      return `<tr>
      <td>${escapeText(name || '—')}</td>
      <td>${escapeText(email)}</td>
      <td><time datetime="${createdAt.toISOString()}">${date.format(createdAt)}</time></td>
      <td><span class="status ${emailVerified ? 'verified' : 'pending'}">${emailVerified ? 'Vérifié' : 'En attente'}</span></td>
    </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Comptes utilisateurs · Administration Finance</title>
  <style>
    :root { color-scheme: light; font: 100%/1.5 system-ui, sans-serif; color: #193934; background: #f6f2e8; }
    body { margin: 0; padding: clamp(1.25rem, 5vw, 4rem); }
    main { max-width: 65rem; margin: auto; }
    header { color: #126158; font-weight: 750; }
    h1 { margin: .4rem 0; font-size: clamp(1.9rem, 5vw, 3rem); line-height: 1.14; }
    .total { margin: .55rem 0 1.6rem; color: #43584f; }
    .table-container { overflow-x: auto; border: 1px solid #ded8ca; border-radius: .8rem; background: #fffdf7; }
    table { border-collapse: collapse; width: 100%; text-align: left; }
    th, td { padding: .8rem 1rem; border-bottom: 1px solid #e9e3d6; }
    th { background: #eee9dc; font-weight: 650; white-space: nowrap; }
    td:first-child { min-width: 8rem; }
    td:nth-child(2) { max-width: 20rem; overflow-wrap: anywhere; }
    tbody tr:last-child td { border-bottom: 0; }
    time, .status { white-space: nowrap; }
    .status { display: inline-block; padding: .2rem .7rem; border-radius: 1rem; font-size: .9rem; font-weight: 650; }
    .verified { color: #12564c; background: #e1f0e7; }
    .pending { color: #714000; background: #f7e7c8; }
    nav { display: flex; flex-wrap: wrap; gap: .6rem 1.25rem; align-items: center; margin-top: 1rem; }
    a { color: #126158; font-weight: 650; text-underline-offset: .18em; }
    :focus-visible { outline: 3px solid #a86814; outline-offset: .2rem; }
    .empty { padding: 1rem; border: 1px solid #ded8ca; border-radius: .8rem; background: #fffdf7; }
  </style>
</head>
<body><main>
  <header>Administration Finance</header>
  <h1>Comptes utilisateurs</h1>
  <p class="total">${total.toLocaleString('fr-FR')} ${total === 1 ? 'compte' : 'comptes'}</p>
  ${
    users.length === 0
      ? '<p class="empty">Aucun compte utilisateur enregistré.</p>'
      : `
  <div class="table-container" tabindex="0" role="region" aria-label="Liste des comptes utilisateurs">
    <table>
      <thead><tr><th scope="col">Nom</th><th scope="col">Adresse e-mail</th><th scope="col">Créé le (UTC)</th><th scope="col">E-mail</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`
  }
  ${
    lastPage > 1
      ? `<nav aria-label="Pages des comptes">
    ${page > 1 ? `<a href="?page=${page - 1}">Précédente</a>` : ''}
    <span>Page ${page} sur ${lastPage}</span>
    ${page < lastPage ? `<a href="?page=${page + 1}">Suivante</a>` : ''}
  </nav>`
      : ''
  }
</main></body></html>`;
}
