import type { Translation } from '../../../types'
import type source from '../../en/pulls/list'

export default {
  filters: {
    open: 'Ouvertes',
    review: 'En attente de ma revue',
    mine: 'Les miennes',
    merged: 'Fusionnées',
    closed: 'Fermées',
  },
  empty: {
    open: 'Aucune pull request ouverte',
    review: 'Rien n’attend votre revue',
    mine: 'Vous n’avez aucune pull request ouverte',
    merged: 'Aucune pull request fusionnée',
    closed: 'Aucune pull request fermée',
  },
  title: 'Pull requests',
  projectTitle: '{{project}} · Pull requests',
  search: 'Rechercher des pull requests',
  unavailable: 'Pull requests indisponibles',
  loading: 'Chargement des pull requests…',
  noMatch: 'Aucune pull request ne correspond',
  tryOtherWords: 'Essayez d’autres mots.',
  nothingHere: 'GitHub n’a rien ici pour ce dépôt.',
  label: 'Pull requests',
  loadMore: 'Charger plus',
} satisfies Translation<typeof source>
