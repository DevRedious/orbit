import type { Translation } from '../../../types'
import type source from '../../en/settings/customPages'

export default {
  customPages: {
    title: 'Pages personnalisées',
    managersOnly: 'Seuls les propriétaires et administrateurs de l’espace de travail peuvent gérer les pages personnalisées.',
    description: 'Affichez vos propres tableaux de bord et outils internes dans la barre latérale. Chaque page s’ouvre dans un cadre isolé. Le site doit autoriser Orbit dans sa directive frame-ancestors.',
    add: 'Ajouter une page',
    off: 'Les pages personnalisées sont désactivées sur cet Orbit. Son administrateur les active dans Administration → Général.',
    /** `<code>` marks the example address. */
    noneAllowed: 'Aucun site n’est encore autorisé. L’administrateur de cet Orbit ajoute des sites dans Administration → Général → Pages personnalisées, par exemple <code>https://grafana.example.com</code>.',
    /** Followed by the list of allowed origins. */
    allowedOrigins: 'Origines autorisées :',
    anySite: 'N’importe quel site https peut devenir une page.',
    pages: 'Pages',
    loadFailed: 'Impossible de charger les pages personnalisées.',
    empty: 'Aucune page personnalisée pour l’instant.',
    adminsOnly: 'Administrateurs uniquement',
    originNotAllowed: 'Origine non autorisée',
    edit: 'Modifier',
    removeTitle: 'Retirer {{name}} ?',
    removeDescription: 'La page disparaît de la barre latérale pour tout le monde. Les liens vers elle ne fonctionnent plus.',
    removeFailed: 'Impossible de retirer la page.',
    editTitle: 'Modifier {{name}}',
    name: 'Nom',
    namePlaceholder: 'Déploiements',
    icon: 'Icône',
    url: 'URL',
    urlHint: 'Une URL https autorisée par cet Orbit. Un chemin ou des paramètres ajoutés après l’adresse de la page dans Orbit lui sont transmis.',
    address: 'Adresse',
    addressHint: 'La page s’ouvre à /pages/<adresse>. Lettres minuscules, chiffres et traits d’union.',
    addressPlaceholder: 'deploiements',
    adminsOnlyToggle: 'Visible uniquement par les propriétaires et les administrateurs',
    save: 'Enregistrer',
    // The page itself, at /pages/<address>.
    view: {
      loading: 'Chargement de la page…',
      loadFailed: 'Impossible de charger la page.',
      notFound: 'Cette page n’existe pas, ou vous ne pouvez pas la voir.',
      emptyHint: 'Page vide ? Le site n’autorise pas Orbit à l’afficher dans un cadre. Sa directive frame-ancestors doit autoriser cet Orbit ; sinon, ouvrez-la dans un nouvel onglet.',
      openInNewTab: 'Ouvrir dans un nouvel onglet',
      reloadTitle: 'Rechargez Orbit pour afficher cette page.',
      reloadDescription: 'La page a été ajoutée après l’ouverture de cet onglet.',
      reload: 'Recharger',
      notAllowedTitle: 'Orbit ne peut pas afficher cette page ici.',
      notAllowedDescription: 'Son site ne figure pas dans la liste des origines autorisées de cet Orbit (Administration → Général). Ouvrez-la dans un nouvel onglet.',
    },
    // A failed save in the page dialog.
    saveErrors: {
      limit: 'Un espace de travail peut avoir au plus 50 pages personnalisées.',
      slugTaken: 'Une autre page utilise déjà cette adresse.',
      url: 'Saisissez une URL https.',
      slug: 'Utilisez des lettres minuscules, des chiffres et des traits d’union simples pour l’adresse.',
      fields: 'Vérifiez les champs.',
      forbidden: 'Seuls les propriétaires et administrateurs de l’espace de travail peuvent gérer les pages personnalisées.',
      conflict: 'Cette page a changé. Réessayez.',
      failed: 'Impossible d’enregistrer la page.',
    },
  },
} satisfies Translation<typeof source>
